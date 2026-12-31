"""Turn open map files (Overture Maps + AWS elevation tiles) into the small JSON files the app loads.

Usage: python tools/build_scene.py <dir with Overture parquet files> <area> public/data   (areas: see areas.py)

Coordinates are metres in the Israeli grid (EPSG:2039) around ORIGIN: x = east, z = south.
Every height and floor count carries its origin: "mapped" (written by OSM mappers) or "estimate".
"""
import hashlib
import io
import json
import math
import os
import statistics
import sys
import urllib.request

import numpy as np
import pyarrow.parquet as parquet
import shapely
from PIL import Image
from scipy.ndimage import gaussian_filter, map_coordinates
from shapely.ops import substring

from areas import AREAS, holds, select
from israel_grid import to_degrees, to_grid
from plates import as_data, level_at, press_down

ORIGIN = (35.2170, 31.7830)
STOREY_M = 3.2
TERRAIN_STEP_M = 20
TILE_ZOOM = 14
TILE_URL = "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png"

# Kerb to kerb, parking included: (width both ways, width one way, default speed). Typical values, not measured.
DRIVE_CLASSES = {"trunk": (14, 10.5, 50), "primary": (13, 10, 50), "secondary": (11.5, 7, 40), "tertiary": (10, 6.5, 40),
                 "residential": (8.5, 6, 30), "living_street": (6, 5, 20), "unclassified": (8, 6, 30), "service": (4.5, 4, 15)}
WALK_CLASSES = {"pedestrian": 7, "footway": 2, "steps": 2.5, "path": 1.8, "cycleway": 2, "track": 3}

origin_east, origin_north = to_grid(*ORIGIN)


def local(geometry):
    def convert(lon, lat):
        east, north = to_grid(lon, lat)
        return np.asarray(east) - origin_east, origin_north - np.asarray(north)
    return shapely.transform(geometry, convert, interleaved=False)


def read(folder, name, area):
    rows = parquet.read_table(os.path.join(folder, f"{name}.parquet")).to_pylist()
    for row, shape in zip(rows, local(shapely.from_wkb([row["geometry"] for row in rows]))):
        row["shape"] = shape
    return select(rows, area)


def flat(coords):
    return [round(value * 10) for point in coords for value in point[:2]]


# Slips of the pen in the names of the open map.
NAME_FIXES = {".כנסית התרנגול": "כנסיית התרנגול", "כנסיית אלכסמדר נבסקי": "כנסיית אלכסנדר נבסקי"}


def hebrew_name(row):
    names = row["names"]
    if not names:
        return None
    name = dict(names["common"] or []).get("he") or names["primary"]
    return NAME_FIXES.get(name, name) if name and not name.strip().isdigit() else None


def tile_position(lon, lat):
    scale = 2 ** TILE_ZOOM
    latitude = math.radians(lat)
    return (lon + 180) / 360 * scale, (1 - math.asinh(math.tan(latitude)) / math.pi) / 2 * scale


def build_terrain(bounds):
    min_x, min_z, max_x, max_z = bounds
    cols = math.ceil((max_x - min_x) / TERRAIN_STEP_M) + 1
    rows = math.ceil((max_z - min_z) / TERRAIN_STEP_M) + 1
    xs, zs = np.meshgrid(min_x + np.arange(cols) * TERRAIN_STEP_M, min_z + np.arange(rows) * TERRAIN_STEP_M)
    lon, lat = to_degrees(xs + origin_east, origin_north - zs)
    positions = np.array([tile_position(a, b) for a, b in zip(lon.ravel(), lat.ravel())])
    # A few pixels more on every side, so that neighbouring areas smooth the same picture and meet at the same height.
    tx0, ty0 = np.floor(positions.min(axis=0) - 0.05).astype(int)
    tx1, ty1 = np.floor(positions.max(axis=0) + 0.05).astype(int)
    mosaic = np.zeros(((ty1 - ty0 + 1) * 256, (tx1 - tx0 + 1) * 256))
    for ty in range(ty0, ty1 + 1):
        for tx in range(tx0, tx1 + 1):
            with urllib.request.urlopen(TILE_URL.format(z=TILE_ZOOM, x=tx, y=ty)) as response:
                pixels = np.asarray(Image.open(io.BytesIO(response.read())).convert("RGB"), dtype=float)
            heights = pixels[..., 0] * 256 + pixels[..., 1] + pixels[..., 2] / 256 - 32768
            mosaic[(ty - ty0) * 256:(ty - ty0 + 1) * 256, (tx - tx0) * 256:(tx - tx0 + 1) * 256] = heights
    smooth = gaussian_filter(mosaic, 2.5)
    sampled = map_coordinates(smooth, [(positions[:, 1] - ty0) * 256 - 0.5, (positions[:, 0] - tx0) * 256 - 0.5], order=1)
    return {"minX": min_x, "minZ": min_z, "step": TERRAIN_STEP_M, "cols": cols, "rows": rows,
            "heights": sampled.reshape(rows, cols)}


