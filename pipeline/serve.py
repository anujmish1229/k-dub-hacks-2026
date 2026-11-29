"""Measure with NISAR: runs the pipeline on an area a visitor draws anywhere in the Americas.

  uv run python serve.py        # http://127.0.0.1:8787 (PORT=… to change)

The web dev server proxies /api/measure, /api/areas and /data/sites/area-* here (web/vite.config.ts).

  POST /api/measure            {ring: [[lon, lat], ...], name, place, country} -> {slug, state}
  GET  /api/measure/<slug>     {state: queued | running | ready | failed, stage, stages, message, position, site}
  GET  /api/areas              measured areas, newest first, with their latest number
  GET  /data/sites/<slug>/...  the area's files (cache/areas/<slug>/web/), the same layout as a watched wetland

One job at a time. Each runs run.py's own commands, trimmed for speed (about 3 to 5 minutes):
ground height and JRC water history, NISAR and OPERA discovery, the latest two passes on one track with their
OPERA check and that month's normal, six months of OPERA maps, the summary. Needs the Earthdata login in
~/.netrc, like `run.py passes`. Everything an area produces stays in cache/areas/<slug>/ (git-ignored).

It listens on 127.0.0.1 only and has no login: it is a local tool behind the web dev server. It still refuses
requests whose Host is not local (DNS rebinding), POSTs that are not application/json (a cross-site form can't
send that without a CORS preflight, which this server never grants), bodies over 64 KB and rings that aren't
finite coordinates.
"""

from __future__ import annotations

import hashlib
import json
import math
import os
import queue
import subprocess
import sys
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from townlens.output import write_json, write_text

ROOT = Path(__file__).resolve().parent
AREAS = ROOT / "cache" / "areas"
PORT = int(os.getenv("PORT", "8787"))

# the Americas, roughly; and the size range a few minutes of processing can handle (the watched wetlands are
# 0.16 to 0.35 degrees across)
AMERICAS = (-170.0, -56.0, -30.0, 73.0)
MAX_SPAN, MIN_SPAN = 0.35, 0.005
MAX_WAITING = 6
MAX_BODY = 64 * 1024
MAX_POINTS = 1000
LOCAL_HOSTS = {"localhost", "127.0.0.1", "[::1]", "::1"}
# run.py exit codes that mean the stage produced its files (3: finished but skipped some granules)
STAGE_OK = (0, 3)

STAGES = [
    ("base", "Ground height and 1984–2021 water history", ["site-base"]),
    ("discover", "Finding NISAR passes and OPERA maps", ["discover"]),
    ("passes", "Reading the two latest radar passes and checking them against OPERA", ["passes", "--same-track", "2"]),
    ("history", "Six months of OPERA water maps", ["history", "--last-months", "6"]),
    ("model", "Putting it together", ["site-model"]),
]
TYPES = {".json": "application/json", ".geojson": "application/geo+json", ".png": "image/png", ".bin": "application/octet-stream"}

jobs: queue.Queue[str] = queue.Queue()
waiting: list[str] = []
lock = threading.Lock()


def _read(path: Path, default=None):
    try:
        return json.loads(path.read_text())
    except (OSError, ValueError):
        return default


def _status(slug: str) -> dict:
    return _read(AREAS / slug / "status.json", {"state": "unknown"})


def _set_status(slug: str, **kw):
    st = {**_status(slug), **kw}
    # atomic: the poller must never read a half-written file (it would see "unknown" and lose the fields)
    write_json(AREAS / slug / "status.json", st, indent=1)
    return st


def _point(p) -> list[float] | None:
    """[lon, lat] as finite floats, or None. Booleans and strings are not coordinates."""
    if not isinstance(p, list) or len(p) != 2 or not all(isinstance(v, (int, float)) and not isinstance(v, bool) for v in p):
        return None
    lon, lat = float(p[0]), float(p[1])
    return [round(lon, 5), round(lat, 5)] if math.isfinite(lon) and math.isfinite(lat) else None


