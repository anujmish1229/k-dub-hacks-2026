"""Synthetic radar scene: land, a dark lake and a bright flooded-forest patch with speckle."""

import numpy as np

from townlens.process import LAND, OPEN, VEG, agreement, classify


def scene(seed=0):
    rng = np.random.default_rng(seed)
    h = w = 200
    hh_db = np.full((h, w), -9.0)  # land
    hv_db = np.full((h, w), -15.0)
    hh_db[40:110, 30:120] = -22.0  # open water
    hv_db[40:110, 30:120] = -30.0
    hh_db[130:180, 120:180] = 0.0  # flooded forest: bright HH, HH-HV large
    hv_db[130:180, 120:180] = -12.0

    def speckle():
        return rng.gamma(4.0, 1 / 4.0, (h, w))  # 4-look speckle

    hh = 10 ** (hh_db / 10) * speckle()
    hv = 10 ** (hv_db / 10) * speckle()
    truth = np.zeros((h, w), np.uint8)
    truth[40:110, 30:120] = OPEN
    truth[130:180, 120:180] = VEG
    return hh, hv, truth


def test_classes_match_truth():
    hh, hv, truth = scene()
    cls, th, _ = classify(hh, hv)
    # the speckle filter softens patch edges, so the small vegetation patch scores a bit lower
    for k, floor in ((LAND, 0.95), (OPEN, 0.9), (VEG, 0.85)):
        m = truth == k
        assert (cls[m] == k).mean() > floor, (k, (cls[m] == k).mean())
    assert -24 <= th.open_db <= -14


def test_agreement_scores():
    hh, hv, truth = scene(1)
    cls, _, _ = classify(hh, hv)
    s = agreement(cls, truth > 0, np.ones_like(truth, bool))
    assert s["f1"] > 0.9


def test_nan_is_nodata():
    hh, hv, _ = scene(2)
    hh[:10] = np.nan
    cls, _, _ = classify(hh, hv)
    assert (cls[:10] == 255).all()
