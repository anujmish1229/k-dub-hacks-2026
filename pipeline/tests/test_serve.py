"""serve.py: a local tool, but it must not be drivable by other websites or crash on bad input."""

from __future__ import annotations

import http.client
import json
import threading
from http.server import ThreadingHTTPServer

import pytest

import serve

RING = [[-84.75, 10.88], [-84.70, 10.88], [-84.70, 10.92], [-84.75, 10.92]]


@pytest.fixture
def server(tmp_path, monkeypatch):
    monkeypatch.setattr(serve, "AREAS", tmp_path)
    monkeypatch.setattr(serve, "_enqueue", lambda slug: None)  # never start the pipeline
    httpd = ThreadingHTTPServer(("127.0.0.1", 0), serve.Handler)
    t = threading.Thread(target=httpd.serve_forever, daemon=True)
    t.start()
    yield httpd.server_address[1]
    httpd.shutdown()
    httpd.server_close()


def call(port, method, path, body=None, headers=None):
    c = http.client.HTTPConnection("127.0.0.1", port, timeout=5)
    raw = body if isinstance(body, bytes) else (json.dumps(body).encode() if body is not None else None)
    h = {"Content-Type": "application/json", **(headers or {})}
    c.request(method, path, body=raw, headers=h)
    r = c.getresponse()
    data = r.read()
    c.close()
    return r.status, (json.loads(data) if data and r.getheader("Content-Type", "").startswith("application/json") else data)


def test_a_valid_ring_is_queued_and_written(server, tmp_path):
    code, out = call(server, "POST", "/api/measure", {"ring": RING, "name": "Laguna"})
    assert code == 202
    slug = out["slug"]
    assert slug.startswith("area-") and (tmp_path / slug / "site.json").exists()
    assert json.loads((tmp_path / slug / "status.json").read_text())["state"] == "queued"
    code, st = call(server, "GET", f"/api/measure/{slug}")
    assert code == 200 and st["site"]["name"] == "Laguna"


@pytest.mark.parametrize(
    "body",
    [
        [RING],  # not an object
        {"ring": [[float("nan"), 10.9], [-84.7, 10.88], [-84.7, 10.92]]},
        {"ring": [["-84.75", 10.88], [-84.70, 10.88], [-84.70, 10.92]]},
        {"ring": [[True, 10.88], [-84.70, 10.88], [-84.70, 10.92]]},
        {"ring": [[-84.75, 10.88], [-84.70, 10.88]]},
        {"ring": [[-84.75 + i * 1e-5, 10.88] for i in range(serve.MAX_POINTS + 1)]},
        {"ring": [[2.35, 48.85], [2.40, 48.85], [2.40, 48.88]]},  # Paris: outside the Americas
    ],
)
def test_bad_rings_are_refused_not_crashed(server, body):
    # json.dumps writes NaN as a bare token, which Python's json.loads accepts: the server must still refuse it
    code, out = call(server, "POST", "/api/measure", body)
    assert code == 400, out


def test_bad_content_length_and_json(server):
    assert call(server, "POST", "/api/measure", b"{not json")[0] == 400
    assert call(server, "POST", "/api/measure", b"{}", {"Content-Length": "-5"})[0] == 400


def test_large_bodies_are_refused(server):
    code, _ = call(server, "POST", "/api/measure", b" " * (serve.MAX_BODY + 1))
    assert code == 413


def test_cross_site_form_posts_are_refused(server):
    # a form on another site can send text/plain without a CORS preflight; JSON needs one this server never grants
    code, _ = call(server, "POST", "/api/measure", {"ring": RING}, {"Content-Type": "text/plain"})
    assert code == 415


@pytest.mark.parametrize("host", ["evil.example", "evil.example:8787", "127.0.0.1.evil.example"])
def test_non_local_host_is_refused(server, host):
    # DNS rebinding: a hostile domain that resolves to 127.0.0.1 still sends its own name as Host
    assert call(server, "GET", "/api/areas", headers={"Host": host})[0] == 403
    assert call(server, "POST", "/api/measure", {"ring": RING}, {"Host": host})[0] == 403


@pytest.mark.parametrize("host", ["localhost:5173", "127.0.0.1:8787", "[::1]:8787", "localhost"])
def test_local_hosts_are_served(server, host):
    assert call(server, "GET", "/api/areas", headers={"Host": host})[0] == 200


def test_area_files_cannot_escape_their_folder(server, tmp_path):
    code, out = call(server, "POST", "/api/measure", {"ring": RING})
    slug = out["slug"]
    (tmp_path / "secret.txt").write_text("no")
    assert call(server, "GET", f"/data/sites/{slug}/osm-refuge.geojson")[0] == 200
    for path in (f"/data/sites/{slug}/../../secret.txt", f"/data/sites/{slug}/../site.json", "/data/sites/area-x/../../secret.txt"):
        assert call(server, "GET", path)[0] == 404, path


def test_a_stage_that_skipped_items_still_counts(tmp_path, monkeypatch):
    """run.py exits 3 when it finished but skipped a granule: the area goes on to the next stage."""
    monkeypatch.setattr(serve, "AREAS", tmp_path)
    slug = "area-test"
    (tmp_path / slug / "web").mkdir(parents=True)
    (tmp_path / slug / "cache").mkdir()
    (tmp_path / slug / "cache" / "discover.json").write_text(json.dumps({"nisar": [{"id": "x"}]}))
    (tmp_path / slug / "web" / "passes.json").write_text(json.dumps([{"id": "x", "measured": {"openWaterHa": 1}}]))
    monkeypatch.setattr(serve, "_run", lambda slug, args, log: 3)
    assert serve._measure(slug)["state"] == "ready"
    monkeypatch.setattr(serve, "_run", lambda slug, args, log: 1)
    monkeypatch.setattr(serve.time, "sleep", lambda s: None)
    assert serve._measure(slug)["state"] == "failed"
