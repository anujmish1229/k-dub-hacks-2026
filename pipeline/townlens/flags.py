"""Possible drainage: areas usually wet at this time of year but dry on several radar passes in a row.

  uv run python run.py flags                      # writes web/public/data/flags.json (WEB_DATA/flags.json elsewhere)
  uv run python run.py flags --min-contrast 0.4   # the same with a looser local-contrast rule

Every flag needs checking on the ground: a drought, a radar miss or a natural channel change can look just like
drainage. A flag says where and since when, never who: no owners, farms, businesses, place names or parcels.

The rule, step by step (all inputs are the web app's own files on the site grid):
  1. Usually wet: the cell held water in at least half of the past OPERA monthly maps for the pass's calendar month
     (history.json + history/YYYY-MM.png, earlier years only), the same "normally wet" as the web app's "losing its
     water" (web/src/lib/risk.ts). A month with no past maps falls back to JRC 1984-2021 occurrence >= 50%.
  2. Dry streak: on each NISAR track on its own, the passes in a row, up to the track's latest pass, on which a
     usually-wet cell showed no water (open or under vegetation). A pass map is transparent both where the ground
     was dry and where the radar had no data, so only cells inside the site outline are judged (where a pass's
     `coverage` is measured) and only passes that saw at least 98% of it can extend a streak; a pass below that
     can still end a streak where it saw water.
  3. Zones: 8-connected cells with a streak of 3 passes or more, 10 ha or more.
  4. Local, not site-wide: over the same passes, the zone must be at least 50 points drier (dry share 0-1) than
     ground within 500 m that is normally just as often wet (water in the same number of past monthly maps;
     JRC occurrence in 10% steps when there are too few). In a drought a lagoon's edges dry first, and so does
     the ground near them that is normally as wet as they are; drainage dries a patch while ground like it keeps
     its water.
  5. A place flagged on both tracks is one flag, reported with the track that has the longer streak.
"""
import argparse
import json
from dataclasses import dataclass, field

import numpy as np
from PIL import Image
from rasterio import features
from scipy import ndimage
from shapely.geometry import Polygon, shape
from shapely.geometry.polygon import orient
from shapely.ops import unary_union

from .config import BBOX, RES, SITE, URL_BASE, WEB_DATA, WEB_PASSES

MIN_PASSES = 3  # dry passes in a row on one track
MIN_ZONE_HA = 10
MIN_COVERAGE = 0.98  # share of the site outline a pass must see to extend a streak
NEAR_M = 500  # "nearby" for the contrast rule
MIN_CONTRAST = 0.5  # zone dry share minus the dry share of ground nearby that is normally as wet
MIN_RATE_SAMPLES = 20  # cell-passes at one wetness level nearby before trusting them (else the site's own rate)
MIN_RANK_MAPS = 6  # past monthly maps needed to rank cells by how often they are wet (else JRC occurrence)
MAX_RING_POINTS = 40
CHECK = "needs checking on the ground"
NOTE = "Needs checking on the ground: a drought, a radar miss or a natural channel change can look like drainage."
EIGHT = np.ones((3, 3), bool)


@dataclass
class PassMap:
    date: str
    track: int
    wet: np.ndarray  # water seen on this pass (open or under vegetation)
    usual: np.ndarray | None  # usually wet in this pass's calendar month; None when it cannot be told
    full: bool  # saw (nearly) all of the site outline


@dataclass
class Zone:
    track: int
    cells: np.ndarray
    ha: float
    passes: int  # streak length: the median over the zone's cells
    first: str
    last: str
    dry: float  # zone's dry share over those passes
    expected: float  # dry share of ground nearby that is normally as wet, same passes
    site: float  # the site's overall dry share (usually-wet cells), same passes
    kept: bool = False
    tracks: dict = field(default_factory=dict)

    @property
    def contrast(self) -> float:
        return self.dry - self.expected


