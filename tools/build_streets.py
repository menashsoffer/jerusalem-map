"""Build public/data/street.json: road surfaces, kerbs, crossings and street furniture.

Usage: python tools/build_streets.py <dir with Overture parquet files> <area> public/data   (run after build_scene.py of every area)

Real positions (OpenStreetMap): crossings, junctions with traffic lights, bus stops, benches, bins, water taps, walls, tracks.
By the official guide, not surveyed: lines, arrows, stop lines, kerb paint, signs (see road_paint.py).
Placed for looks, because the open data hardly has them: lamps (8 are mapped), parked cars and street trees.
"""
import base64
import json
import math
import os
import sys

import mapbox_earcut
import numpy as np
import shapely
from shapely.ops import linemerge

from areas import AREAS
from build_scene import chance, flat, hebrew_name, read
from plates import below_the_mount, split_at_plates
from road_paint import MAIN, RoadPaint

CELL_M = 5 / 100  # Surface corners are stored as whole steps of 5 cm in 16 bits, which reaches 1638 m from `corner`.
BLOCK_M = 420
CUT_M = 200
SIDEWALK_M = {"trunk": 3.5, "primary": 3.5, "secondary": 3.2, "tertiary": 2.8, "residential": 2.2, "living_street": 1.6, "unclassified": 2}
PLAIN, NO_STOPPING, PAID_PARKING, BUS_STOP, ISLAND = range(5)
PARKED = {("residential", False): 2, ("residential", True): 1, ("unclassified", False): 1, ("tertiary", False): 1}
TRACK_CLEAR_M = 2.4
NEIGHBOUR_M = 60  # How far over the border pavements and gaps between houses still matter.
SPOT_M = 6  # 819: a parallel parking bay is 6.0 m long, p. 426.
NO_PARKING_M = 12  # Before a crossing, p. 401.
BUS_STOP_M = 12  # Room for one bus, p. 262.


def load(folder, name):
    with open(os.path.join(folder, f"{name}.json"), encoding="utf-8") as file:
        return json.load(file)


def points_of(values):
    return np.array(values, dtype=float).reshape(-1, 2) / 10


def polygons(shape):
    return [part for part in getattr(shape, "geoms", [shape]) if part.geom_type == "Polygon" and part.area > 0.05]


def drop_slivers(shape, smallest):
    return shapely.unary_union([part for part in polygons(shape) if part.area > smallest])


def surfaces(lines, areas, buildings, box):
    """Clean, non-overlapping surfaces with rounded kerb corners at the junctions."""
    def spread(kind, extra):
        return shapely.unary_union([shapely.LineString(points_of(line["line"])).buffer(line["width"] / 2 + extra(line), quad_segs=6)
                                    for line in lines if kind(line)])

    drive = spread(lambda line: line["kind"] == "drive", lambda line: 0)
    # Rounding the kerbs would also pave over the small islands between turning lanes: keep those.
    holes = [shapely.Polygon(ring) for polygon in polygons(drive) for ring in polygon.interiors]
    islands = shapely.unary_union([hole.buffer(-1.4).buffer(1.1, quad_segs=5) for hole in holes if 14 < hole.area < 900])
    asphalt = drive.buffer(3.5, quad_segs=5).buffer(-3.5, quad_segs=5).difference(shapely.unary_union([buildings, islands]))
    asphalt = drop_slivers(asphalt, 8).simplify(0.06)
    paved = spread(lambda line: line["class"] in SIDEWALK_M, lambda line: SIDEWALK_M[line["class"]])
    sidewalk = drop_slivers(paved.buffer(1.5).buffer(-1.5).difference(asphalt).difference(buildings), 3)
    streets = spread(lambda line: line["class"] == "pedestrian", lambda line: 0)
    plazas = [shapely.Polygon(points_of(area["ring"])).buffer(0) for area in areas if area["kind"] == "plaza"]
    stone = drop_slivers(shapely.unary_union([streets, *plazas]).buffer(2).buffer(-2).difference(asphalt).difference(buildings), 3)
    paths = spread(lambda line: line["kind"] == "walk" and line["class"] != "pedestrian", lambda line: 0)
    # In a dense centre the strip between a street and the houses beside it is paved too.
    built = shapely.unary_union([asphalt, sidewalk, stone, paths.simplify(0.3), buildings]).simplify(0.2)
    greens = shapely.unary_union([shapely.Polygon(points_of(area["ring"])).buffer(0) for area in areas if area["kind"] != "plaza"])
    gaps = built.buffer(8.5, quad_segs=2).buffer(-8.5, quad_segs=2).difference(greens)
    named = spread(lambda line: line["class"] == "footway" and line.get("name"), lambda line: 0)
    near_street = shapely.unary_union([asphalt, stone, named]).simplify(0.5).buffer(14, quad_segs=2)
    sidewalk = shapely.unary_union([sidewalk, gaps.intersection(near_street)])
    sidewalk = drop_slivers(sidewalk.difference(shapely.unary_union([asphalt, stone, buildings])), 2).simplify(0.1)
    path = drop_slivers(paths.difference(shapely.unary_union([asphalt, sidewalk, stone, buildings])), 2).simplify(0.1)
    return {name: shape.intersection(box) for name, shape in (("asphalt", asphalt), ("sidewalk", sidewalk), ("stone", stone), ("path", path))}


