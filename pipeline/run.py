"""Town Lens pipeline entry point.

  uv run python run.py jrc        # long-term water baseline (public, no login)
  uv run python run.py terrain    # elevation + land cover (public, no login)
  uv run python run.py water-risk # drinking-water risk factors at homes (after jrc + terrain)
  uv run python run.py model3d    # grids for the 3D model (after jrc + terrain)
  uv run python run.py discover   # list NISAR + OPERA granules over Caño Negro (public)
  uv run python run.py passes     # process NISAR passes (needs Earthdata login)
  uv run python run.py history    # time machine: one OPERA water map per month (needs Earthdata login)
  uv run python run.py jrc-history  # the water in any year or month 1984-2021, JRC (public, no login; --years-only)
  uv run python run.py turbidity  # water cloudiness (NDTI) on clear Sentinel-2 days, SDG 6.3 (public, no login)
  uv run python run.py site-base  # new sites: OSM outline, water, rivers + ground height (public)
  uv run python run.py site-model # new sites, after history: how often wet + summary
  uv run python run.py flags      # possible drainage: usually wet but dry on 3+ passes in a row (after passes + history)
  uv run python serve.py          # "Measure with NISAR": the web app's server for areas drawn anywhere
Pick the site with TOWNLENS_SITE=<slug> (pipeline/sites.json); default cano-negro.
"""
import json
import sys


def main(cmd: str):
    if cmd == "jrc":
        from townlens import jrc

        print(json.dumps(jrc.run(), indent=1))
    elif cmd == "terrain":
        from townlens import terrain

        print(json.dumps(terrain.run(), indent=1, ensure_ascii=False))
    elif cmd == "water-risk":
        from townlens import water_risk

        print(json.dumps(water_risk.run(), indent=1))
    elif cmd == "model3d":
        from townlens import model3d

        print(json.dumps(model3d.run(), indent=1))
    elif cmd == "discover":
        from townlens import discover

        print(json.dumps(discover.run(), indent=1))
    elif cmd == "passes":
        from townlens import passes

        passes.run(sys.argv[2:])
    elif cmd == "history":
        from townlens import history

        last = int(sys.argv[sys.argv.index("--last-months") + 1]) if "--last-months" in sys.argv else 0
        print(json.dumps(history.run(last), indent=1))
    elif cmd == "turbidity":
        from townlens import turbidity

        print(json.dumps(turbidity.run(), indent=1))
    elif cmd == "jrc-history":
        from townlens import jrc_history

        print(json.dumps(jrc_history.run(sys.argv[2:]), indent=1))
    elif cmd == "site-base":
        from townlens import site_base

        print(json.dumps(site_base.run_base(), indent=1))
    elif cmd == "flags":
        from townlens import flags

        print(json.dumps(flags.run(sys.argv[2:]), indent=1, ensure_ascii=False))
    elif cmd == "site-model":
        from townlens import site_base

        print(json.dumps(site_base.run_model(), indent=1, ensure_ascii=False))
    else:
        raise SystemExit(__doc__)


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else "")
    sys.stdout.flush()
    # earthaccess can leave HTTP threads that keep the interpreter alive after the work is written
    import os

    os._exit(0)
