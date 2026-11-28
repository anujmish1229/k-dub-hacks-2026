#!/bin/zsh
# Process one watched wetland end to end: TOWNLENS_SITE=<slug> ./run-site.sh [passes]
# passes: how many of the latest NISAR passes to process (default 12)
# run.py exits 3 when a step finished but skipped some granules: that is reported and the next step still runs.
set -u
cd "${0:A:h}" || exit 1  # pipeline/, wherever this is called from
export TOWNLENS_SITE=${TOWNLENS_SITE:?set TOWNLENS_SITE}
N=${1:-12}
[[ "$N" == <1-> ]] || { echo "passes must be a positive whole number, got: $N" >&2; exit 2; }
run() { uv run python -u -W ignore::FutureWarning run.py "$@"; }
step() {  # step <label> <run.py args...>: stop on a failure (1, 2), carry on after skips (3)
  local label=$1; shift
  echo "== $TOWNLENS_SITE: $label"
  run "$@"
  local code=$?
  if (( code == 3 )); then echo "   $label: finished, some items skipped (see above)" >&2
  elif (( code != 0 )); then echo "   $label failed (exit $code)" >&2; exit $code; fi
}
cp sites.json ../web/src/data/sites.json
step base site-base
echo "== $TOWNLENS_SITE: discover"
for i in 1 2 3; do run discover && break; (( i == 3 )) && { echo "   discover failed" >&2; exit 1; }; sleep 10; done
step passes passes --last "$N"
step history history
step model site-model
echo "== $TOWNLENS_SITE: done"