def _new_area(body: dict) -> tuple[int, dict]:
    if not isinstance(body, dict):
        return 400, {"error": "expected a JSON object"}
    raw_ring = body.get("ring")
    if not isinstance(raw_ring, list) or not 3 <= len(raw_ring) <= MAX_POINTS:
        return 400, {"error": f"ring: 3 to {MAX_POINTS} [lon, lat] points"}
    points = [_point(p) for p in raw_ring]
    if any(p is None for p in points):
        return 400, {"error": "ring: every point must be [lon, lat] with finite numbers"}
    ring = [p for p in points if p is not None]
    if ring[0] != ring[-1]:
        ring.append(ring[0])
    lo = [p[0] for p in ring]
    la = [p[1] for p in ring]
    w, s, e, n = min(lo), min(la), max(lo), max(la)
    if w < AMERICAS[0] or e > AMERICAS[2] or s < AMERICAS[1] or n > AMERICAS[3]:
        return 400, {"error": "outside the Americas"}
    span = max(e - w, n - s)
    if span > MAX_SPAN:
        return 400, {"error": f"too big: draw something under {MAX_SPAN} degrees (about {round(MAX_SPAN * 111 * math.cos(math.radians((s + n) / 2)))} km) across"}
    if span < MIN_SPAN:
        return 400, {"error": "too small: draw something at least half a kilometre across"}

    slug = "area-" + hashlib.sha1(json.dumps(ring).encode()).hexdigest()[:10]
    d = AREAS / slug
    st = _status(slug)
    if st.get("state") in ("ready", "queued", "running"):
        return 200, {"slug": slug, **st}

    with lock:
        if len(waiting) >= MAX_WAITING:
            return 429, {"error": "busy: too many areas waiting; try again in a few minutes"}
    # a little margin so the outline is not drawn on the map's very edge
    pad = max(0.003, span * 0.06)
    bbox = [round(w - pad, 5), round(s - pad, 5), round(e + pad, 5), round(n + pad, 5)]
    name = str(body.get("name") or "Your area")[:80]
    site = {
        "slug": slug,
        "name": name,
        "country": str(body.get("country") or "")[:60],
        "place": str(body.get("place") or name)[:120],
        "bbox": bbox,
        "center": [round((w + e) / 2, 5), round((s + n) / 2, 5)],
        "zoom": round(min(13.0, max(8.0, math.log2(360 / (span + 2 * pad)) - 0.6)), 1),
        "res": None,
        "osm": None,
        "problem": "An area drawn by a visitor and measured on request: the latest NISAR radar passes over it, each checked against NASA's OPERA water maps, and its water history from JRC 1984–2021.",
        "sources": [],
        "sdg": "6.6",
        "custom": True,
        "ring": ring,
        "createdAt": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
    }
    (d / "web").mkdir(parents=True, exist_ok=True)
    write_json(d / "site.json", site, indent=1, ensure_ascii=False)
    # the outline the refuge mask and the map use: the drawn ring itself
    outline = {"type": "FeatureCollection", "features": [{"type": "Feature", "properties": {"name": name}, "geometry": {"type": "Polygon", "coordinates": [ring]}}]}
    write_text(d / "web" / "osm-refuge.geojson", json.dumps(outline))
    st = _set_status(slug, state="queued", stage=None, stages=[{"id": k, "label": t} for k, t, _ in STAGES], done=[], message=None, queuedAt=time.time())
    _enqueue(slug)
    return 202, {"slug": slug, **st}


def _enqueue(slug: str):
    with lock:
        if slug not in waiting:
            waiting.append(slug)
    jobs.put(slug)


def _run(slug: str, args: list[str], log) -> int:
    env = {**os.environ, "TOWNLENS_SITE": slug}
    cmd = [sys.executable, "-u", "-W", "ignore::FutureWarning", "run.py", *args]
    log.write(f"\n$ TOWNLENS_SITE={slug} {' '.join(cmd[4:])}\n")
    log.flush()
    try:
        return subprocess.run(cmd, cwd=ROOT, env=env, stdout=log, stderr=subprocess.STDOUT, timeout=1200).returncode
    except subprocess.TimeoutExpired:
        log.write("timed out\n")
        return 1


def _measure(slug: str):
    d = AREAS / slug
    _set_status(slug, state="running", startedAt=time.time(), done=[], message=None)
    with open(d / "log.txt", "a") as log:
        for key, label, args in STAGES:
            _set_status(slug, stage=key)
            tries = 3 if key in ("base", "discover") else 1  # venue Wi-Fi drops DNS now and then
            code = 1
            for _ in range(tries):
                code = _run(slug, args, log)
                if code in STAGE_OK:
                    break
                time.sleep(8)
            if code not in STAGE_OK:
                return _set_status(slug, state="failed", message=f"{label}: the pipeline stopped (see cache/areas/{slug}/log.txt).", finishedAt=time.time())
            if key == "discover":
                found = _read(d / "cache" / "discover.json", {})
                if not found.get("nisar"):
                    return _set_status(slug, state="failed", message="NISAR has no processed pass over this area yet. Try a place nearby, or one of the watched wetlands.", finishedAt=time.time())
            if key == "passes":
                measured = [p for p in _read(d / "web" / "passes.json", []) if p.get("measured")]
                if not measured:
                    return _set_status(slug, state="failed", message="The radar passes over this area could not be read (the frame may not cover it). Try a slightly different area.", finishedAt=time.time())
            _set_status(slug, done=[*_status(slug).get("done", []), key])
    return _set_status(slug, state="ready", stage=None, finishedAt=time.time())