def streaks(seq: list[PassMap], inside: np.ndarray) -> tuple[np.ndarray, list[PassMap]]:
    """Per cell: the passes in a row, up to the latest, on which it was usually wet and dry; and the passes counted."""
    run = np.zeros(inside.shape, np.int32)
    counted = []
    for p in seq:
        if p.full and p.usual is not None:
            run = np.where(p.usual & ~p.wet & inside, run + 1, 0)
            counted.append(p)
        else:
            run = np.where(p.wet, 0, run)  # a partial pass can still show the water came back
    return run, counted


def _rates(passes: list[PassMap], where: np.ndarray, level: np.ndarray, inside: np.ndarray, L: int):
    """Usually-wet cell-passes and dry ones per wetness level, over `where`."""
    n = np.zeros(L)
    d = np.zeros(L)
    for p in passes:
        u = p.usual & inside & where
        n += np.bincount(level[u], minlength=L)
        d += np.bincount(level[u & ~p.wet], minlength=L)
    return n, d


def judge(zone: np.ndarray, passes: list[PassMap], level: np.ndarray, inside: np.ndarray, near_cells: float):
    """The zone's dry share, the dry share expected from ground like it nearby, and the site's, over `passes`."""
    L = int(level.max()) + 1
    near = (ndimage.distance_transform_edt(~zone) <= near_cells) & ~zone
    n_near, d_near = _rates(passes, near, level, inside, L)
    n_rest, d_rest = _rates(passes, ~zone, level, inside, L)
    n_all, d_all = _rates(passes, np.ones_like(zone), level, inside, L)
    n_zone, d_zone = _rates(passes, zone, level, inside, L)
    # per level: nearby ground when there is enough of it, else the rest of the site; a level seen nowhere else
    # cannot be compared, so it counts as fully dry (no contrast)
    rate = np.where(n_near >= MIN_RATE_SAMPLES, d_near / np.maximum(n_near, 1), np.where(n_rest > 0, d_rest / np.maximum(n_rest, 1), 1.0))
    expected = float((rate * n_zone).sum() / max(n_zone.sum(), 1))
    return float(d_zone.sum() / max(n_zone.sum(), 1)), expected, float(d_all.sum() / max(n_all.sum(), 1))


def find(tracks: dict[int, list[PassMap]], level: np.ndarray, inside: np.ndarray, area_row: np.ndarray, near_cells: float, min_contrast: float = MIN_CONTRAST):
    """Every dry-streak zone (with its contrast numbers) and the flags left after the contrast rule, largest first."""
    cell_ha = np.broadcast_to(area_row[:, None], inside.shape)
    zones: list[Zone] = []
    for track, seq in sorted(tracks.items()):
        run, counted = streaks(sorted(seq, key=lambda p: p.date), inside)
        lab, n = ndimage.label(run >= MIN_PASSES, structure=EIGHT)
        if not n:
            continue
        sizes = ndimage.sum(cell_ha, lab, index=np.arange(1, n + 1))
        for i in np.flatnonzero(sizes >= MIN_ZONE_HA) + 1:
            cells = lab == i
            k = int(np.median(run[cells]))
            dry, expected, site = judge(cells, counted[-k:], level, inside, near_cells)
            z = Zone(track, cells, float(sizes[i - 1]), k, counted[-k].date, counted[-1].date, dry, expected, site)
            z.kept = z.contrast >= min_contrast
            zones.append(z)

    # one flag per place: kept zones from either track that overlap or touch
    union = np.zeros(inside.shape, bool)
    for z in zones:
        if z.kept:
            union |= z.cells
    lab, n = ndimage.label(union, structure=EIGHT)
    flags = []
    for i in range(1, n + 1):
        cells = lab == i
        members = [z for z in zones if z.kept and (z.cells & cells).any()]
        best = max(members, key=lambda z: (z.passes, z.ha))
        flag = Zone(**{**best.__dict__, "cells": cells, "ha": float(cell_ha[cells].sum())})
        flag.tracks = {str(z.track): z.passes for z in sorted(members, key=lambda z: z.track)}
        flags.append(flag)
    flags.sort(key=lambda f: (-f.ha, f.first))
    zones.sort(key=lambda z: -z.ha)
    return zones, flags


def _lonlat(transform, r: float, c: float) -> list[float]:
    t = transform
    x = t.c + (c + 0.5) * t.a + (r + 0.5) * t.b
    y = t.f + (c + 0.5) * t.d + (r + 0.5) * t.e
    return [round(float(x), 6), round(float(y), 6)]


