"""Works out the paint, stop lines and signs of the roads by the official guide.

"תקנות והנחיות להצבת תמרורים", Ministry of Transport, December 2024. Page numbers in the comments are its pages;
docs/road-rules.md lists every rule. The roads, crossings and traffic lights are real (OpenStreetMap), the paint is
what the guide asks for on such a road. It is not a survey of what is painted there today.
"""
import math

import numpy as np
import shapely

QUIET = ("service", "living_street")
MAIN = ("trunk", "primary", "secondary", "tertiary")
CLUSTER_M = 32          # One real junction is often several nodes of the map.
NEAR_END_M = 26         # A crossing this close to a junction belongs to it.
STOP_BEFORE_CROSSING_M = 0.5 + 0.15   # p. 398: half a metre before the crossing; the line itself is 0.3 m wide.
SOLID, LANE, LANE_NEAR_JUNCTION, WARNING = [0, 0], [1, 2], [1, 1], [2, 1]  # Metres of paint and gap, pp. 374, 383, 391.
MIN_LANE_M = 3.0
CROSSING_SIGN, YIELD_SIGN, NO_ENTRY_SIGN = 306, 301, 402


def unit(a, b):
    length = math.hypot(b[0] - a[0], b[1] - a[1]) or 1
    return (b[0] - a[0]) / length, (b[1] - a[1]) / length


class Chain:
    """A stretch of one road between junctions. The map cuts it into edges; paint must run on through the cuts."""

    def __init__(self, number, parts, edges, shapes):
        self.number, self.parts = number, parts
        first = edges[parts[0][0]]
        self.width, self.one_way, self.kind = first["width"], first["oneWay"], first["class"]
        points, self.offsets, length = [], [], 0
        for index, is_reversed in parts:
            coords = list(shapes[index].coords)
            coords = coords[::-1] if is_reversed else coords
            self.offsets.append(length)
            length += shapes[index].length
            points.extend(coords if not points else coords[1:])
        self.shape, self.length = shapely.LineString(points), length
        ends = [(edges[i]["to"], edges[i]["from"]) if is_reversed else (edges[i]["from"], edges[i]["to"]) for i, is_reversed in parts]
        self.start, self.end = ends[0][0], ends[-1][1]

    def pose(self, at):
        at = min(max(at, 0), self.length)
        point = self.shape.interpolate(at)
        a, b = self.shape.interpolate(max(0, at - 1)), self.shape.interpolate(min(self.length, at + 1))
        return (point.x, point.y), unit((a.x, a.y), (b.x, b.y))

    def on_edge(self, at, is_reversed):
        """The edge under a place on the chain and the distance along it in the direction of travel."""
        slot = max(i for i, offset in enumerate(self.offsets) if offset <= at + 1e-6)
        index, is_flipped = self.parts[slot]
        length = (self.offsets[slot + 1] if slot + 1 < len(self.offsets) else self.length) - self.offsets[slot]
        along = at - self.offsets[slot]
        return index, bool(is_flipped) != bool(is_reversed), along if not is_reversed else length - along


def chains_of(edges, shapes):
    ends = {}
    for index, edge in enumerate(edges):
        if edge["class"] not in QUIET and shapes[index] is not None:
            ends.setdefault(edge["from"], []).append(index)
            ends.setdefault(edge["to"], []).append(index)

    def follow(index, node):
        others = [other for other in ends[node] if other != index]
        if len(ends[node]) != 2 or not others:
            return None
        a, b = edges[index], edges[others[0]]
        if any(a[key] != b[key] for key in ("class", "width", "oneWay")) or (a["oneWay"] and (a["to"] == node) == (b["to"] == node)):
            return None
        return others[0]

    used, chains = set(), []
    for index, edge in enumerate(edges):
        if index in used or edge["class"] in QUIET or shapes[index] is None:
            continue
        parts = [(index, False)]
        used.add(index)
        for is_front in (False, True):
            here, node = index, edge["from"] if is_front else edge["to"]
            while (found := follow(here, node)) is not None and found not in used:
                used.add(found)
                if is_front:
                    parts.insert(0, (found, edges[found]["to"] != node))
                else:
                    parts.append((found, edges[found]["from"] != node))
                node = edges[found]["from"] if edges[found]["to"] == node else edges[found]["to"]
                here = found
        chains.append(Chain(len(chains), parts, edges, shapes))
    return chains, {node: len(found) for node, found in ends.items()}


