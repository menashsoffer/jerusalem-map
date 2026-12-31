"""Download the open map files of all areas of the map that build_scene.py and build_streets.py read. No account is needed.

Usage: python tools/download_overture.py <dir for the parquet files>

A newer release than this one changes the map: run npm run check and check the numbers in docs/ after building from it.
"""
import os
import sys

import pyarrow.compute as compute
import pyarrow.dataset as dataset
import pyarrow.fs as fs
import pyarrow.parquet as parquet

RELEASE = "overturemaps-us-west-2/release/2026-12-16.0"
WEST, SOUTH, EAST, NORTH = 35.2050, 31.7705, 35.2415, 31.7925
TYPES = {"building": "buildings", "segment": "transportation", "connector": "transportation", "land_use": "base", "land": "base", "infrastructure": "base"}


def main(folder):
    os.makedirs(folder, exist_ok=True)
    storage = fs.S3FileSystem(anonymous=True, region="us-west-2")
    box = lambda side: compute.field("bbox", side)
    is_inside = (box("xmin") < EAST) & (box("xmax") > WEST) & (box("ymin") < NORTH) & (box("ymax") > SOUTH)
    for name, theme in TYPES.items():
        source = dataset.dataset(f"{RELEASE}/theme={theme}/type={name}/", filesystem=storage, format="parquet")
        table = source.to_table(filter=is_inside)
        parquet.write_table(table, os.path.join(folder, f"{name}.parquet"))
        print(name, table.num_rows, flush=True)


if __name__ == "__main__":
    main(sys.argv[1])