def centre(cells: np.ndarray, transform) -> list[float]:
    """The middle of the zone's cells, moved onto the nearest zone cell when it falls outside (a ring-shaped zone)."""
    rs, cs = np.nonzero(cells)
    r, c = rs.mean(), cs.mean()
    if not cells[int(round(r)), int(round(c))]:
        k = int(np.argmin((rs - r) ** 2 + (cs - c) ** 2))
        r, c = rs[k], cs[k]
    return _lonlat(transform, r, c)


def outline(cells: np.ndarray, transform, res: float) -> list[list[float]]:
    """The zone's outer edge as a closed lon/lat ring of at most MAX_RING_POINTS points (holes dropped)."""
    polys = [shape(g) for g, _ in features.shapes(cells.astype(np.uint8), mask=cells, transform=transform, connectivity=8)]
    # cells that only touch at a corner: grow a little, then shrink back, so the zone is one polygon
    poly = unary_union(polys).buffer(res * 0.6, join_style="mitre").buffer(-res * 0.5, join_style="mitre")
    if poly.geom_type != "Polygon":
        poly = max(poly.geoms, key=lambda g: g.area)
    poly = Polygon(poly.exterior)
    tol = res * 0.7
    ring = poly.simplify(tol)
    while len(ring.exterior.coords) > MAX_RING_POINTS:
        tol *= 1.5
        ring = poly.simplify(tol)
    return [[round(x, 6), round(y, 6)] for x, y in orient(ring).exterior.coords]


def to_json(flags: list[Zone], transform, res: float) -> list[dict]:
    """The array the web app and the iPhone app read; hectares and passesDry are integers."""
    return [
        {
            "id": f"PD-{k:02d}",
            "hectares": int(round(f.ha)),
            "firstSeen": f.first,
            "passesDry": int(f.passes),
            "centroid": centre(f.cells, transform),
            "ring": outline(f.cells, transform, res),
            "lastSeen": f.last,
            "track": int(f.track),
            "tracks": f.tracks,
            "dryShare": round(f.dry, 2),
            "nearbyDryShare": round(f.expected, 2),
            "siteDryShare": round(f.site, 2),
            "check": CHECK,
            "note": NOTE,
        }
        for k, f in enumerate(flags, 1)
    ]


# ---------------------------------------------------------------- reading the web app's files


def _file(url: str):
    prefix = URL_BASE + "/"
    return WEB_DATA / (url[len(prefix) :] if url.startswith(prefix) else "/".join(url.split("/")[-2:]))