class RoadPaint:
    def __init__(self, edges, shapes, asphalt, buildings, nodes, signalled):
        self.edges, self.shapes, self.nodes, self.asphalt, self.buildings = edges, shapes, nodes, asphalt, buildings
        self.chains, self.degree = chains_of(edges, shapes)
        self.tree = shapely.STRtree([chain.shape for chain in self.chains])
        rings = [np.array(ring.coords) for polygon in getattr(asphalt, "geoms", [asphalt]) for ring in (polygon.exterior, *polygon.interiors)]
        self.kerb = shapely.linestrings(np.concatenate([np.stack([ring[:-1], ring[1:]], axis=1) for ring in rings]))
        self.kerb_tree = shapely.STRtree(self.kerb)
        self.inner = asphalt.buffer(-0.45)
        shapely.prepare(self.inner)
        shapely.prepare(self.asphalt)
        shapely.prepare(self.buildings)
        self.signalled = set(signalled)
        self.strokes, self.arrows, self.crossings, self.stops, self.signs = [], [], [], [], []

    # Reading the road ------------------------------------------------------------------------------

    def reach(self, point, direction, side):
        """Metres from a point of the axis to the kerb: side 1 is right of the direction, -1 is left."""
        (x, z), (dx, dz) = point, direction
        ray = shapely.LineString([(x, z), (x - dz * side * 30, z + dx * side * 30)])
        hits = [ray.intersection(self.kerb[i]).distance(shapely.Point(x, z)) for i in self.kerb_tree.query(ray, predicate="intersects")]
        return min(hits, default=30)

    def neighbour(self, chain, point, direction, side):
        """Another road drawn right beside this one, with no kerb between them: 1 same way, -1 opposite, 0 none."""
        (x, z), (dx, dz) = point, direction
        spot = shapely.Point(x - dz * side * (chain.width / 2 + 1.4), z + dx * side * (chain.width / 2 + 1.4))
        for i in self.tree.query(spot.buffer(7)):
            other = self.chains[i]
            if other is chain or other.shape.distance(spot) > other.width / 2 + 0.6:
                continue
            _, (ox, oz) = other.pose(other.shape.project(spot))
            if abs(ox * dx + oz * dz) > 0.94:
                return 1 if ox * dx + oz * dz > 0 or not other.one_way else -1
        return 0

    def section(self, chain, at, slack=1.7, is_whole=False):
        """Metres to the left and right edge of the carriageway, or None inside the open space of a junction.

        Two halves of one road may be drawn side by side with no kerb between them. The edge is then the line between
        them, or with `is_whole` the far kerb of the other half.
        """
        point, direction = chain.pose(at)
        sides = []
        for side in (-1, 1):
            reach, half = self.reach(point, direction, side), chain.width / 2
            if reach > half + slack:
                if not self.neighbour(chain, point, direction, side):
                    return None
                if not is_whole:
                    reach = half
                elif reach > chain.width * 1.5 + 4:
                    return None
            sides.append(reach)
        return sides if sum(sides) > chain.width * 0.55 else None

    def mouth(self, chain, is_end):
        """How far from the junction the road has its normal width: the line of the kerbs of the crossing street."""
        for step in range(3, 56):
            if step / 2 > chain.length * 0.8:
                return None
            if self.section(chain, chain.length - step / 2 if is_end else step / 2):
                return step / 2
        return None

    def cluster(self, node):
        here = self.nodes[node]
        return {other for other in self.degree if math.dist(here, self.nodes[other]) < CLUSTER_M}

    def is_inside_junction(self, chain):
        return chain.length < CLUSTER_M and self.degree[chain.start] >= 3 and self.degree[chain.end] >= 3 and chain.start in self.signalled and chain.end in self.signalled

    # Crossings -------------------------------------------------------------------------------------

    def add_crossings(self, rows):
        """Puts each marked crossing of the map between two kerbs. Returns counts for the report."""
        counts, taken = {"unmarked": 0, "moved": 0, "no place": 0, "double": 0, "far": 0}, []
        for row in rows:
            tags = dict(row["source_tags"] or [])
            if tags.get("crossing") in ("unmarked", "no") or tags.get("crossing:markings") == "no":
                counts["unmarked"] += 1
                continue
            near = [self.chains[i] for i in self.tree.query(row["shape"].buffer(7)) if self.chains[i].shape.distance(row["shape"]) <= 7]
            if not near:
                counts["far"] += 1
                continue
            chain = min(near, key=lambda item: item.shape.distance(row["shape"]))
            at, has_lights = chain.shape.project(row["shape"]), tags.get("crossing") == "traffic_signals"
            deep = 4.0 if has_lights or chain.kind in MAIN else 3.0  # pp. 403, 405: 3-4 m, or 4-5 m where many people cross.
            found = self.between_kerbs(chain, at, deep)
            if found is None:
                counts["no place"] += 1
                continue
            place, (left, right) = found
            (x, z), (dx, dz) = chain.pose(place)
            shift, wide = (right - left) / 2, right + left
            cx, cz = x - dz * shift, z + dx * shift
            box = shapely.Polygon([(cx + dx * a * deep / 2 - dz * b * wide / 2, cz + dz * a * deep / 2 + dx * b * wide / 2) for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))])
            if any(box.buffer(1).intersects(other) for other in taken):
                counts["double"] += 1
                continue
            taken.append(box)
            counts["moved"] += abs(place - at) > 1
            spots = [shapely.Point(cx - dz * side * (wide / 2 + 0.6), cz + dx * side * (wide / 2 + 0.6)) for side in (-1, 1)]
            self.crossings.append({"chain": chain, "at": place, "x": cx, "z": cz, "turn": math.atan2(dz, dx), "wide": wide, "deep": deep, "lights": has_lights, "box": box,
                                   "ends": sum((1 << i) for i, spot in enumerate(spots) if not self.asphalt.contains(spot))})
        self.find_crossed_chains()
        return counts

    def find_crossed_chains(self):
        """Notes for each chain which crossings lie on it, also those that were put on another chain, and from where to where."""
        self.boxes = shapely.STRtree([item["box"] for item in self.crossings])
        self.on_chain = {chain.number: [] for chain in self.chains}
        for item in self.crossings:
            for i in self.tree.query(item["box"], predicate="intersects"):
                chain = self.chains[i]
                part = chain.shape.intersection(item["box"])
                if part.length < 1:
                    continue
                ends = [chain.shape.project(shapely.Point(point)) for piece in getattr(part, "geoms", [part]) for point in piece.coords]
                _, (dx, dz) = chain.pose((min(ends) + max(ends)) / 2)
                if abs(dx * math.cos(item["turn"]) + dz * math.sin(item["turn"])) > 0.9:
                    self.on_chain[chain.number].append({"item": item, "first": min(ends), "last": max(ends)})

    def is_on_crossing(self, shape, room=0.0):
        return len(self.boxes.query(shape, predicate="dwithin", distance=room)) > 0

    def between_kerbs(self, chain, at, deep):
        """The nearest place where the whole crossing lies between two kerbs, and how far each kerb is there."""
        away = 1 if at < chain.length / 2 else -1  # From the junction.
        # First at its mapped place, then a few metres away, then at a wider mouth, then further from the junction.
        for steps, slack in ((range(0, 9), 1.7), (range(0, 9), 5), (range(9, 33), 1.7)):
            for step in steps:
                for sign in (away, -away) if step < 9 else (away,):
                    place = at + sign * step / 2
                    if not deep / 2 < place < chain.length - deep / 2:
                        continue
                    sections = [self.section(chain, place + shift, slack, True) for shift in (-deep / 2 - 0.4, 0, deep / 2 + 0.4)]
                    if all(sections):
                        # A little of the kerb's curve may cut a corner, so the narrowest of the three counts.
                        return place, [min(one[side] for one in sections) for side in (0, 1)]
        return None

    # Stop lines ------------------------------------------------------------------------------------

    def add_stop(self, chain, at, is_reversed, node, own=None, moved=0.0):
        if not 0 < at < chain.length:
            return
        found = self.section(chain, at) or self.section(chain, at, 5)
        if found is None:
            return
        (x, z), (dx, dz) = chain.pose(at)
        left, right = found
        if is_reversed:
            dx, dz, left, right = -dx, -dz, right, left
        first = -left + 0.1 if chain.one_way else 0.2  # p. 398: from the line between the directions to the right kerb.
        middle, wide = (first + right - 0.1) / 2, right - 0.1 - first
        cx, cz = x - dz * middle, z + dx * middle
        line = shapely.LineString([(cx + dz * wide / 2, cz - dx * wide / 2), (cx - dz * wide / 2, cz + dx * wide / 2)])
        if self.is_on_crossing(line, 0.45):  # A crossing of another road is in the way: stop before that one, up to 12 m back.
            if moved < 12:
                self.add_stop(chain, at + (0.5 if is_reversed else -0.5), is_reversed, node, own, moved + 0.5)
            return
        turn = math.atan2(dz, dx)
        if any(math.dist((cx, cz), (other["x"], other["z"])) < 2.5 and math.cos(other["turn"] - turn) > 0.9 for other in self.stops):
            return
        post = next((reach for reach in np.arange(right + 0.8, right + 3.5, 0.4) if not self.asphalt.contains(shapely.Point(x - dz * reach, z + dx * reach))), None)
        edge, edge_reversed, along = chain.on_edge(at, is_reversed)
        if own is not None:
            own["stop"] = len(self.stops)
        self.stops.append({"road": edge, "back": edge_reversed, "at": round(along, 1), "node": node, "x": round(x - dz * middle, 2), "z": round(z + dx * middle, 2),
                           "turn": round(math.atan2(dz, dx), 3), "wide": round(wide, 2), "arm": chain.kind in MAIN[:3] or wide > 6.4,
                           "post": None if post is None else round(float(post) - middle, 2)})

    def limits(self, chain):
        """Where the lines of the lanes may begin and end, after stop lines are placed at both ends."""
        result = []
        for is_end, node in ((False, chain.start), (True, chain.end)):
            if self.degree[node] < 3:
                result.append(0)
                continue
            own = [spot for spot in self.on_chain[chain.number] if (chain.length - spot["last"] if is_end else spot["first"]) < NEAR_END_M]
            has_lights = node in self.signalled or any(spot["item"]["lights"] for spot in own)
            crossing = None
            if own:
                spot = min(own, key=lambda one: one["first"] if is_end else -one["last"])
                crossing = spot["item"]
                crossing["used"] = True
                inset = (chain.length - spot["first"] if is_end else spot["last"]) + STOP_BEFORE_CROSSING_M
            else:
                inset = self.mouth(chain, is_end)
                if inset is None:
                    return None
            if has_lights and (is_end or not chain.one_way) and inset < chain.length - 3:
                self.signalled.add(node)
                self.add_stop(chain, chain.length - inset if is_end else inset, not is_end, node, crossing)
            result.append(inset)
        return result[0], chain.length - result[1]

    def mid_block_stops(self):
        for item in self.crossings:
            chain = item["chain"]
            if not item["lights"] or item.get("used"):
                continue
            slot = max(i for i, offset in enumerate(chain.offsets) if offset <= item["at"])
            edge = self.edges[chain.parts[slot][0]]
            node = min((edge["from"], edge["to"]), key=lambda one: math.dist(self.nodes[one], (item["x"], item["z"])))
            self.signalled.add(node)
            item["used"], reach = True, item["deep"] / 2 + STOP_BEFORE_CROSSING_M
            self.add_stop(chain, item["at"] - reach, False, node, item)
            if not chain.one_way:
                self.add_stop(chain, item["at"] + reach, True, node, item)

    def yields(self):
        """Where a driver waits for people: every crossing that the driven part of any road runs over, in each direction."""
        result, tree = [], shapely.STRtree(self.shapes)
        for number, item in enumerate(self.crossings):
            for index in tree.query(item["box"].buffer(5)):
                edge, shape = self.edges[index], self.shapes[index]
                part = shape.buffer(max(0.6, edge["width"] / 2 - 0.9), cap_style="flat").intersection(item["box"])
                if part.area < 0.6:
                    continue
                along = [shape.project(shapely.Point(point)) for polygon in getattr(part, "geoms", [part]) if polygon.geom_type == "Polygon" for point in polygon.exterior.coords]
                result.append([int(index), 0, round(max(0, min(along) - 0.6), 1), number])
                if not edge["oneWay"]:
                    result.append([int(index), 1, round(max(0, shape.length - max(along) - 0.6), 1), number])
        return result

    # Lines and arrows ------------------------------------------------------------------------------

    def stroke(self, chain, first, last, side, dash, wide=0.1):
        """A line along the chain. It is cut where it would leave the asphalt, lie on another road or cross a crossing."""
        run = []
        for at in [*np.arange(first, last, 1.0), last]:
            (x, z), (dx, dz) = chain.pose(at)
            spot = shapely.Point(x - dz * side, z + dx * side)
            is_free = self.inner.contains(spot) and not self.is_on_crossing(spot, 0.5) and not any(
                self.chains[i] is not chain and self.chains[i].shape.distance(spot) < abs(side) - 0.3 for i in (self.tree.query(spot.buffer(abs(side))) if abs(side) > 0.4 else ()))
            if is_free:
                run.append((spot.x, spot.y))
            if (not is_free or at == last) and run:
                if len(run) > 3:
                    line = shapely.LineString(run).simplify(0.03)
                    self.strokes.append({"dash": dash, "wide": wide, "line": [round(value * 100) for point in line.coords for value in point]})
                run = []

    def double(self, chain, first, last, side=0.0):
        self.stroke(chain, first, last, side - 0.1, SOLID)  # 803: two lines of 10 cm with 10 cm between them, p. 391.
        self.stroke(chain, first, last, side + 0.1, SOLID)

    def paint_lanes(self, chain, first, last):
        if chain.kind not in MAIN or last - first < 5:
            return
        half = chain.width / 2
        if chain.one_way:
            lanes = max(1, int((chain.width + 0.2) / MIN_LANE_M))
            has_stop = self.degree[chain.end] >= 3
            near = max(first, last - 25) if has_stop else last
            for lane in range(1, lanes):
                side = -half + lane * chain.width / lanes  # p. 373: lanes by equal division.
                self.stroke(chain, first, near, side, LANE)
                self.stroke(chain, near, last, side, LANE_NEAR_JUNCTION)
            self.split_from_opposite(chain, first, last)
            if has_stop and lanes > 1:
                self.add_arrows(chain, last, lanes)
            return
        if chain.width >= 4 * MIN_LANE_M:
            self.double(chain, first, last)
            for side in (-half / 2, half / 2):
                self.stroke(chain, first, last, side, LANE)
            return
        # One lane each way: 803 before junctions, 25 m of warning dashes ahead of it (p. 378), dashes between.
        ends = [15 if self.degree[node] >= 3 else 0 for node in (chain.start, chain.end)]
        a, b = first + ends[0], last - ends[1]
        if b - a < 30:
            self.double(chain, first, last)
            return
        if ends[0]:
            self.double(chain, first, a)
        if ends[1]:
            self.double(chain, b, last)
        warn = min(25, (b - a) / 3)
        c, d = a + (warn if ends[0] else 0), b - (warn if ends[1] else 0)
        if ends[0]:
            self.stroke(chain, a + 1, c, 0, WARNING)
        self.stroke(chain, c + 1, d, 0, LANE)
        if ends[1]:
            self.stroke(chain, d + 1, b - 1, 0, WARNING)

    def split_from_opposite(self, chain, first, last):
        """Two directions drawn as two roads with no island between them still need 803 between them."""
        start = None
        for at in [*np.arange(first, last, 2.0), None]:
            is_open = False
            if at is not None:
                point, direction = chain.pose(at)
                is_open = self.reach(point, direction, -1) > chain.width / 2 + 1.7 and self.neighbour(chain, point, direction, -1) == -1
            if is_open and start is None:
                start = at
            if not is_open and start is not None:
                self.double(chain, start, last if at is None else at, -chain.width / 2)
                start = None

    def exits(self, chain):
        """Which ways the traffic may leave the junction at the end of the chain."""
        inside, found = self.cluster(chain.end), set()
        _, (dx, dz) = chain.pose(chain.length)
        for other in self.chains:
            if other is chain:
                continue
            for node, far, is_back in ((other.start, other.end, False), (other.end, other.start, True)):
                if node not in inside or far in inside or (is_back and other.one_way):
                    continue
                _, (ox, oz) = other.pose(other.length if is_back else 0)
                ox, oz = (-ox, -oz) if is_back else (ox, oz)
                bend = math.degrees(math.atan2(dx * oz - dz * ox, dx * ox + dz * oz))  # Above 0 is to the right.
                if abs(bend) < 35:
                    found.add("straight")
                elif abs(bend) < 140:
                    found.add("right" if bend > 0 else "left")
        return found

    def add_arrows(self, chain, last, lanes):
        """813: only where lanes lead different ways (p. 408). Tails 5 m and 25 m from the stop line (p. 410)."""
        ways = self.exits(chain)
        if len(ways) < 2:
            return
        lane_wide = chain.width / lanes
        for lane in range(lanes):
            wanted = {"straight"} | ({"left"} if lane == 0 else set()) | ({"right"} if lane == lanes - 1 else set())
            own = wanted & ways
            if not own or own >= ways:
                own = own - {"straight"} or own
            for tail in (5, 25):
                if last - tail - 6 < 4:
                    continue
                (x, z), (dx, dz) = chain.pose(last - tail)
                side = -chain.width / 2 + (lane + 0.5) * lane_wide
                spot = (x - dz * side, z + dx * side)
                if own and self.inner.contains(shapely.Point(spot)) and not self.is_on_crossing(shapely.Point(spot), 3.8):
                    self.arrows.append([round(spot[0], 2), round(spot[1], 2), round(math.atan2(dz, dx), 3), "+".join(sorted(own)), 0.75 if lane_wide < 3.2 else 1])

    # Signs -----------------------------------------------------------------------------------------

    def sign(self, chain, at, is_reversed, kind, is_left=False):
        """A sign on the right pavement, seen by who drives towards it."""
        (x, z), (dx, dz) = chain.pose(at)
        found = self.section(chain, at)
        if found is None:
            return
        side = 1 if is_reversed == is_left else -1
        reach = found[1 if side > 0 else 0] + 0.55
        dx2, dz2 = (-dx, -dz) if is_reversed else (dx, dz)
        spot = shapely.Point(x - dz * side * reach, z + dx * side * reach)
        if self.asphalt.contains(spot) or self.buildings.contains(spot):
            return
        self.signs.append([round(x - dz * side * reach, 2), round(z + dx * side * reach, 2), round(math.atan2(-dz2, -dx2), 2), kind])

    def add_signs(self, spans):
        for item in self.crossings:
            chain = item["chain"]
            is_mid_block = all(self.degree[node] < 3 or away > NEAR_END_M for node, away in ((chain.start, item["at"]), (chain.end, chain.length - item["at"])))
            if not item["lights"] and is_mid_block:  # p. 167: only away from junctions and without lights.
                self.sign(item["chain"], item["at"] - item["deep"] / 2 - 0.4, False, CROSSING_SIGN)
                if not item["chain"].one_way:
                    self.sign(item["chain"], item["at"] + item["deep"] / 2 + 0.4, True, CROSSING_SIGN)
        busy = {node for chain in self.chains if chain.kind in MAIN for node in (chain.start, chain.end)}
        for chain in self.chains:
            span = spans.get(chain.number)
            if span is None or chain.length < 25:
                continue
            for is_end, node in ((False, chain.start), (True, chain.end)):
                if self.degree[node] < 3:
                    continue
                at = span[1] if is_end else span[0]
                if chain.kind not in MAIN and node in busy and node not in self.signalled and (is_end or not chain.one_way):
                    self.sign(chain, at, not is_end, YIELD_SIGN)
                if is_end and chain.one_way and not self.neighbour(chain, *chain.pose(at), -1):
                    self.sign(chain, at - 1.5, True, NO_ENTRY_SIGN)

    def paint(self):
        spans = {}
        for chain in self.chains:
            if self.is_inside_junction(chain):
                continue
            span = self.limits(chain)
            if span:
                spans[chain.number] = span
        self.mid_block_stops()
        for chain in self.chains:
            if chain.number in spans:
                self.paint_lanes(chain, *spans[chain.number])
        self.add_signs(spans)