def ground_triangles(base):
    """The triangles of the terrain mesh, so that a surface cut along them lies exactly on the ground."""
    step, result = base["step"], []
    for row in range(base["rows"] - 1):
        for column in range(base["cols"] - 1):
            x, z = base["minX"] + column * step, base["minZ"] + row * step
            result.append([(x, z), (x + step, z), (x, z + step)])
            result.append([(x + step, z), (x + step, z + step), (x, z + step)])
    return np.array([shapely.Polygon(triangle) for triangle in result])


def cut(shape, triangles):
    """The shape cut along the triangles, square by square, because each cut reads the whole outline that it is given."""
    bounds = shapely.bounds(triangles)
    squares = np.floor(bounds[:, :2] / CUT_M).astype(int)
    shapely.prepare(shape)
    for square in np.unique(squares, axis=0):
        own = triangles[(squares == square).all(axis=1)]
        near = shape.intersection(shapely.box(*shapely.total_bounds(own)).buffer(1))
        if not near.is_empty:
            shapely.prepare(near)
            yield from shapely.intersection(own[shapely.intersects(near, own)], near)


def to_blocks(shape, triangles, corner):
    """Cuts a surface along the terrain and packs it as small meshes, one for each block of the city."""
    blocks = {}
    for piece in cut(shape, triangles):
        for polygon in polygons(piece):
            rings = [np.array(ring.coords[:-1]) for ring in (polygon.exterior, *polygon.interiors)]
            corners = np.concatenate(rings)
            faces = mapbox_earcut.triangulate_float64(corners, np.cumsum([len(ring) for ring in rings]).astype(np.uint32)).reshape(-1, 3)
            key = tuple(np.floor(corners[0] / BLOCK_M).astype(int))
            index, seen = blocks.setdefault(key, ([], {}))
            ids = [seen.setdefault(tuple(spot), len(seen)) for spot in np.round((corners - corner) / CELL_M).astype(int).tolist()]
            for a, b, c in faces:
                trio = [ids[a], ids[b], ids[c]]
                if len(set(trio)) < 3:
                    continue
                p, q, r = corners[a], corners[b], corners[c]
                if (q[0] - p[0]) * (r[1] - p[1]) - (r[0] - p[0]) * (q[1] - p[1]) > 0:  # Must face up.
                    trio = [trio[0], trio[2], trio[1]]
                index.extend(trio)
    packed = []
    for index, seen in blocks.values():
        assert len(seen) < 65536
        packed.append({"xz": base64.b64encode(np.array(list(seen), dtype="<i2").tobytes()).decode(),
                       "index": base64.b64encode(np.array(index, dtype="<u2").tobytes()).decode()})
    return packed


