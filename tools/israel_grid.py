"""Degrees (WGS 84) to metres in the Israeli grid (EPSG:2039) and back, with numpy alone.

The projection and the datum shift are the published EPSG parameters: transverse Mercator on GRS 80, and "Israel 1993 to WGS 84 (2)".
Results agree with pyproj, which built the first version of the map, to the centimetre: see check() below.
"""
import numpy as np

GRS80_A, GRS80_F, WGS84_F = 6378137.0, 1 / 298.257222101, 1 / 298.257223563
LAT0, LON0 = np.radians(31.7343936111111), np.radians(35.2045169444444)
SCALE, FALSE_EAST, FALSE_NORTH = 1.0000067, 219529.584, 626907.39
SHIFT_M = np.array([23.772, 17.490, 17.859])
RX, RY, RZ = np.radians(np.array([-0.3132, -1.85274, 1.67299]) / 3600)
TURN = (1 - 5.4262e-6) * np.array([[1, -RZ, RY], [RZ, 1, -RX], [-RY, RX, 1]])

N = GRS80_F / (2 - GRS80_F)
RADIUS = GRS80_A / (1 + N) * (1 + N**2 / 4 + N**4 / 64)
E1 = np.sqrt(GRS80_F * (2 - GRS80_F))
ALPHA = (N / 2 - 2 / 3 * N**2 + 5 / 16 * N**3, 13 / 48 * N**2 - 3 / 5 * N**3, 61 / 240 * N**3)
BETA = (N / 2 - 2 / 3 * N**2 + 37 / 96 * N**3, N**2 / 48 + N**3 / 15, 17 / 480 * N**3)


def _to_space(lat, lon, flat):
    e2 = flat * (2 - flat)
    normal = GRS80_A / np.sqrt(1 - e2 * np.sin(lat) ** 2)
    return np.stack([normal * np.cos(lat) * np.cos(lon), normal * np.cos(lat) * np.sin(lon), normal * (1 - e2) * np.sin(lat)])


def _to_angles(point, flat):
    e2 = flat * (2 - flat)
    level = np.hypot(point[0], point[1])
    lat = np.arctan2(point[2], level * (1 - e2))
    for _ in range(6):
        lat = np.arctan2(point[2] + e2 * GRS80_A / np.sqrt(1 - e2 * np.sin(lat) ** 2) * np.sin(lat), level)
    return lat, np.arctan2(point[1], point[0])


def _project(lat, lon):
    t = np.sinh(np.arctanh(np.sin(lat)) - E1 * np.arctanh(E1 * np.sin(lat)))
    across = lon - LON0
    x, y = np.arctan2(t, np.cos(across)), np.arcsinh(np.sin(across) / np.hypot(t, np.cos(across)))
    return (RADIUS * (x + sum(a * np.sin(2 * j * x) * np.cosh(2 * j * y) for j, a in enumerate(ALPHA, 1))),
            RADIUS * (y + sum(a * np.cos(2 * j * x) * np.sinh(2 * j * y) for j, a in enumerate(ALPHA, 1))))


NORTH0 = _project(np.float64(LAT0), np.float64(LON0))[0]


def to_grid(lon, lat):
    point = _to_space(np.radians(np.asarray(lat, float)), np.radians(np.asarray(lon, float)), WGS84_F)
    moved = np.linalg.solve(TURN, (point.reshape(3, -1) - SHIFT_M[:, None])).reshape(point.shape)
    north, east = _project(*_to_angles(moved, GRS80_F))
    return FALSE_EAST + SCALE * east, FALSE_NORTH + SCALE * (north - NORTH0)


def to_degrees(east, north):
    x, y = (np.asarray(north, float) - FALSE_NORTH) / SCALE + NORTH0, (np.asarray(east, float) - FALSE_EAST) / SCALE
    x, y = x / RADIUS, y / RADIUS
    x, y = (x - sum(b * np.sin(2 * j * x) * np.cosh(2 * j * y) for j, b in enumerate(BETA, 1)),
            y - sum(b * np.cos(2 * j * x) * np.sinh(2 * j * y) for j, b in enumerate(BETA, 1)))
    chi = np.arcsin(np.sin(x) / np.cosh(y))
    lon, lat = LON0 + np.arctan2(np.sinh(y), np.cos(x)), chi
    for _ in range(8):
        lat = np.arcsin(np.tanh(np.arctanh(np.sin(chi)) + E1 * np.arctanh(E1 * np.sin(lat))))
    point = _to_space(lat, lon, GRS80_F)
    moved = (TURN @ point.reshape(3, -1) + SHIFT_M[:, None]).reshape(point.shape)
    lat, lon = _to_angles(moved, WGS84_F)
    return np.degrees(lon), np.degrees(lat)


def check():
    """The origin of the map as pyproj gave it, and there and back again over the whole city."""
    east, north = to_grid(35.2170, 31.7830)
    assert abs(east - 220645.89) < 0.006 and abs(north - 632256.16) < 0.006, (east, north)
    lon, lat = np.meshgrid(np.linspace(35.1, 35.3, 9), np.linspace(31.7, 31.9, 9))
    back = to_degrees(*to_grid(lon, lat))
    assert np.abs(back[0] - lon).max() < 1e-8 and np.abs(back[1] - lat).max() < 1e-8


if __name__ == "__main__":
    check()
    print("ok")
