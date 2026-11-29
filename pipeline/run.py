"""Town Lens pipeline entry point.

  uv run python run.py jrc          # long-term water baseline (public, no login)
  uv run python run.py terrain      # elevation + land cover (public, no login)
  uv run python run.py water-risk   # drinking-water risk factors at homes (after jrc + terrain)
  uv run python run.py model3d      # grids for the 3D model (after jrc + terrain)
  uv run python run.py discover     # list NISAR + OPERA granules over the site (public)
  uv run python run.py passes       # process NISAR passes (needs Earthdata login)
  uv run python run.py history      # time machine: one OPERA water map per month (needs Earthdata login)
  uv run python run.py jrc-history  # the water in any year or month 1984-2021, JRC (public, no login; --years-only)
  uv run python run.py turbidity    # water cloudiness (NDTI) on clear Sentinel-2 days, SDG 6.3 (public, no login)
  uv run python run.py site-base    # new sites: OSM outline, water, rivers + ground height (public)
  uv run python run.py site-model   # new sites, after history: how often wet + summary
  uv run python run.py flags        # possible drainage: usually wet but dry on 3+ passes in a row (after passes + history)
  uv run python run.py hash-inputs  # record checksums of the hand-fetched inputs in the site's cache/
  uv run python serve.py            # "Measure with NISAR": the web app's server for areas drawn anywhere
Pick the site with TOWNLENS_SITE=<slug> (pipeline/sites.json); default cano-negro.

Exit codes: 0 success, 1 the step failed, 2 bad command line, 3 finished but skipped some items (granules, tiles).
"""

from __future__ import annotations

import argparse
import json
import logging
import os
import sys
from collections.abc import Callable
from typing import Any

log = logging.getLogger("townlens")

EXIT_OK, EXIT_FAILED, EXIT_USAGE, EXIT_PARTIAL = 0, 1, 2, 3


def _jrc(_: list[str]) -> Any:
    from townlens import jrc

    return jrc.run()


def _terrain(_: list[str]) -> Any:
    from townlens import terrain

    return terrain.run()


def _water_risk(_: list[str]) -> Any:
    from townlens import water_risk

    return water_risk.run()


def _model3d(_: list[str]) -> Any:
    from townlens import model3d

    return model3d.run()


def _discover(_: list[str]) -> Any:
    from townlens import discover

    return discover.run()


def _passes(rest: list[str]) -> Any:
    from townlens import passes

    passes.run(rest)
    return None


def _history(rest: list[str]) -> Any:
    from townlens import history

    ap = argparse.ArgumentParser(prog="run.py history")
    ap.add_argument("--last-months", type=int, default=0, help="keep only the latest N months (a drawn area)")
    a = ap.parse_args(rest)
    return history.run(a.last_months)


def _turbidity(_: list[str]) -> Any:
    from townlens import turbidity

    return turbidity.run()


def _jrc_history(rest: list[str]) -> Any:
    from townlens import jrc_history

    return jrc_history.run(rest)


def _site_base(_: list[str]) -> Any:
    from townlens import site_base

    return site_base.run_base()


def _site_model(_: list[str]) -> Any:
    from townlens import site_base

    return site_base.run_model()


def _flags(rest: list[str]) -> Any:
    from townlens import flags

    return flags.run(rest)


def _hash_inputs(_: list[str]) -> Any:
    from townlens import inputs

    return inputs.write_manifest()


STEPS: dict[str, Callable[[list[str]], Any]] = {
    "jrc": _jrc,
    "terrain": _terrain,
    "water-risk": _water_risk,
    "model3d": _model3d,
    "discover": _discover,
    "passes": _passes,
    "history": _history,
    "turbidity": _turbidity,
    "jrc-history": _jrc_history,
    "site-base": _site_base,
    "site-model": _site_model,
    "flags": _flags,
    "hash-inputs": _hash_inputs,
}


def parse(argv: list[str]) -> argparse.Namespace:
    ap = argparse.ArgumentParser(prog="run.py", description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("-v", "--verbose", action="store_true", help="debug logging")
    ap.add_argument("step", choices=list(STEPS))
    ap.add_argument("rest", nargs=argparse.REMAINDER, help="options for the step (passes: --last N, --track T, ...)")
    return ap.parse_args(argv)


def main(argv: list[str]) -> int:
    try:
        a = parse(argv)
    except SystemExit as e:  # argparse: --help is 0, a bad command line is 2
        return EXIT_OK if e.code == 0 else EXIT_USAGE
    logging.basicConfig(
        level=logging.DEBUG if a.verbose else logging.INFO,
        format="%(levelname)s %(name)s: %(message)s",
        stream=sys.stderr,
    )
    try:
        from townlens import net
    except SystemExit as e:  # townlens.config: unknown TOWNLENS_SITE or a missing drawn area
        log.error("%s", e.code)
        return EXIT_FAILED

    net.reset_failures()
    try:
        result = STEPS[a.step](a.rest)
    except SystemExit as e:  # a step's clear message (missing input, login failed, checksum mismatch, bad option)
        if isinstance(e.code, str):
            log.error("%s", e.code)
            return EXIT_FAILED
        if e.code == 2:  # a step's own argparse rejected its options
            return EXIT_USAGE
        return EXIT_OK if not e.code else (e.code if isinstance(e.code, int) else EXIT_FAILED)
    except Exception:
        log.exception("step %r failed", a.step)
        return EXIT_FAILED
    if result is not None:
        print(json.dumps(result, indent=1, ensure_ascii=False))
    failed = net.failures()
    if failed:
        log.error("%s finished, but %d item(s) were skipped:", a.step, len(failed))
        for f in failed:
            log.error("  %s", f)
        return EXIT_PARTIAL
    return EXIT_OK


if __name__ == "__main__":
    code = main(sys.argv[1:])
    sys.stdout.flush()
    sys.stderr.flush()
    logging.shutdown()
    # earthaccess can leave HTTP threads that keep the interpreter alive after the work is written,
    # so exit hard, but with the real status
    os._exit(code)
