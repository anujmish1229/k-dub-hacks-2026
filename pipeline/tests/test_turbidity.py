"""NDTI, the clear-day test, the water mask and the level rule on synthetic arrays (no network)."""
import numpy as np

from townlens import turbidity as t


def test_ndti_values_and_guards():
    red = np.array([0.06, 0.04, 0.05, np.nan, -0.01, 0.003])
    green = np.array([0.04, 0.06, 0.05, 0.05, 0.05, 0.004])
    v = t.ndti(red, green)
    assert np.isclose(v[0], 0.2)  # more red than green: silty
    assert np.isclose(v[1], -0.2)  # more green than red: clear
    assert v[2] == 0
    assert np.isnan(v[3]) and np.isnan(v[4])  # missing or negative reflectance
    assert np.isnan(v[5])  # too dark for a stable ratio


def test_level_rule():
    base = t.baseline([i / 100 for i in range(1, 21)])  # 0.01 .. 0.20
    assert base["n"] == 20
    assert base["p25"] < base["p50"] < base["p75"] < base["p90"]
    assert t.level(base["p50"], base) == "usual"
    assert t.level(base["p75"], base) == "usual"  # at p75 is still usual: strictly above
    assert t.level((base["p75"] + base["p90"]) / 2, base) == "higher"
    assert t.level(base["p90"] + 0.001, base) == "much-higher"
    few = t.baseline([0.0, 0.1, 0.2])
    assert t.level(1.0, few) == "usual"  # too little history to call anything higher


def scene():
    """A 60x60 box: a lake (occurrence 80) in the middle, cloud over its left side, land around."""
    n = 60
    occ = np.zeros((n, n), np.uint8)
    occ[10:50, 10:50] = 80
    scl = np.full((n, n), 4, np.uint8)  # vegetation
    scl[10:50, 10:50] = 6  # water
    scl[10:50, 10:18] = 9  # cloud over 8 of the lake's 40 columns
    scl[0:5, 0:5] = 6  # a pond outside the ever-wet zone
    return scl, occ


def test_clear_share_counts_the_usually_wet_cells_only():
    scl, occ = scene()
    assert np.isclose(t.clear_share(scl, occ >= 50), 32 / 40)
    assert t.clear_share(scl, np.zeros_like(occ, bool)) == 0.0


def test_water_cells_drop_cloud_edge_shore_and_outside():
    scl, occ = scene()
    w = t.water_cells(scl, occ, buffer=3)
    assert not w[0:5, 0:5].any()  # outside the ever-wet zone
    assert not w[:, :21].any()  # cloud (cols 10-17) plus 3 cells of buffer
    assert not w[10].any() and not w[49].any()  # shore ring removed
    assert w[20:40, 25:45].all()  # the open middle stays


def test_summary_and_map_on_a_two_part_lake():
    scl, occ = scene()
    red = np.full(scl.shape, 0.04)
    green = np.full(scl.shape, 0.06)  # clear water: NDTI -0.2
    red[10:50, 40:50], green[10:50, 40:50] = 0.08, 0.04  # a silty patch: NDTI +0.333
    idx = t.ndti(red, green)
    w = t.water_cells(scl, occ, buffer=0)
    s = t.summarize(idx, w)
    assert np.isclose(s["ndti"], -0.2)  # most water is clear
    assert s["ndtiP90"] > 0.3  # the murkiest tenth is the silty patch
    assert s["waterPixels"] == int(w.sum())
    rgba = t.colorize(idx, w)
    assert (rgba[~w, 3] == 0).all()  # transparent off the water
    assert tuple(rgba[30, 25, :3]) == t.RAMP[0][1]  # clear end of the ramp
    assert tuple(rgba[30, 45, :3]) == t.RAMP[-1][1]  # murky end
    assert t.summarize(idx, np.zeros_like(w)) is None
