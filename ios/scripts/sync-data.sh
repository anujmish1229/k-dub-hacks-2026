#!/bin/sh
# Copies the website's published data into the iOS app bundle (and the widget's small copy).
# Run after the pipeline updates web/: ./scripts/sync-data.sh
set -e
cd "$(dirname "$0")/.."
WEB=../web
OUT=TownLens/Resources/Data
# replace only what this script copies: the offline photos (basemap*.jpg) and narration/ stay
rm -rf "$OUT/passes" "$OUT/history" "$OUT/model"
mkdir -p "$OUT/passes" "$OUT/history" "$OUT/model"
cp "$WEB/src/data/passes.json" "$OUT/"
cp "$WEB/public/data/history.json" "$WEB/public/data/jrc.json" "$WEB/public/data/terrain.json" "$WEB/public/data/water-risk.json" "$OUT/"
cp "$WEB/public/data/landcover.png" "$WEB/public/data/jrc-occurrence.png" "$OUT/"
cp "$WEB/public/data/osm-refuge.geojson" "$WEB/public/data/osm-rivers.geojson" "$WEB/public/data/osm-places.geojson" "$WEB/public/data/osm-water.geojson" "$WEB/public/data/water-risk.geojson" "$OUT/"
cp "$WEB"/public/data/passes/*.png "$OUT/passes/"
cp "$WEB"/public/data/history/*.png "$OUT/history/"
cp "$WEB/public/data/model/meta.json" "$WEB/public/data/model/elevation.bin" "$WEB/public/data/model/occurrence.bin" "$OUT/model/"
# the drainage detector's flags, when the pipeline has written them (otherwise the app shows labelled examples)
[ -f "$WEB/public/data/flags.json" ] && cp "$WEB/public/data/flags.json" "$OUT/"
# the widget only needs the pass list and the monthly normal
mkdir -p TownLensWidget/Data
cp "$WEB/src/data/passes.json" "$WEB/public/data/history.json" TownLensWidget/Data/
du -sh "$OUT"
