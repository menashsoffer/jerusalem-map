"""Level ground that the 20 m grid of heights cannot hold: it ends at a wall, with much lower or higher ground right behind it.

The outlines are mapped (OpenStreetMap): the walls of the Temple Mount, its upper platform and the Western Wall plaza.
The levels are estimates. Only their difference has a source: the Western Wall stands 19 m above its plaza. See docs/landmarks.md.
"""
import numpy as np
import shapely

# Metres above the sea. A later plate lies on an earlier one.
MOUNT_M, PLATFORM_M, PLAZA_M = 741.0, 744.5, 723.4
PLATES = {"old-city": [
    {"name": "plaza", "level": PLAZA_M, "ring": [
        (1572.7, 752.4), (1569.1, 753.1), (1570.6, 762.6), (1572.3, 772.4), (1573.7, 780.2), (1580.0, 773.1), (1600.6, 769.0), (1606.6, 802.0), (1612.6, 801.0), (1620.0, 799.8), (1667.4, 799.0),
        (1657.0, 739.0), (1655.1, 729.3), (1650.6, 707.8), (1644.8, 671.0), (1622.6, 675.3), (1623.7, 682.1), (1561.9, 695.0), (1563.3, 702.6)]},
    {"name": "mount", "level": MOUNT_M, "ring": [
        # The eastern side lies a metre inside the mapped wall, whose foundations hide its edge.
        (1947.2, 766.7), (1946.1, 765.8), (1913.2, 454.2), (1915.6, 454.0), (1914.2, 439.4), (1911.7, 439.7), (1911.4, 437.4), (1899.2, 323.6), (1901.6, 323.3), (1898.9, 300.6), (1899.7, 299.4),
        (1817.3, 307.9), (1767.0, 313.0), (1723.0, 318.0), (1661.0, 325.0), (1589.0, 332.0), (1582.0, 333.0), (1587.0, 356.0), (1603.0, 432.0), (1615.1, 497.9), (1627.0, 564.0), (1639.3, 640.4),
        (1644.8, 671.0), (1650.6, 707.8), (1655.1, 729.3), (1657.0, 739.0), (1669.4, 812.6), (1705.0, 806.6), (1780.6, 793.2), (1850.0, 780.9)]},
    {"name": "platform", "level": PLATFORM_M, "ring": [
        (1816.5, 603.4), (1816.7, 614.2), (1796.5, 618.9), (1796.0, 605.6), (1711.5, 616.8), (1694.3, 620.2), (1690.1, 619.7), (1688.3, 610.1), (1686.1, 610.5), (1679.4, 575.1), (1700.2, 571.4),
        (1697.1, 556.9), (1676.3, 560.6), (1669.0, 523.4), (1658.9, 479.2), (1676.7, 475.0), (1674.6, 458.5), (1711.6, 453.9), (1754.1, 449.6), (1812.2, 441.1), (1812.0, 490.8), (1813.2, 496.0),
        (1814.0, 531.9), (1813.4, 550.0), (1815.5, 550.0)]},
]}
# The arcades at the head of the stairs that lead up to the platform: the outer line of each. The platform reaches out to them.
ARCADES = [
    ((1753.7, 614.4), (1739.9, 616.7)), ((1796.3, 607.1), (1783.5, 609.3)), ((1688.0, 620.1), (1686.1, 610.5)), ((1698.0, 571.9), (1694.8, 557.4)),
    ((1674.3, 475.3), (1672.2, 458.8)), ((1716.7, 451.1), (1729.3, 449.5)), ((1760.8, 445.5), (1770.8, 444.3)), ((1814.6, 531.9), (1815.5, 550.0)),
]
# The stairs begin a little under the platform, so that rounding leaves no crack between the two.
ARCADE_M, STAIRS_M, UNDER_M = 3.6, 7.0, 0.6


def add_stairs(plates):
    """The platform takes in its arcades, and a slope leads down from each."""
    platform = plates.pop()
    shape = shapely.Polygon(platform["ring"])
    parts = [shape]
    for a, b in ARCADES:
        (ax, az), (bx, bz) = a, b
        length = float(np.hypot(bx - ax, bz - az))
        out = np.array([bz - az, ax - bx]) / length
        middle = np.array([(ax + bx) / 2, (az + bz) / 2])
        if np.dot(middle - np.array(shape.centroid.coords[0]), out) < 0:
            out = -out
        inner, outer, under = out * -ARCADE_M, out * STAIRS_M, out * -UNDER_M
        parts.append(shapely.Polygon([a, b, (bx + inner[0], bz + inner[1]), (ax + inner[0], az + inner[1])]))
        fall = out * (MOUNT_M - PLATFORM_M) / STAIRS_M
        plates.append({"name": "stairs", "level": PLATFORM_M, "ring": [(ax + under[0], az + under[1]), (bx + under[0], bz + under[1]), (bx + outer[0], bz + outer[1]), (ax + outer[0], az + outer[1])], "slope": (ax, az, float(fall[0]), float(fall[1]))})
    joined = shapely.unary_union(parts).buffer(0.4, join_style="mitre").buffer(-0.4, join_style="mitre").simplify(0.15)
    platform["ring"] = [(float(x), float(z)) for x, z in joined.exterior.coords[:-1]]
    plates.append(platform)