def ground_at(terrain, x, z):
    level = level_at(terrain["area"], x, z)
    if level is not None:
        return level
    column = min(max((x - terrain["minX"]) / terrain["step"], 0), terrain["cols"] - 1.001)
    row = min(max((z - terrain["minZ"]) / terrain["step"], 0), terrain["rows"] - 1.001)
    c, r = int(column), int(row)
    fc, fr = column - c, row - r
    h = terrain["heights"]
    # Same triangle split as the mesh in src/scene/terrain.ts, so nothing floats or sinks.
    if fc + fr <= 1:
        return h[r, c] + (h[r, c + 1] - h[r, c]) * fc + (h[r + 1, c] - h[r, c]) * fr
    return h[r + 1, c + 1] + (h[r + 1, c] - h[r + 1, c + 1]) * (1 - fc) + (h[r, c + 1] - h[r + 1, c + 1]) * (1 - fr)


def chance(key):
    return int(hashlib.sha256(key.encode()).hexdigest()[:8], 16) / 0xFFFFFFFF


def estimate_floors(area, local_area, kind, key):
    """A guess for looks only: dense old quarters are low, larger plots are taller."""
    luck = chance(key)
    if kind in ("religious", "outbuilding", "service"):
        return 1 if area < 80 else 2
    if area < 70:
        return 1 + round(luck)
    if local_area < 190:
        return 2 + round(luck * 1.4)
    if area < 220:
        return 3 + round(luck)
    if area < 600:
        return 4 + round(luck * 2)
    return 4 + round(luck * 3)


def hip_rectangle(shape):
    """Corners of the roof rectangle, long side first. None when the plan is not close to a rectangle."""
    rectangle = shape.minimum_rotated_rectangle
    if shape.area / rectangle.area < 0.82:
        return None
    corners = list(shapely.geometry.polygon.orient(rectangle).exterior.coords[:-1])
    if math.dist(corners[0], corners[1]) < math.dist(corners[1], corners[2]):
        corners = corners[1:] + corners[:1]
    return flat(corners)


# Tombs cut from the rock in the Kidron Valley: Absalom, the sons of Hezir, Zechariah, and Pharaoh's Daughter in Silwan. As houses with windows they would be wrong, so they wait for shapes of their own.
# The last one is an outline beside them that software saw in an aerial photo.
NOT_HOUSES = {"73370481-e0c8-4963-afd6-2d79a725a28e", "d6434ffd-c606-44ed-a4e8-f8c0ca36cd54", "fafd0815-209a-4e47-a88e-59635066274d", "881a0ce4-126c-4235-870e-b111669cd247", "a11a42ae-13d5-4368-ad97-19f5e98a3588"}


def build_buildings(rows, streets, terrain, area):
    kept = []
    for row in rows:
        if row["is_underground"] or row["class"] in ("roof", "shelter") or row["id"] in NOT_HOUSES or not holds(area, row, row["shape"].centroid):
            continue
        shape = row["shape"]
        for number, part in enumerate(getattr(shape, "geoms", [shape])):
            part = part.simplify(0.35)
            if part.is_valid and part.geom_type == "Polygon" and part.area >= 14:
                kept.append((row if number == 0 else {**row, "id": f"{row['id']}/{number + 1}"}, shapely.geometry.polygon.orient(part)))
    tree = shapely.STRtree([shape for _, shape in kept])
    street_tree = shapely.STRtree([line for _, line in streets])
    result = []
    for row, shape in kept:
        near = tree.query(shape.centroid.buffer(90))
        local_area = statistics.median(kept[index][1].area for index in near)
        floors, height = row["num_floors"], row["height"]
        # Three metres is the height of a wall, not of a great hall: the Hurva Synagogue is mapped so.
        if height and height < 5 and shape.area > 400:
            height = None
        floors_from = "mapped" if floors else "estimate"
        height_from = "mapped" if height else "estimate"
        if not floors:
            floors = max(1, round((height - 1) / STOREY_M)) if height else estimate_floors(shape.area, local_area, row["subtype"], row["id"])
        if not height:
            height = floors * STOREY_M + 1
        levels = [ground_at(terrain, x, z) for x, z in shape.exterior.coords]
        # A house on level ground that ends at a wall stands on that ground, even where its outline reaches over the edge.
        plate = level_at(area, *shape.representative_point().coords[0])
        if plate is not None:
            levels = [plate]
        nearest = street_tree.query_nearest(shape, max_distance=80)
        record = {"id": row["id"], "ring": flat(shape.exterior.coords[:-1]), "base": round(min(levels) * 10),
                  "ground": round(statistics.mean(levels) * 10), "height": round(height * 10), "heightFrom": height_from,
                  "floors": floors, "floorsFrom": floors_from, "area": round(shape.area)}
        holes = [flat(hole.coords[:-1]) for hole in shape.interiors if shapely.Polygon(hole).area > 4]
        drawn_by_machine = all(source["dataset"] == "Microsoft ML Buildings" for source in row["sources"])
        optional = {"holes": holes, "machine": drawn_by_machine, "name": hebrew_name(row), "use": row["class"] or row["subtype"],
                    "hip": hip_rectangle(shape) if row["roof_shape"] == "hipped" else None, "slope": bool(max(levels) - min(levels) > 2.5),
                    "street": streets[nearest[0]][0] if len(nearest) else None}
        record.update({key: value for key, value in optional.items() if value})
        result.append(record)
    return result


