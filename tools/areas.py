"""The areas that the map is made of. Each one is loaded on its own, see docs/areas.md.

`ground` is the rectangle of terrain in metres around ORIGIN (x east, z south), on a grid of 20 m that all areas share.
Grounds touch and do not overlap. Everything belongs to one area: things that an earlier area in this list holds are left out of a later one.
"""
import numpy as np
import shapely

AREAS = {
    # `core`, in degrees, is what the first version of the map held. Its rows come first, so that buildings and roads keep their numbers.
    # East of it the area is filled up to its edge, because the Old City goes on there.
    "center": {"folder": "", "ground": (-1297, -1214, 1303, 1226), "core": (35.2050, 31.7735, 35.2290, 31.7925), "fill": (1137, -1214, 1303, 1226)},
    "old-city": {"folder": "old-city", "ground": (1303, -234, 2263, 1346)},
}


def in_core(area, row):
    west, south, east, north = area["core"]
    box = row["bbox"]
    return box["xmin"] < east and box["xmax"] > west and box["ymin"] < north and box["ymax"] > south


def select(rows, name):
    """The rows of an area, in a fixed order. A row that crosses the edge comes back for both sides; `holds` says whose it is."""
    area = AREAS[name]
    if "core" not in area:
        ground = shapely.box(*area["ground"])
        return [row for row in rows if row["shape"].intersects(ground)]
    core = [row for row in rows if in_core(area, row)]
    known, fill = {id(row) for row in core}, shapely.box(*area["fill"])
    return core + [row for row in rows if id(row) not in known and row["shape"].intersects(fill)]


def holds(name, row, point):
    """Whether a building, or a piece of road, belongs to this area. `point` is its middle."""
    for other, area in AREAS.items():
        x0, z0, x1, z1 = area.get("fill", area["ground"])
        is_own = ("core" in area and in_core(area, row)) or (x0 <= point.x < x1 and z0 <= point.y < z1)
        if is_own or other == name:
            return is_own and other == name
    raise KeyError(name)