def _alpha(path, shape: tuple[int, int]) -> np.ndarray:
    a = np.asarray(Image.open(path).convert("RGBA"))[..., 3]
    if a.shape != shape:  # a map on a different grid: sample it proportionally, as the web app does
        a = a[(np.arange(shape[0]) * a.shape[0]) // shape[0]][:, (np.arange(shape[1]) * a.shape[1]) // shape[1]]
    return a


def _jrc_occurrence(shape: tuple[int, int]) -> np.ndarray | None:
    """JRC occurrence 0-100 on the grid, from jrc-occurrence.png (alpha = 60 + 190 * occurrence / 100, 0 = never)."""
    png = WEB_DATA / "jrc-occurrence.png"
    if not png.exists():
        return None
    a = np.asarray(Image.open(png).convert("RGBA"))[..., 3].astype(np.float32)
    meta = WEB_DATA / "jrc.json"
    w, s, e, n = json.loads(meta.read_text())["bounds"] if meta.exists() else BBOX
    lon = BBOX[0] + (np.arange(shape[1]) + 0.5) * RES
    lat = BBOX[3] - (np.arange(shape[0]) + 0.5) * RES
    pc = np.clip(((lon - w) / (e - w) * a.shape[1]).astype(int), 0, a.shape[1] - 1)
    pr = np.clip(((n - lat) / (n - s) * a.shape[0]).astype(int), 0, a.shape[0] - 1)
    a = a[pr][:, pc]
    return np.where(a > 0, (a - 60) / 190 * 100, 0)


def load(shape: tuple[int, int]):
    """The pass maps by track and each cell's wetness level, from the web app's files."""
    if not WEB_PASSES.exists():
        raise SystemExit(f"no passes yet ({WEB_PASSES}); run `run.py passes` first")
    hist_path = WEB_DATA / "history.json"
    hist = json.loads(hist_path.read_text())["frames"] if hist_path.exists() else []
    frames = [(f["month"], _alpha(_file(f["png"]), shape) > 0) for f in hist if _file(f["png"]).exists()]
    occ = _jrc_occurrence(shape)
    if not frames and occ is None:
        raise SystemExit("no OPERA monthly maps (run.py history) and no JRC map (run.py jrc): nothing says what is usually wet")

    def usual(date: str):
        past = [w for m, w in frames if m[5:7] == date[5:7] and m[:4] < date[:4]]
        if past:
            return np.mean(past, axis=0) >= 0.5
        return occ >= 50 if occ is not None else None

    tracks: dict[int, list[PassMap]] = {}
    for p in json.loads(WEB_PASSES.read_text()):
        m = p.get("measured") or {}
        if not m.get("overlay") or not _file(m["overlay"]).exists():
            continue
        wet = _alpha(_file(m["overlay"]), shape) > 0
        tracks.setdefault(int(p["track"]), []).append(PassMap(p["date"], int(p["track"]), wet, usual(p["date"]), (m.get("coverage") or 0) >= MIN_COVERAGE))

    # how often each cell is wet: past monthly maps from earlier years than the latest pass, else JRC in 10% steps
    latest = max((q.date for seq in tracks.values() for q in seq), default="9999")
    prior = [w for mth, w in frames if mth[:4] < latest[:4]]
    if len(prior) >= MIN_RANK_MAPS:
        level = np.sum(prior, axis=0).astype(np.int64)
    elif occ is not None:
        level = (occ // 10).astype(np.int64)
    else:
        level = np.zeros(shape, np.int64)
    return tracks, level, len(prior) if len(prior) >= MIN_RANK_MAPS else 0


def run(argv: list[str] | None = None) -> dict:
    ap = argparse.ArgumentParser(prog="run.py flags")
    ap.add_argument("--min-contrast", type=float, default=MIN_CONTRAST)
    a = ap.parse_args(argv or [])

    from .grid import AREA, INSIDE, TRANSFORM

    tracks, level, rank_maps = load(INSIDE.shape)
    near_cells = NEAR_M / float(np.sqrt(AREA.mean() * 10_000))
    zones, flags = find(tracks, level, INSIDE, AREA, near_cells, a.min_contrast)
    out = to_json(flags, TRANSFORM, RES)
    WEB_DATA.mkdir(parents=True, exist_ok=True)
    (WEB_DATA / "flags.json").write_text(json.dumps(out, indent=1))
    return {
        "site": SITE.get("slug", SITE.get("name")),
        "passes": {str(t): {"total": len(s), "full": sum(p.full for p in s), "latest": max(p.date for p in s)} for t, s in sorted(tracks.items())},
        "wetnessLevels": f"{rank_maps} past monthly maps" if rank_maps else "JRC occurrence, 10% steps",
        "rule": {"minPasses": MIN_PASSES, "minZoneHa": MIN_ZONE_HA, "minCoverage": MIN_COVERAGE, "nearM": NEAR_M, "minContrast": a.min_contrast},
        "zonesBeforeContrast": [
            {
                "track": z.track,
                "ha": round(z.ha, 1),
                "passesDry": z.passes,
                "firstSeen": z.first,
                "centre": centre(z.cells, TRANSFORM),
                "dryShare": round(z.dry, 2),
                "nearbyDryShare": round(z.expected, 2),
                "siteDryShare": round(z.site, 2),
                "contrast": round(z.contrast, 2),
                "kept": z.kept,
            }
            for z in zones
        ],
        "flags": [{k: f[k] for k in ("id", "hectares", "firstSeen", "passesDry", "centroid", "track", "tracks")} for f in out],
        "written": str(WEB_DATA / "flags.json"),
    }