def drive_direction(restrictions, start, end):
    """Returns (allowed, forward, backward) for a private car between two shares of the segment's length.

    A rule that covers only part of the piece counts for all of it: better a detour than a forbidden turn.
    """
    forward = backward = True
    for rule in restrictions or []:
        when = rule["when"] or {}
        if rule["access_type"] != "denied" or when.get("vehicle"):
            continue
        if rule["between"] and min(end, rule["between"][1]) - max(start, rule["between"][0]) <= 1e-6:
            continue
        if when.get("mode") and not {"motor_vehicle", "car"} & set(when["mode"]):
            continue
        heading = when.get("heading")
        forward = forward and heading == "backward"
        backward = backward and heading == "forward"
    return forward or backward, forward, backward


def speed_limit(row, middle):
    for rule in row["speed_limits"] or []:
        limit = rule["max_speed"]
        if limit and not rule["when"] and (not rule["between"] or rule["between"][0] <= middle <= rule["between"][1]):
            return round(limit["value"] * (1.609 if limit["unit"] == "mph" else 1))
    return DRIVE_CLASSES[row["class"]][2]


def road_width(row):
    both_ways, one_way, _ = DRIVE_CLASSES[row["class"]]
    _, forward, backward = drive_direction(row["access_restrictions"], 0, 1)
    return both_ways if forward and backward else one_way


def build_roads(rows, terrain_box, area):
    lines, nodes, edges, node_index = [], [], [], {}

    def node(connector_id, point):
        if connector_id not in node_index:
            node_index[connector_id] = len(nodes)
            nodes.append([round(point.x * 10), round(point.y * 10)])
        return node_index[connector_id]

    for row in rows:
        shape, kind = row["shape"], row["class"]
        clipped = shape.intersection(terrain_box)
        is_rail = row["subtype"] == "rail"
        width = 3 if is_rail else road_width(row) if kind in DRIVE_CLASSES else WALK_CLASSES.get(kind)
        flags = {flag for rule in row["road_flags"] or [] for flag in rule["values"]}
        if width and not flags & {"is_tunnel", "is_covered"} and (not is_rail or kind == "light_rail"):
            for part in getattr(clipped, "geoms", [clipped]):
                if part.geom_type == "LineString" and part.length > 1:
                    lines.append({"kind": "rail" if is_rail else "drive" if kind in DRIVE_CLASSES else "walk",
                                  "width": width, "class": kind, "line": flat(part.simplify(0.3).coords),
                                  **({"name": hebrew_name(row)} if hebrew_name(row) else {})})
        if is_rail or kind not in DRIVE_CLASSES:
            continue
        for start, end in zip(row["connectors"], row["connectors"][1:]):
            middle = (start["at"] + end["at"]) / 2
            allowed, forward, backward = drive_direction(row["access_restrictions"], start["at"], end["at"])
            if not allowed:
                continue
            piece = substring(shape, start["at"], end["at"], normalized=True)
            if piece.length < 0.1 or piece.geom_type != "LineString" or not holds(area, row, piece.interpolate(0.5, normalized=True)):
                continue
            a = node(start["connector_id"], shapely.Point(piece.coords[0]))
            b = node(end["connector_id"], shapely.Point(piece.coords[-1]))
            line = flat(piece.simplify(0.5).coords)
            if not forward:
                a, b, line = b, a, [value for i in range(len(line) - 2, -1, -2) for value in line[i:i + 2]]
            edges.append({"from": a, "to": b, "m": round(piece.length, 1), "kmh": speed_limit(row, middle),
                          "oneWay": not (forward and backward), "width": width, "class": kind, "line": line})
    return lines, nodes, edges


