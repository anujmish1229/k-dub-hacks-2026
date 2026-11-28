#!/bin/zsh
# Process one watched wetland end to end: TOWNLENS_SITE=<slug> ./run-site.sh [passes]
# passes: how many of the latest NISAR passes to process (default 12)
set -u
export TOWNLENS_SITE=${TOWNLENS_SITE:?set TOWNLENS_SITE}
N=${1:-12}
run() { uv run python -u -W ignore::FutureWarning run.py "$@"; }
cp sites.json ../web/src/data/sites.json
echo "== $TOWNLENS_SITE: base"; run site-base || exit 1
echo "== $TOWNLENS_SITE: discover"; for i in 1 2 3; do run discover && break; sleep 10; done
echo "== $TOWNLENS_SITE: passes"; run passes --last "$N"
echo "== $TOWNLENS_SITE: history"; run history
echo "== $TOWNLENS_SITE: model"; run site-model
echo "== $TOWNLENS_SITE: done"
