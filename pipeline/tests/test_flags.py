"""Possible-drainage flags on a small synthetic grid: 60 x 60 cells of 0.25 ha (50 m), all usually wet."""
import json

import numpy as np
from rasterio.transform import Affine

from townlens import flags as F

N = 60
CELL_HA = 0.25
NEAR = F.NEAR_M / 50  # cells
INSIDE = np.ones((N, N), bool)
AREA = np.full(N, CELL_HA)
LEVEL = np.full((N, N), 12, np.int64)  # every cell wet in 12 past monthly maps
DATES = ["2026-10-07", "2026-10-19", "2026-10-31", "2026-11-12", "2026-11-24"]
PATCH = (slice(20, 30), slice(25, 35))  # 10 x 10 cells = 25 ha


def seq(dry_on_pass, usual=None, track=105):
    """Five passes on one track; dry_on_pass(k) is the mask of usually-wet cells that showed no water on pass k."""
    usual = np.ones((N, N), bool) if usual is None else usual
    return {track: [F.PassMap(d, track, usual & ~dry_on_pass(k), usual, True) for k, d in enumerate(DATES)]}


def patch_dry(last: int):
    def dry(k):
        m = np.zeros((N, N), bool)
        if k >= len(DATES) - last:
            m[PATCH] = True
        return m

    return dry


def run(tracks, level=LEVEL):
    return F.find(tracks, level, INSIDE, AREA, NEAR)


def test_patch_drying_inside_wet_surroundings_is_flagged():
    zones, flags = run(seq(patch_dry(3)))
    assert len(flags) == 1
    f = flags[0]
    assert round(f.ha) == 25
    assert f.passes == 3
    assert f.first == DATES[2] and f.last == DATES[-1]
    assert f.dry == 1.0 and f.expected == 0.0

    out = F.to_json(flags, Affine(0.0005, 0.0, -84.8, 0.0, -0.0005, 10.9), 0.0005)
    assert len(out) == 1
    o = json.loads(json.dumps(out))[0]
    assert o["id"] == "PD-01"
    assert isinstance(o["hectares"], int) and o["hectares"] == 25
    assert isinstance(o["passesDry"], int) and o["passesDry"] == 3
    assert o["firstSeen"] == DATES[2]
    assert o["ring"][0] == o["ring"][-1] and 4 <= len(o["ring"]) <= F.MAX_RING_POINTS
    lon, lat = o["centroid"]
    assert -84.8 + 25 * 0.0005 < lon < -84.8 + 35 * 0.0005
    assert 10.9 - 30 * 0.0005 < lat < 10.9 - 20 * 0.0005
    assert o["check"] == "needs checking on the ground"


def test_uniform_site_wide_drying_is_not_flagged():
    zones, flags = run(seq(lambda k: np.ones((N, N), bool) if k >= 2 else np.zeros((N, N), bool)))
    assert zones and not zones[0].kept  # the streak is there, but nothing nearby kept its water
    assert flags == []


def test_shrinking_lake_edge_is_not_flagged():
    # a round lake whose edge (normally wet less often than its middle) dries in a drought
    yy, xx = np.mgrid[:N, :N]
    r = np.hypot(yy - 30, xx - 30)
    usual = r <= 25
    level = np.clip(17 - (r // 3), 0, 17).astype(np.int64)  # wetter toward the middle
    zones, flags = run(seq(lambda k: (r > 15) & usual if k >= 2 else np.zeros((N, N), bool), usual), level)
    assert zones, "the dry edge is a streak zone"
    assert flags == []


def test_two_pass_streak_is_not_flagged():
    zones, flags = run(seq(patch_dry(2)))
    assert zones == [] and flags == []


def test_a_wet_pass_breaks_the_streak():
    zones, flags = run(seq(lambda k: patch_dry(5)(k) if k != 3 else np.zeros((N, N), bool)))
    assert flags == []  # dry, dry, dry, wet, dry: the streak up to the latest pass is 1


def test_same_place_on_two_tracks_is_one_flag():
    tracks = {**seq(patch_dry(3), track=105), **seq(patch_dry(4), track=170)}
    zones, flags = run(tracks)
    assert len(zones) == 2 and len(flags) == 1
    assert flags[0].passes == 4 and flags[0].track == 170
    assert flags[0].tracks == {"105": 3, "170": 4}
