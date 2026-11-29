"""The multi-site steps follow the same rules as the rest: report what was skipped, never publish NaN."""

from __future__ import annotations

import io

import numpy as np
import pytest
import requests
from PIL import Image

import run
from townlens import inputs, net, site_base


class _Resp:
    def __init__(self, status: int, content: bytes = b""):
        self.status_code, self.content = status, content

    def raise_for_status(self):
        if self.status_code >= 400:
            raise requests.HTTPError(str(self.status_code))


def _png(rgba) -> bytes:
    buf = io.BytesIO()
    Image.fromarray(np.full((256, 256, 4), rgba, np.uint8), "RGBA").save(buf, format="PNG")
    return buf.getvalue()


@pytest.fixture(autouse=True)
def _clean(monkeypatch):
    net.reset_failures()
    monkeypatch.setattr(site_base.time, "sleep", lambda s: None)
    yield
    net.reset_failures()


def test_an_unreadable_tile_is_recorded_not_silently_filled(monkeypatch):
    # the first tile fails on all 3 attempts; every other tile answers
    seq = iter([requests.ConnectionError("dns")] * 3)

    def flaky(url, **kw):
        e = next(seq, None)
        if e:
            raise e
        return _Resp(200, _png((1, 0, 0, 255)))

    monkeypatch.setattr(site_base.requests, "get", flaky)
    out = site_base._sample_tiles("https://tiles.example/{z}/{x}/{y}.png", 12, lambda a: a[..., 0], missing=np.nan)
    assert np.isnan(out).any()  # the missing tile's cells stay `missing`...
    assert [f for f in net.failures() if f.startswith("tile 12/")]  # ...and run.py will exit 3


def test_a_404_tile_is_not_a_failure(monkeypatch):
    monkeypatch.setattr(site_base.requests, "get", lambda url, **kw: _Resp(404))
    out = site_base._sample_tiles("https://tiles.example/{z}/{x}/{y}.png", 12, lambda a: a[..., 0], missing=0)
    assert not out.any() and net.failures() == []


def test_terrain_with_no_tiles_refuses_instead_of_writing_nan(monkeypatch, tmp_path):
    monkeypatch.setattr(site_base, "WEB_DATA", tmp_path)
    monkeypatch.setattr(site_base.requests, "get", lambda url, **kw: _Resp(404))
    with pytest.raises(net.DataUnavailable):
        site_base.terrain()
    assert not (tmp_path / "model" / "elevation.bin").exists()


def test_overpass_retries_only_network_trouble(monkeypatch):
    def boom(*a, **kw):
        raise KeyError("a bug, not the network")

    monkeypatch.setattr(site_base.requests, "post", boom)
    with pytest.raises(KeyError):
        site_base._overpass("[out:json];")


def test_every_documented_step_is_wired():
    for step in ("jrc", "terrain", "water-risk", "model3d", "discover", "passes", "history", "turbidity", "site-base", "site-model", "flags", "hash-inputs"):
        assert step in run.STEPS
        assert step in run.__doc__


def test_history_takes_last_months(monkeypatch):
    from townlens import history

    seen = []
    monkeypatch.setattr(history, "run", lambda last=0: seen.append(last) or {"months": 0})
    assert run.main(["history", "--last-months", "6"]) == run.EXIT_OK
    assert seen == [6]
    assert run.main(["history", "--last-months", "six"]) == run.EXIT_USAGE


def test_manifest_lines_point_at_the_files(tmp_path):
    cache = tmp_path / "cache" / "pantanal"
    cache.mkdir(parents=True)
    (cache / "osm_homes.json").write_text("{}")
    manifest = tmp_path / "inputs.sha256"
    inputs.write_manifest(cache=cache, manifest=manifest)
    line = manifest.read_text().splitlines()[1]
    assert line.endswith("  cache/pantanal/osm_homes.json")
    assert inputs.read_manifest(manifest) == {"osm_homes.json": inputs.sha256(cache / "osm_homes.json")}
    # and a manifest kept next to its files names them directly
    inputs.write_manifest(cache=cache, manifest=cache / "inputs.sha256")
    assert (cache / "inputs.sha256").read_text().splitlines()[1].endswith("  osm_homes.json")