def _worker():
    while True:
        slug = jobs.get()
        try:
            _measure(slug)
        except Exception as e:  # never take the server down with one area
            # the details go to the server's console; the visitor sees only the kind of error
            sys.stderr.write(f"area {slug} failed: {type(e).__name__}: {e}\n")
            _set_status(slug, state="failed", message=f"Unexpected error ({type(e).__name__}).", finishedAt=time.time())
        finally:
            with lock:
                if slug in waiting:
                    waiting.remove(slug)


def _areas() -> list[dict]:
    out = []
    for d in AREAS.glob("area-*"):
        st, site = _status(d.name), _read(d / "site.json")
        if st.get("state") != "ready" or not site:
            continue
        latest = (_read(d / "web" / "summary.json", {}) or {}).get("latest") or {}
        passes = [p for p in _read(d / "web" / "passes.json", []) if p.get("measured")]
        f1 = sorted(p["measured"]["check"]["f1"] for p in passes if (p["measured"].get("check") or {}).get("f1") is not None)
        out.append({**{k: site[k] for k in ("slug", "name", "country", "place", "center", "bbox", "createdAt")}, "latest": latest, "agreement": f1[len(f1) // 2] if f1 else None})
    return sorted(out, key=lambda a: a["createdAt"], reverse=True)


class Handler(BaseHTTPRequestHandler):
    def _json(self, code: int, body):
        raw = json.dumps(body, ensure_ascii=False).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(raw)))
        self.end_headers()
        self.wfile.write(raw)

    def _local(self) -> bool:
        """Host must be this machine (blocks DNS rebinding: a page on evil.example resolving to 127.0.0.1)."""
        host = (self.headers.get("Host") or "").strip().lower()
        name = host.rsplit(":", 1)[0] if not host.startswith("[") else host.split("]")[0] + "]"
        return name in LOCAL_HOSTS

    def do_POST(self):
        if not self._local():
            return self._json(403, {"error": "local requests only"})
        if self.path.rstrip("/") != "/api/measure":
            return self._json(404, {"error": "not found"})
        if (self.headers.get("Content-Type") or "").split(";")[0].strip().lower() != "application/json":
            return self._json(415, {"error": "Content-Type must be application/json"})
        try:
            length = int(self.headers.get("Content-Length") or 0)
        except ValueError:
            return self._json(400, {"error": "bad Content-Length"})
        if length < 0:
            return self._json(400, {"error": "bad Content-Length"})
        if length > MAX_BODY:
            self.close_connection = True
            return self._json(413, {"error": f"body over {MAX_BODY // 1024} KB"})
        try:
            body = json.loads(self.rfile.read(length) or b"{}")
        except ValueError:  # also UnicodeDecodeError
            return self._json(400, {"error": "bad JSON"})
        code, out = _new_area(body)
        self._json(code, out)

    def do_GET(self):
        if not self._local():
            return self._json(403, {"error": "local requests only"})
        path = self.path.split("?")[0]
        if path.rstrip("/") == "/api/areas":
            return self._json(200, _areas())
        if path.startswith("/api/measure/"):
            slug = path.rsplit("/", 1)[-1]
            if not slug.startswith("area-") or not (AREAS / slug / "site.json").exists():
                return self._json(404, {"error": "no such area"})
            st = _status(slug)
            with lock:
                st["position"] = waiting.index(slug) if slug in waiting else None
            return self._json(200, {"slug": slug, **st, "site": _read(AREAS / slug / "site.json")})
        if path.startswith("/data/sites/area-"):
            rel = path[len("/data/sites/") :]
            slug, _, file = rel.partition("/")
            base = (AREAS / slug / "web").resolve()
            target = (base / file).resolve()
            if not str(target).startswith(str(base) + os.sep) or not target.is_file():
                self.send_response(404)
                self.end_headers()
                return
            raw = target.read_bytes()
            self.send_response(200)
            self.send_header("Content-Type", TYPES.get(target.suffix, "application/octet-stream"))
            self.send_header("Content-Length", str(len(raw)))
            self.end_headers()
            self.wfile.write(raw)
            return
        self._json(404, {"error": "not found"})

    def log_message(self, fmt, *args):  # quiet: the dev server polls every few seconds
        if not self.path.startswith("/api/measure/"):
            sys.stderr.write(f"{self.command} {self.path}\n")


def main():
    AREAS.mkdir(parents=True, exist_ok=True)
    # areas a restart interrupted go back in the queue
    for d in sorted(AREAS.glob("area-*")):
        if _status(d.name).get("state") in ("queued", "running"):
            _set_status(d.name, state="queued", done=[])
            _enqueue(d.name)
    threading.Thread(target=_worker, daemon=True).start()
    print(f"Measure with NISAR: http://127.0.0.1:{PORT}  (areas in {AREAS})", flush=True)
    ThreadingHTTPServer(("127.0.0.1", PORT), Handler).serve_forever()


if __name__ == "__main__":
    main()