def build_ground(land_use, land, infrastructure, box):
    kinds = {"park": "green", "garden": "green", "playground": "play", "pitch": "play", "forest": "green", "wood": "green",
             "grass": "green", "grassland": "green", "meadow": "green", "cemetery": "stone", "grave_yard": "stone",
             "pedestrian": "plaza", "plaza": "plaza", "parking": "parking", "construction": "bare", "dog_park": "green", "flowerbed": "green"}
    areas, rests, trees = [], [], []
    for row in land_use + land + infrastructure:
        shape, kind = row["shape"], kinds.get(row["class"])
        if row["class"] == "tree" and shape.within(box):
            trees.append((shape.x, shape.y))
        if kind and shape.geom_type in ("Polygon", "MultiPolygon"):
            clipped = shape.intersection(box)
            for part in getattr(clipped, "geoms", [clipped]):
                if part.geom_type != "Polygon" or part.area < 1:
                    continue
                # A small rest of a large place goes on in the next area. It comes last, because trees go by the number of their place.
                into = areas if part.area > 20 else rests if part.area < shape.area - 1 else None
                if into is not None:
                    into.append({"kind": kind, "ring": flat(part.simplify(0.5).exterior.coords[:-1])})
    return areas + rests, trees


def scatter_trees(areas, mapped, building_shapes):
    """Trees inside parks are placed for looks; only `mapped` ones are at a real position."""
    tree = shapely.STRtree(building_shapes)
    placed = list(mapped)
    for number, area in enumerate(areas):
        if area["kind"] != "green":
            continue
        ring = np.array(area["ring"]).reshape(-1, 2) / 10
        polygon = shapely.Polygon(ring).buffer(-2)
        if polygon.is_empty:
            continue
        min_x, min_z, max_x, max_z = polygon.bounds
        for i in range(min(160, int(polygon.area / 110))):
            x = min_x + chance(f"{number}/{i}/x") * (max_x - min_x)
            z = min_z + chance(f"{number}/{i}/z") * (max_z - min_z)
            point = shapely.Point(x, z)
            if polygon.contains(point) and not len(tree.query(point.buffer(2.5), predicate="intersects")):
                placed.append((x, z))
    return flat(placed)


def write_rows(folder, name, rows):
    with open(os.path.join(folder, name), "w", encoding="utf-8") as file:
        file.write("[\n" + ",\n".join(json.dumps(row, ensure_ascii=False, separators=(",", ":")) for row in rows) + "\n]\n")
    print(name, len(rows), "rows", os.path.getsize(os.path.join(folder, name)) // 1024, "KB")


def main(source, area, root):
    target = os.path.join(root, AREAS[area]["folder"])
    os.makedirs(target, exist_ok=True)
    bounds = AREAS[area]["ground"]
    box = shapely.box(*bounds)
    terrain = {**build_terrain(bounds), "area": area}
    press_down(terrain, area)
    segments = read(source, "segment", area)
    streets = [(hebrew_name(row), row["shape"]) for row in segments if hebrew_name(row)
               and (row["class"] in DRIVE_CLASSES or row["class"] == "pedestrian")]
    buildings = build_buildings(read(source, "building", area), streets, terrain, area)
    lines, nodes, edges = build_roads(segments, box, area)
    areas, mapped_trees = build_ground(*(read(source, name, area) for name in ("land_use", "land", "infrastructure")), box)
    shapes = [shapely.Polygon(np.array(b["ring"]).reshape(-1, 2) / 10) for b in buildings]
    trees = scatter_trees(areas, mapped_trees, shapes)
    write_rows(target, "buildings.json", buildings)
    write_rows(target, "lines.json", lines)
    write_rows(target, "edges.json", edges)
    write_rows(target, "areas.json", areas)
    write_rows(target, "base.json", [{
        "crs": "EPSG:2039", "originEast": round(origin_east, 2), "originNorth": round(origin_north, 2),
        "minX": terrain["minX"], "minZ": terrain["minZ"], "step": terrain["step"], "cols": terrain["cols"], "rows": terrain["rows"],
        "heights": [round(value * 10) for value in terrain["heights"].ravel()],
        **as_data(area),
        "nodes": [value for point in nodes for value in point], "trees": trees, "mappedTrees": len(mapped_trees)}])


if __name__ == "__main__":
    main(*sys.argv[1:])
