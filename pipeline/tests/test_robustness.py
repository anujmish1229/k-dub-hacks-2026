"""Offline tests for the audit fixes: DEM fill values, grid indexing, safe JSON, retries, dedupe, checksums."""

from __future__ import annotations

import json
import subprocess
import sys

import numpy as np
import pytest
import requests

from townlens import discover, grid, inputs, model3d, net, output, water_risk
from townlens.grid import COLS, RES, ROWS, TRANSFORM, cell_of, dem_valid, lagoon_surface

# --- DEM fill values and the lagoon surface -------------------------------------------------


def test_dem_fill_values_are_not_elevations():
    dem = np.array([[30.0, -9999.0], [-32767.0, np.nan]], np.float32)
    assert dem_valid(dem).tolist() == [[True, False], [False, False]]
    assert water_risk.elevation_at(dem, 0, 0) == 30.0
    assert water_risk.elevation_at(dem, 0, 1) is None  # FABDEM fill
    assert water_risk.elevation_at(dem, 1, 0) is None  # Copernicus fill
    assert water_risk.elevation_at(dem, 1, 1) is None


def test_lagoon_surface_ignores_fill_and_refuses_empty():
    dem = np.array([[35.0, -9999.0, 36.0, 50.0]], np.float32)
    wc = np.array([[80, 80, 80, 10]], np.uint8)
    assert lagoon_surface(dem, wc) == pytest.approx(35.5)
    with pytest.raises(ValueError, match="no valid DEM"):
        lagoon_surface(np.array([[-9999.0]], np.float32), np.array([[80]], np.uint8))


# --- point to grid cell ---------------------------------------------------------------------


def test_cell_of_corners_and_outside():
    west, north = TRANSFORM.c, TRANSFORM.f
    assert cell_of(west + RES / 2, north - RES / 2) == (0, 0)
    assert cell_of(west + (COLS - 0.5) * RES, north - (ROWS - 0.5) * RES) == (ROWS - 1, COLS - 1)
    # half a cell west or north of the grid used to snap onto column/row 0 (int() rounds toward zero)
    assert cell_of(west - RES / 2, north - RES / 2) is None
    assert cell_of(west + RES / 2, north + RES / 2) is None
    assert cell_of(west + COLS * RES + RES / 2, north - RES / 2) is None


# --- 3D model -------------------------------------------------------------------------------


def test_elevation_encoding_clips_instead_of_wrapping():
    out = model3d.encode_elevation(np.array([-1.0, 0.0, 35.13, 7000.0]))
    assert out.dtype == np.dtype("<u2")
    assert out.tolist() == [0, 0, 351, 65535]


def test_fill_and_smooth_refuses_an_empty_dem():
    with pytest.raises(ValueError, match="no valid cells"):
        model3d.fill_and_smooth(np.full((5, 5), -9999.0, np.float32))
    filled = model3d.fill_and_smooth(np.array([[30.0, -9999.0], [30.0, 30.0]], np.float32))
    assert np.allclose(filled, 30.0)


# --- published JSON -------------------------------------------------------------------------


def test_write_json_rejects_nan_and_keeps_old_file(tmp_path):
    p = tmp_path / "out.json"
    output.write_json(p, {"ok": 1})
    for bad in (float("nan"), float("inf")):
        with pytest.raises(ValueError):
            output.write_json(p, {"ok": bad})
    assert json.loads(p.read_text()) == {"ok": 1}
    assert [f.name for f in tmp_path.iterdir()] == ["out.json"]  # no temp files left behind


def test_atomic_path_leaves_target_untouched_on_error(tmp_path):
    p = tmp_path / "x.bin"
    p.write_bytes(b"old")
    with pytest.raises(RuntimeError), output.atomic_path(p) as tmp:
        tmp.write_bytes(b"half-written")
        raise RuntimeError("crash mid-write")
    assert p.read_bytes() == b"old"
    assert [f.name for f in tmp_path.iterdir()] == ["x.bin"]


# --- retry policy ---------------------------------------------------------------------------