class Roads:
    def __init__(self, edges):
        self.edges = edges
        self.shapes = [shapely.LineString(points_of(edge["line"])) if len(edge["line"]) > 2 else None for edge in edges]
        self.tree = shapely.STRtree(self.shapes)

    def nearest(self, point, reach, main_only=False):
        """Nearest road: (edge, distance along it, direction of travel as a unit vector)."""
        best = None
        for index in self.tree.query(point.buffer(reach)):
            edge, shape = self.edges[index], self.shapes[index]
            distance = shape.distance(point)
            if distance <= reach and not (main_only and edge["class"] == "service") and (best is None or distance < best[0]):
                best = (distance, edge, shape)
        if best is None:
            return None
        _, edge, shape = best
        at = shape.project(point)
        a, b = shape.interpolate(max(0, at - 1.5)), shape.interpolate(min(shape.length, at + 1.5))
        length = math.hypot(b.x - a.x, b.y - a.y) or 1
        return edge, shape.interpolate(at), ((b.x - a.x) / length, (b.y - a.y) / length)


def along(line, first, step):
    """Points every `step` metres with the unit direction of the line there."""
    at = first
    while at < line.length - first:
        a, b = line.interpolate(at), line.interpolate(min(at + 0.5, line.length))
        length = math.hypot(b.x - a.x, b.y - a.y) or 1
        yield a, (b.x - a.x) / length, (b.y - a.y) / length
        at += step


def place_for_looks(lines, roads, nodes, no_parking, shapes, buildings, areas):
    """Lamps, parked cars and street trees: plausible places on the real streets, not real objects."""
    lamps, parked, trees, bays = [], [], [], []
    walkable = shapely.unary_union([shapes["sidewalk"], shapes["stone"]])
    clear = shapely.union_all([shapely.Point(x, z).buffer(NO_PARKING_M) for x, z in nodes] + no_parking)
    for shape in (walkable, clear, buildings, shapes["asphalt"]):
        shapely.prepare(shape)
    for number, line in enumerate(lines):
        shape, half = shapely.LineString(points_of(line["line"])), line["width"] / 2
        if line["class"] == "pedestrian":
            for a, dx, dz in along(shape, 6, 24):
                if walkable.contains(a):
                    lamps.append([round(a.x - dz * 2.2, 1), round(a.y + dx * 2.2, 1), round(math.atan2(-dx, dz), 2), 1])
        if line["class"] not in SIDEWALK_M:
            continue
        for i, (a, dx, dz) in enumerate(along(shape, 6, 24)):
            first = 1 if (i + number) % 2 else -1
            for side in (first, -first):
                x, z = a.x - dz * side * (half + 0.6), a.y + dx * side * (half + 0.6)
                near = any(math.dist((x, z), lamp[:2]) < 16 for lamp in lamps[-900:])
                if walkable.contains(shapely.Point(x, z)) and not near:
                    lamps.append([round(x, 1), round(z, 1), round(math.atan2(-dx * side, dz * side), 2), 0])
                    break
        for i, (a, dx, dz) in enumerate(along(shape, 9, 9)):
            for side in (-1, 1):
                x, z = a.x - dz * side * (half + 1), a.y + dx * side * (half + 1)
                spot = shapely.Point(x, z)
                if chance(f"tree {number}/{i}/{side}") < 0.4 and walkable.contains(spot) and buildings.distance(spot) > 1.9:
                    trees.extend([round(x * 10), round(z * 10)])
    for number, (edge, shape) in enumerate(zip(roads.edges, roads.shapes)):
        for side in (1, -1)[:PARKED.get((edge["class"], edge["oneWay"]), 0)]:
            for i, (a, dx, dz) in enumerate(along(shape, 8, SPOT_M) if shape else []):
                reach = side * (edge["width"] / 2 - 1.05)
                spot = shapely.Point(a.x - dz * reach, a.y + dx * reach)
                if chance(f"car {number}/{i}/{side}") < 0.72 and not clear.contains(spot) and shapes["asphalt"].contains(spot.buffer(0.7)):
                    parked.append([round(spot.x, 2), round(spot.y, 2), round(math.atan2(dz * side, dx * side), 2)])
    for number, area in enumerate(areas):
        if area["kind"] == "parking":
            spots, lines_between = fill_car_park(number, shapely.Polygon(points_of(area["ring"])), shapes["asphalt"], buildings)
            parked.extend(spots)
            bays.extend(lines_between)
    return lamps, parked, trees, bays


