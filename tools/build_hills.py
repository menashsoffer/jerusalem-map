"""The hills around the map, as far as the haze lets one see: public/data/hills.json.

Heights come from the same open elevation tiles as the ground of the map, only coarser. Run after build_scene.py:
    python tools/build_hills.py public/data
"""
import io
import json
import math
import os
import sys
import urllib.request

import numpy as np
from PIL import Image

from israel_grid import to_degrees, to_grid

ORIGIN = (35.2170, 31.7830)
TILE_URL = "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png"
ZOOM, STEP_M, REACH_M = 12, 200, 9000
# Under the map itself the hills stay below its own ground.
BELOW_M, BESIDE_M = 3, 200


def sampler():
    scale, tiles = 2 ** ZOOM * 256, {}

    def tile(x, y):
        if (x, y) not in tiles:
            with urllib.request.urlopen(TILE_URL.format(z=ZOOM, x=x, y=y), timeout=60) as reply:
                red, green, blue = np.moveaxis(np.asarray(Image.open(io.BytesIO(reply.read())).convert("RGB"), float), 2, 0)
            tiles[(x, y)] = red * 256 + green + blue / 256 - 32768
        return tiles[(x, y)]

    def level(x, y):
        return tile(x // 256, y // 256)[y % 256, x % 256]

    def height(lon, lat):
        x = (lon + 180) / 360 * scale - 0.5
        y = (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * scale - 0.5
        left, top = math.floor(x), math.floor(y)
        dx, dy = x - left, y - top
        return ((level(left, top) * (1 - dx) + level(left + 1, top) * dx) * (1 - dy)
                + (level(left, top + 1) * (1 - dx) + level(left + 1, top + 1) * dx) * dy)
    return height


def main(target):
    east, north = to_grid(*ORIGIN)
    grounds = []
    for folder in ("", "old-city"):
        with open(os.path.join(target, folder, "base.json")) as file:
            base = json.load(file)[0]
        grounds.append((base["minX"], base["minZ"], base["step"], np.array(base["heights"], float).reshape(base["rows"], base["cols"]) / 10))
    height = sampler()
    count = 2 * REACH_M // STEP_M + 1
    heights = []
    for row in range(count):
        for col in range(count):
            x, z = col * STEP_M - REACH_M, row * STEP_M - REACH_M
            lon, lat = to_degrees(east + x, north - z)
            value = height(float(lon), float(lat))
            for min_x, min_z, step, own in grounds:
                # The lowest ground of the map around this corner: whatever is drawn between two corners then stays under it.
                left, right = (x - BESIDE_M - min_x) / step, (x + BESIDE_M - min_x) / step
                top, bottom = (z - BESIDE_M - min_z) / step, (z + BESIDE_M - min_z) / step
                part = own[max(0, math.floor(top)):max(0, math.ceil(bottom) + 1), max(0, math.floor(left)):max(0, math.ceil(right) + 1)]
                if part.size:
                    value = min(value, part.min() - BELOW_M)
            heights.append(round(value))
    path = os.path.join(target, "hills.json")
    with open(path, "w") as file:
        json.dump({"minX": -REACH_M, "minZ": -REACH_M, "step": STEP_M, "cols": count, "heights": heights}, file, separators=(",", ":"))
    print("hills.json", os.path.getsize(path) // 1024, "KB", count, "x", count, "from", min(heights), "to", max(heights), "m")


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else "public/data")