def test_network_errors_are_retried_with_backoff():
    calls, waits = [], []

    def flaky():
        calls.append(1)
        if len(calls) < 3:
            raise requests.ConnectionError("Max retries exceeded")
        return "ok"

    assert net.with_retry(flaky, "x", attempts=3, base_delay=5, sleep=waits.append) == "ok"
    assert waits == [5, 10]


def test_retry_gives_up_after_attempts():
    with pytest.raises(TimeoutError):
        net.with_retry(lambda: (_ for _ in ()).throw(TimeoutError()), "x", attempts=2, sleep=lambda s: None)


@pytest.mark.parametrize("err", [KeyError("measured"), TypeError("bad"), FileNotFoundError("gone"), net.DataUnavailable("no cover")])
def test_bugs_and_permanent_errors_are_not_retried(err):
    calls = []

    def fail():
        calls.append(1)
        raise err

    with pytest.raises(type(err)):
        net.with_retry(fail, "x", sleep=lambda s: pytest.fail("should not wait"))
    assert len(calls) == 1


def test_programming_errors_are_not_skippable():
    assert not issubclass(KeyError, net.SKIPPABLE_ERRORS)
    assert issubclass(requests.ConnectionError, net.SKIPPABLE_ERRORS)


# --- discovery is deterministic -------------------------------------------------------------


def _title(crid: str, track: str = "105") -> str:
    return f"NISAR_L2_PR_GCOV_012_{track}_A_008_4005_DHDH_A_20261124T113000_20261124T113030_{crid}_N_F_J_001"


def test_nisar_dedupe_does_not_depend_on_cmr_order(monkeypatch):
    feeds = {
        discover.NISAR_PROVISIONAL: [{"title": _title("P05000")}, {"title": _title("P04000")}, {"title": _title("P01000", "106")}],
        discover.NISAR_VALIDATED: [],
    }
    monkeypatch.setattr(discover, "_granules", lambda concept, t, b: list(feeds[concept]))
    a = discover.nisar()
    feeds[discover.NISAR_PROVISIONAL].reverse()
    b = discover.nisar()
    assert a == b
    assert [p["crid"] for p in a] == ["P05000", "P01000"]  # newest processing wins for track 105

    feeds[discover.NISAR_VALIDATED] = [{"title": _title("P00100")}]
    c = discover.nisar()
    assert c[0]["collection"] == "validated"  # validated wins over a newer provisional


def test_cmr_paging_is_retried(monkeypatch):
    calls = []

    def page(concept, temporal, bbox, n):
        calls.append(n)
        if len(calls) == 1:
            raise requests.Timeout()
        return [{"title": "x"}] * (discover.PAGE if n == 1 else 3)

    monkeypatch.setattr(discover, "_page", page)
    monkeypatch.setattr(net.time, "sleep", lambda s: None)
    assert len(discover._granules("c", "t", "b")) == discover.PAGE + 3
    assert calls == [1, 1, 2]


# --- lazy refuge outline and input checksums ------------------------------------------------


def test_importing_grid_does_not_read_web_files():
    code = "import townlens.config as c; c.REFUGE_GEOJSON = None; import townlens.grid, townlens.water_risk, townlens.passes"
    subprocess.run([sys.executable, "-c", code], check=True, cwd=grid.__file__.rsplit("/townlens/", 1)[0])
    grid.inside.cache_clear()
    m = grid.inside()
    assert m.shape == (ROWS, COLS) and m.any()
    assert grid.inside() is m  # read once


def test_input_checksums(tmp_path, caplog):
    cache, manifest = tmp_path / "cache", tmp_path / "inputs.sha256"
    cache.mkdir()
    (cache / "osm_homes.json").write_text('{"elements": []}')
    inputs.verify("osm_homes.json", cache=cache, manifest=manifest)  # no manifest: warns only
    assert "no checksum" in caplog.text

    assert set(inputs.write_manifest(cache, manifest)) == {"osm_homes.json"}
    inputs.verify("osm_homes.json", "N10W085_FABDEM_V1-2.tif", cache=cache, manifest=manifest)

    (cache / "osm_homes.json").write_text('{"elements": [1]}')
    with pytest.raises(inputs.InputMismatch):
        inputs.verify("osm_homes.json", cache=cache, manifest=manifest)