def fill_car_park(number, polygon, asphalt, buildings):
    corners = list(polygon.minimum_rotated_rectangle.exterior.coords[:-1])
    if polygon.intersection(buildings).area > polygon.area * 0.15:
        return [], []
    if math.dist(corners[0], corners[1]) < math.dist(corners[1], corners[2]):
        corners = corners[1:] + corners[:1]
    (ax, az), (bx, bz), (cx, cz) = corners[:3]
    long, short = math.dist((ax, az), (bx, bz)), math.dist((bx, bz), (cx, cz))
    ux, uz, vx, vz = (bx - ax) / long, (bz - az) / long, (cx - bx) / short, (cz - bz) / short
    inside, spots, bays, row, across = polygon.buffer(-2.2), [], [], 0, 2.8
    while across < short - 2:
        for i in range(int(long / 2.6)):
            x, z = ax + ux * (i + 0.5) * 2.6 + vx * across, az + uz * (i + 0.5) * 2.6 + vz * across
            spot = shapely.Point(x, z)
            if not inside.contains(spot) or asphalt.distance(spot) <= 2.6 or buildings.distance(spot) <= 2.6:
                continue
            for shift in (-1.3, 1.3):
                bays.append((round(x + ux * shift, 2), round(z + uz * shift, 2), round(math.atan2(vz, vx), 2)))
            if chance(f"park {number}/{row}/{i}") < 0.66:
                spots.append([round(x, 2), round(z, 2), round(math.atan2(vz, vx) + (math.pi if row % 2 else 0), 2)])
        across += 11 if row % 2 == 0 else 5.1
        row += 1
    return spots, [list(bay) for bay in dict.fromkeys(bays)]


def kerbs(shapes, painter):
    """Edges between asphalt and pavement. Most kerbs in Israel are bare stone; paint marks a use (816-818, 511)."""
    walkable = shapely.unary_union([shapes["sidewalk"], shapes["stone"]]).buffer(0.15)
    result = []
    for polygon in polygons(shapes["asphalt"]):
        for ring in (polygon.exterior, *polygon.interiors):
            is_island = ring is not polygon.exterior and shapely.Polygon(ring).area < 160
            edge = ring.intersection(walkable)
            merged = linemerge(edge) if edge.geom_type == "MultiLineString" else edge
            for part in getattr(merged, "geoms", [merged]):
                if part.geom_type != "LineString" or part.length < 0.5:
                    continue
                coords = part.segmentize(3).coords
                kinds = [painter.paint_of(a, b, is_island) for a, b in zip(coords, coords[1:])]
                start = 0
                for i in range(1, len(kinds) + 1):
                    if i == len(kinds) or kinds[i] != kinds[start]:
                        line = shapely.LineString(coords[start:i + 1]).simplify(0.02)
                        result.append({"paint": kinds[start], "line": [round(value * 20) for point in line.coords for value in point]})
                        start = i
    return result


