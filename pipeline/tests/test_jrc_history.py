"""The JRC history step's pure parts: which tiles a box needs, colours, hectares and the ever-wet "seen" share."""
import numpy as np

from townlens import jrc_history as jh


def test_tiles_for_cano_negro_and_a_straddling_box():
    assert jh.tiles_for((-84.835, 10.80, -84.704, 10.956)) == ["-0000240000-0000360000"]
    two = jh.tiles_for((-80.2, 10.5, -79.8, 10.7))  # crosses lon -80
    assert two == ["-0000240000-0000360000", "-0000240000-0000400000"]


def test_urls():
    t = ["-0000240000-0000360000"]
    assert jh.year_urls(2010, t)[0].endswith("yearlyClassification2010/yearlyClassification2010-0000240000-0000360000.tif")
    assert jh.month_urls("2010-03", t)[0].endswith("MonthlyHistory/LATEST/tiles/2010/2010_03/2010_03-0000240000-0000360000.tif")


def test_colours_and_checker_only_inside_the_ever_wet_zone():
    g = np.array([[3, 2, 1, 0], [0, 0, 0, 0]], np.uint8)
    ever = np.array([[1, 1, 1, 1], [1, 1, 0, 0]], bool)
    out = jh.rgba(g, jh.YEAR_PALETTE, ever)
    assert tuple(out[0, 0]) == jh.PERMANENT_RGBA and tuple(out[0, 1]) == jh.SEASONAL_RGBA
    assert out[0, 2, 3] == 0  # not water: transparent
    # unseen cells get the checker only where water has ever been; never-water cells stay clear
    assert out[1, 2:, 3].sum() == 0
    assert out[1, :2, 3].max() == jh.NODATA_RGBA[3]


def test_stats_count_inside_and_seen_over_the_zone():
    g = np.array([[3, 2, 0], [1, 2, 0]], np.uint8)
    inside = np.ones_like(g, bool)
    area = np.array([2.0, 3.0])  # ha per cell, by row
    s = jh.year_stats(g, inside & (g != 0) | (np.arange(3) == 2), area)
    assert s["permanentHa"] == 2 and s["seasonalHa"] == 2 + 3
    m = jh.month_stats(np.array([[2, 1, 0]], np.uint8), np.ones((1, 3), bool), np.array([1.0]))
    assert m == {"waterHa": 1, "seen": round(2 / 3, 3)}