add_stairs(PLATES["old-city"])
# How steeply the ground may rise away from the plaza, how far below the mount the grid stays, and how far below the plaza, which one walks onto from the street.
RISE, BELOW_M, HAIR_M = 0.6, 0.5, 0.06


SHAPES = {area: [shapely.Polygon(plate["ring"]) for plate in plates] for area, plates in PLATES.items()}


def plates_of(area):
    return PLATES.get(area, [])


def plate_level(plate, x, z):
    if "slope" not in plate:
        return plate["level"]
    from_x, from_z, by_x, by_z = plate["slope"]
    return plate["level"] + (x - from_x) * by_x + (z - from_z) * by_z


def as_data(area):
    """The plates as the page reads them: decimetres, and the slope as a starting point with metres up for each metre along x and z."""
    def one(plate):
        ring = [round(value * 10) for spot in plate["ring"] for value in spot]
        slope = {"slope": [round(value, 4) for value in plate["slope"]]} if "slope" in plate else {}
        return {"name": plate["name"], "level": round(plate["level"] * 10), "ring": ring, **slope}
    return {"plates": [one(plate) for plate in plates_of(area)]} if plates_of(area) else {}


def level_at(area, x, z):
    """The level of the plate at a point, or None."""
    levels = [plate_level(plate, x, z) for plate, shape in zip(plates_of(area), SHAPES.get(area, [])) if shapely.contains_xy(shape, x, z)]
    return levels[-1] if levels else None


def press_down(terrain, area):
    """Lowers the grid where it would come through a plate, so that a plate is the only ground inside its outline."""
    shapes = {plate["name"]: (shapely.Polygon(plate["ring"]), plate["level"]) for plate in plates_of(area)}
    if not shapes:
        return
    heights, step = terrain["heights"], terrain["step"]
    xs, zs = np.meshgrid(terrain["minX"] + np.arange(terrain["cols"]) * step, terrain["minZ"] + np.arange(terrain["rows"]) * step)
    points = shapely.points(xs, zs)
    plaza, mount = shapes["plaza"], shapes["mount"]
    inside = shapely.contains(mount[0], points)
    away = np.maximum(0, shapely.distance(plaza[0], points) - step * 1.45)
    heights[:] = np.where(inside, heights, np.minimum(heights, plaza[1] - HAIR_M + away * RISE))
    # The grid under the mount takes the height of the ground outside, so that the foot of its walls is not on a slope.
    outer = np.flatnonzero(~inside.ravel())
    tree = shapely.STRtree(points.ravel()[outer])
    held = np.flatnonzero(inside.ravel())
    flat = heights.ravel()
    flat[held] = np.minimum(flat[outer[tree.nearest(points.ravel()[held])]], mount[1] - BELOW_M)
    heights[:] = flat.reshape(heights.shape)
    near = shapely.dwithin(mount[0], points, step * 1.45) & ~inside
    heights[:] = np.where(near, np.minimum(heights, mount[1] - BELOW_M), heights)


def below_the_mount(line, area):
    """A fence that ends at the foot of the mount, without its last centimetres, which would climb the wall."""
    for plate, shape in zip(plates_of(area), SHAPES.get(area, [])):
        if plate["name"] == "mount" and not shape.contains(line):
            rest = line.difference(shape.buffer(0.2))
            parts = [part for part in getattr(rest, "geoms", [rest]) if part.geom_type == "LineString" and part.length > 0.5]
            return parts
    return [line]


def split_at_plates(shape, area):
    """The shape in pieces that each lie on one level, with a hair's breadth between them. Nothing is paved over the steps of the stairs."""
    rings = SHAPES.get(area, [])
    if not rings:
        return shape
    pieces = [shape.difference(shapely.unary_union(rings).buffer(0.12))]
    for number, (ring, plate) in enumerate(zip(rings, plates_of(area))):
        if plate["name"] == "stairs":
            continue
        above = shapely.unary_union(rings[number + 1:]).buffer(0.12)
        pieces.append(shape.intersection(ring.buffer(-0.12)).difference(above))
    return shapely.unary_union(pieces)
