"""Run passes.process() end to end with a fake NISAR read (UTM 16N) and no OPERA, writing to a temp dir."""

import numpy as np
from rasterio.crs import CRS
from rasterio.transform import Affine
from rasterio.warp import transform

from townlens import opera, passes


def fake_read(_p):
    # 20 m UTM grid around the refuge, with a lake on the Laguna Caño Negro
    crs = CRS.from_epsg(32616)
    xs, ys = transform(CRS.from_epsg(4326), crs, [-84.86, -84.68], [10.98, 10.78])
    x0, y0 = xs[0], ys[0]
    w, h = int((xs[1] - xs[0]) / 20), int((ys[0] - ys[1]) / 20)
    rng = np.random.default_rng(0)
    hh_db = np.full((h, w), -9.0)
    hv_db = np.full((h, w), -15.0)
    lx, ly = transform(CRS.from_epsg(4326), crs, [-84.79, -84.77], [10.89, 10.875])
    c0, c1 = int((lx[0] - x0) / 20), int((lx[1] - x0) / 20)
    r0, r1 = int((y0 - ly[0]) / 20), int((y0 - ly[1]) / 20)
    hh_db[r0:r1, c0:c1] = -22
    hv_db[r0:r1, c0:c1] = -30
    hh = (10 ** (hh_db / 10) * rng.gamma(4, 0.25, (h, w))).astype(np.float32)
    hv = (10 ** (hv_db / 10) * rng.gamma(4, 0.25, (h, w))).astype(np.float32)
    return hh, hv, Affine(20, 0, x0, 0, -20, y0), crs


def test_process_offline(tmp_path, monkeypatch):
    monkeypatch.setattr(passes, "read_nisar", fake_read)
    monkeypatch.setattr(opera, "dates_near", lambda d, days=3: [])
    monkeypatch.setattr(passes, "WEB_DATA", tmp_path)
    p = {"id": "x", "date": "2026-11-24", "track": 105, "conceptId": "c"}
    m = passes.process(p, {"11": {"lowHa": 300, "medianHa": 400, "highHa": 500, "dates": 6}})
    # the fake lake is about 2.2 km x 1.65 km, roughly 360 ha, all inside the refuge
    assert 250 < m["openWaterHa"] < 450, m
    assert m["vegWaterHa"] < 20
    assert m["coverage"] > 0.95
    assert m["pctOpenVsNormal"] is not None
    assert (tmp_path / "passes" / "2026-11-24-105.png").exists()


def _setup_run(tmp_path, monkeypatch, process):
    import json

    from townlens import net

    base = {"cycle": 1, "track": 105, "direction": "ascending", "frame": 8, "time": "11:30", "crid": "P05000", "collection": "provisional", "conceptId": "c"}
    found = [{**base, "id": f"g{i}", "date": f"2026-11-{i:02d}"} for i in (1, 2)]
    (tmp_path / "discover.json").write_text(json.dumps({"nisar": found}))
    web = tmp_path / "passes.json"
    web.write_text("[]")
    monkeypatch.setattr(passes, "CACHE", tmp_path)
    monkeypatch.setattr(passes, "WEB_PASSES", web)
    monkeypatch.setattr(passes, "login", lambda: None)
    monkeypatch.setattr(passes, "process", process)
    monkeypatch.setattr(net.time, "sleep", lambda s: None)
    net.reset_failures()
    return web


def test_run_skips_and_records_unreadable_pass(tmp_path, monkeypatch):
    import json

    import requests

    from townlens import net

    def process(p, normal):
        if p["id"] == "g1":
            raise requests.ConnectionError("Max retries exceeded")
        return {"openWaterHa": 1, "vegWaterHa": 0, "check": None}

    web = _setup_run(tmp_path, monkeypatch, process)
    passes.run(["--skip-normal"])
    out = json.loads(web.read_text())
    assert [p["id"] for p in out] == ["g2"]
    assert len(net.failures()) == 1 and "g1" not in net.failures()[0] and "2026-11-01" in net.failures()[0]


def test_run_stops_on_a_bug(tmp_path, monkeypatch):
    import pytest

    def process(p, normal):
        raise KeyError("medianHa")

    web = _setup_run(tmp_path, monkeypatch, process)
    with pytest.raises(KeyError):
        passes.run(["--skip-normal"])
    assert web.read_text() == "[]"  # nothing half-written
