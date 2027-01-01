#!/bin/sh
# Builds the map files of every area. usage: tools/build_all.sh <dir with Overture parquet files> [python]
# Then update the sizes in src/data/areas.ts; src/data/areas.test.ts says which.
set -e
python="${2:-python3}"
for area in center old-city; do "$python" tools/build_scene.py "$1" "$area" public/data; done
for area in center old-city; do "$python" tools/build_streets.py "$1" "$area" public/data & done
wait
node tools/pack_streets.mjs public/data public/data/old-city
"$python" tools/build_hills.py public/data