class KerbPainter:
    def __init__(self, roads, crossings, stops, parked):
        self.roads = roads
        self.crossings = shapely.STRtree([item["box"] for item in crossings if item["chain"].kind in MAIN])
        self.stops = shapely.STRtree([shapely.Point(stop["at"][:2]) for stop in stops])
        self.parked = shapely.STRtree([shapely.Point(spot[:2]) for spot in parked])

    def paint_of(self, a, b, is_island):
        middle = shapely.Point((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)
        if len(self.stops.query(middle, predicate="dwithin", distance=BUS_STOP_M / 2)):
            return BUS_STOP
        found = self.roads.nearest(middle, 9, main_only=True)
        if found is None:
            return PLAIN
        edge = found[0]
        if is_island and edge["class"] in MAIN:
            return ISLAND
        if len(self.crossings.query(middle, predicate="dwithin", distance=NO_PARKING_M)):
            return NO_STOPPING
        # Blue and white only beside marked parking. Which streets are paid is not in the open data: invented.
        if chance(f"kerb {edge['from']}/{edge['to']}") < 0.5 and len(self.parked.query(middle, predicate="dwithin", distance=3.6)):
            return PAID_PARKING
        return PLAIN


def furniture(rows, roads, sidewalk):
    """Things on the pavement at their mapped places, turned towards the nearest road."""
    kinds = {"bench": "benches", "waste_basket": "bins", "recycling": "recycling", "drinking_water": "taps", "bollard": "bollards"}
    result = {name: [] for name in (*kinds.values(), "stops")}
    for row in rows:
        kind = "stops" if row["class"] == "bus_stop" else kinds.get(row["class"])
        if not kind or row["shape"].geom_type != "Point":
            continue
        point, turn = row["shape"], 0.0
        found = roads.nearest(point, 25)
        if found:
            _, at, (dx, dz) = found
            if kind == "stops":  # Drawn on the road's axis by some mappers: move it onto the pavement.
                spot = shapely.shortest_line(point, sidewalk).coords[-1]
                away = math.hypot(spot[0] - at.x, spot[1] - at.y) or 1
                point = shapely.Point(spot[0] + (spot[0] - at.x) / away, spot[1] + (spot[1] - at.y) / away)
            side = 1 if (point.x - at.x) * -dz + (point.y - at.y) * dx > 0 else -1
            turn = math.atan2(-dx * side, dz * side)
        entry = [round(point.x, 1), round(point.y, 1), round(turn, 2)]
        result[kind].append({"at": entry, "name": hebrew_name(row)} if kind == "stops" else entry)
    return result


def light_rail(rows, rails):
    """The stops of each track, as metres along it, and the platforms beside the tracks. Both are mapped; the width of a platform is not."""
    long_rails = [i for i, line in enumerate(rails) if line.length > 500]
    stops, platforms = [[] for _ in rails], []
    for row in rows:
        kind, shape = dict(row["source_tags"] or []).get("railway"), row["shape"]
        near = min(long_rails, key=lambda i: rails[i].distance(shape), default=None)
        if near is None or rails[near].distance(shape) > (1.5 if kind == "tram_stop" else 6):
            continue
        track = rails[near]
        if kind == "tram_stop":
            stops[near].append(round(track.project(shape)))
        elif kind == "platform" and shape.geom_type == "LineString":
            edges = {"inner": [], "outer": []}
            for at in np.linspace(0, shape.length, max(2, round(shape.length / 5))):
                point = shape.interpolate(at)
                foot = track.interpolate(track.project(point))
                away = foot.distance(point) or 1
                # A platform between the tracks serves both and fills the room between them.
                other = min((rails[i].distance(point) for i in long_rails if i != near), default=math.inf)
                spread = min((rails[i].distance(foot) for i in long_rails if i != near), default=math.inf)
                for name, reach in (("inner", 1.45), ("outer", spread - 1.45 if away + other < spread + 0.5 else min(max(away + 1, 3.6), 4.4))):
                    edges[name] += [round((foot.x + (point.x - foot.x) / away * reach) * 10), round((foot.y + (point.y - foot.y) / away * reach) * 10)]
            platforms.append({**edges, "name": hebrew_name(row)})
    # The tram halts at the middle of its platform. Some mappers put the stop at one end.
    middles = [shapely.LineString(np.reshape(item["inner"], (-1, 2)) / 10).interpolate(0.5, normalized=True) for item in platforms]
    for i in long_rails:
        for k, at in enumerate(stops[i]):
            near = min(middles, key=lambda spot: rails[i].distance(spot) + abs(rails[i].project(spot) - at) / 10, default=None)
            if near is not None and abs(rails[i].project(near) - at) < 30:
                stops[i][k] = round(rails[i].project(near))
    return {"railStops": [sorted(own) for own in stops], "platforms": platforms}


def keep_trees_off_roads(target, asphalt):
    """Moves trees that stand on the asphalt, which is wider than some mappers drew it, to the nearest kerb."""
    base = load(target, "base")
    shapely.prepare(asphalt)
    trees, edge = base[0]["trees"], asphalt.boundary
    for i in range(0, len(trees), 2):
        spot = shapely.Point(trees[i] / 10, trees[i + 1] / 10)
        if asphalt.contains(spot):
            kerb = shapely.shortest_line(spot, edge).coords[-1]
            away = math.hypot(kerb[0] - spot.x, kerb[1] - spot.y) or 1
            trees[i], trees[i + 1] = (round((kerb[axis] + (kerb[axis] - (spot.x, spot.y)[axis]) / away * 0.9) * 10) for axis in (0, 1))
    with open(os.path.join(target, "base.json"), "w", encoding="utf-8") as file:
        json.dump(base, file, ensure_ascii=False, separators=(",", ":"))


def edges_of(values):
    points = points_of(values)
    return (*points.min(axis=0), *points.max(axis=0))


def with_neighbours(root, area, name):
    """The rows of this area and those of the areas that touch it, so that pavements and gaps between houses close over the border."""
    ground = shapely.box(*AREAS[area]["ground"])
    others = [other for other in AREAS if other != area and shapely.box(*AREAS[other]["ground"]).distance(ground) < 1]
    wide = shapely.box(*ground.buffer(NEIGHBOUR_M).bounds)
    rows = [row for other in others for row in load(os.path.join(root, AREAS[other]["folder"]), name)]
    return load(os.path.join(root, AREAS[area]["folder"]), name) + [row for row in rows if wide.intersects(shapely.box(*edges_of(row.get("ring") or row["line"])))]


def main(source, area, root):
    target = os.path.join(root, AREAS[area]["folder"])
    base, lines, edges, areas = load(target, "base")[0], load(target, "lines"), load(target, "edges"), load(target, "areas")
    buildings = shapely.unary_union([shapely.Polygon(points_of(row["ring"]), [points_of(hole) for hole in row.get("holes", [])]).buffer(0)
                                     for row in with_neighbours(root, area, "buildings")])
    rows = read(source, "infrastructure", area)
    box = shapely.box(base["minX"], base["minZ"], base["minX"] + (base["cols"] - 1) * base["step"], base["minZ"] + (base["rows"] - 1) * base["step"])
    # Things keep clear of the edge. Surfaces reach it, because a neighbour may go on there.
    inside = box.buffer(-2)
    bounds = box.bounds
    corner = [0, 0] if max(map(abs, bounds)) < 1600 else [(bounds[0] + bounds[2]) / 2, (bounds[1] + bounds[3]) / 2]
    # The wall of the Old City goes on over the border. Each of its lines belongs whole to the area that holds its middle.
    city_walls = [row for row in rows if row["class"] == "city_wall" and row["shape"].geom_type == "LineString" and box.contains(row["shape"].interpolate(0.5, normalized=True))]
    rows = [row for row in rows if row["class"] != "city_wall" and row["shape"].within(inside)]
    shapes = surfaces(with_neighbours(root, area, "lines"), with_neighbours(root, area, "areas"), buildings, box)
    shapes = {name: split_at_plates(shape, area) for name, shape in shapes.items()}
    triangles = ground_triangles(base)
    roads = Roads(edges)
    nodes = points_of(base["nodes"])
    degree = np.zeros(len(nodes), dtype=int)
    for edge in edges:
        degree[edge["from"]] += 1
        degree[edge["to"]] += 1
    junctions = np.flatnonzero(degree >= 3)
    signalled = set()
    for row in rows:
        if row["class"] == "traffic_signals":
            distances = np.hypot(*(nodes[junctions] - [row["shape"].x, row["shape"].y]).T)
            if distances.min() < 16:
                signalled.add(int(junctions[distances.argmin()]))
    paint = RoadPaint(edges, roads.shapes, shapes["asphalt"], buildings, nodes, signalled)
    print("crossings", paint.add_crossings([row for row in rows if row["class"] == "crossing"]))
    paint.paint()
    walkable = shapely.unary_union([shapes["sidewalk"], shapes["stone"]])
    things = furniture(rows, roads, walkable)
    # The middle of a parked car keeps half a car more than the 12 m, measured from the edge of the crossing.
    no_parking = [item["box"].buffer(NO_PARKING_M + SPOT_M / 2 - 0.6) for item in paint.crossings]
    no_parking += [shapely.Point(stop["x"], stop["z"]).buffer(stop["wide"] / 2 + 3) for stop in paint.stops]
    no_parking += [shapely.Point(stop["at"][:2]).buffer(BUS_STOP_M / 2 + 3) for stop in things["stops"]]
    lamps, parked, trees, bays = place_for_looks(lines, roads, nodes[junctions], no_parking, shapes, buildings, areas)
    walls = [{"kind": row["class"], "line": flat(part.simplify(0.2).coords)} for row in city_walls + rows if row["class"] in ("wall", "city_wall", "fence")
             for line in [row["shape"] if row["shape"].geom_type == "LineString" else shapely.LineString(row["shape"].exterior.coords)]
             for part in ([line] if row["class"] == "city_wall" else below_the_mount(line, area))]
    rails = linemerge([shapely.LineString(points_of(line["line"])) for line in lines if line["kind"] == "rail"])
    # No lamp or tree stands on the tracks or between them.
    tracks = rails.buffer(TRACK_CLEAR_M)
    shapely.prepare(tracks)
    lamps = [lamp for lamp in lamps if not tracks.contains(shapely.Point(lamp[:2]))]
    trees = [value for i in range(0, len(trees), 2) if not tracks.contains(shapely.Point(trees[i] / 10, trees[i + 1] / 10)) for value in trees[i:i + 2]]
    street = {
        "step": CELL_M, "corner": corner, "surfaces": {name: to_blocks(shape, triangles, corner) for name, shape in shapes.items()}, "kerbs": kerbs(shapes, KerbPainter(roads, paint.crossings, things["stops"], parked)),
        "crossings": [[round(item[key], 2) for key in ("x", "z", "turn", "wide", "deep")] + [int(item["lights"]), item.get("stop", -1), item["ends"]] for item in paint.crossings],
        "signals": sorted(paint.signalled), "strokes": paint.strokes, "arrows": paint.arrows, "stopLines": paint.stops, "yields": paint.yields(), "signs": paint.signs, "bays": bays,
        "walls": walls, "lamps": lamps, "parked": parked, "streetTrees": trees,
        "rails": [flat(line.coords) for line in getattr(rails, "geoms", [rails])],
        **light_rail(rows, list(getattr(rails, "geoms", [rails]))),
        **things,
    }
    keep_trees_off_roads(target, shapes["asphalt"])
    path = os.path.join(target, "street.json")
    with open(path, "w", encoding="utf-8") as file:
        json.dump(street, file, ensure_ascii=False, separators=(",", ":"))
    for name, value in street.items():
        if isinstance(value, list):
            print(name, len(value))
        elif isinstance(value, dict):
            print({key: (len(blocks), round(shapes[key].area)) for key, blocks in value.items()}, {k: sum(len(b["index"]) for b in v) // 1024 for k, v in value.items()})
    print("street.json", os.path.getsize(path) // 1024, "KB", "rails", [round(line.length) for line in getattr(rails, "geoms", [rails])])


if __name__ == "__main__":
    main(*sys.argv[1:])
