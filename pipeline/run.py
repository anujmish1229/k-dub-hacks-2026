"""Town Lens pipeline entry point.

  uv run python run.py jrc        # long-term water baseline (public, no login)
  uv run python run.py terrain    # elevation + land cover (public, no login)
  uv run python run.py water-risk # drinking-water risk factors at homes (after jrc + terrain)
  uv run python run.py model3d    # grids for the 3D model (after jrc + terrain)
  uv run python run.py discover   # list NISAR + OPERA granules over Caño Negro (public)
  uv run python run.py passes     # process NISAR passes (needs Earthdata login)
  uv run python run.py history    # time machine: one OPERA water map per month (needs Earthdata login)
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

        print(json.dumps(history.run(), indent=1))
    else:
        raise SystemExit(__doc__)


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else "")
    sys.stdout.flush()
    # earthaccess can leave HTTP threads that keep the interpreter alive after the work is written
    import os

    os._exit(0)
