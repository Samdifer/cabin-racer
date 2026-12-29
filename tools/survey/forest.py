import numpy as np
from scipy.spatial import cKDTree

SUMMIT = -5945, -3355
REALISTIC, RACE = 300_000, 23_500
SPACING, CLEAR = 3.2, 3.2
POSITION_MARGIN_M = .28
YARD, STATION, WALL, EDGE = (108, 90), 22, 3, 15
TOP = np.array([12, 8.5])
CANDIDATES = 25
STANDS = np.array([(0, 0), (0, .90), (0, .78), (0, 1.), (0, 1.25), (1, .74), (.5, .92), (.5, .95)])


def basis(col, row):
    u, v = np.asarray(col) / 500, np.asarray(row) / 500
    return np.stack([np.ones_like(u), u, v, u*u, u*v, v*v], -1)


def road_points(roads):
    points, half = [], []
    for road in roads:
        p = np.asarray(road['line'], float)
        s = np.r_[0, np.cumsum(np.hypot(*np.diff(p, axis=0).T))]
        t = np.linspace(0, s[-1], int(np.ceil(s[-1])) + 1)
        points.append(np.column_stack([np.interp(t, s, a) for a in p.T]))
        half.append(np.full(len(t), road['width'] / 2))
    return np.concatenate(points), np.concatenate(half)


def blocked(p, near, points, half, buildings, stations):
    out = (abs(p[:, 0]) <= YARD[0]) & (abs(p[:, 1]) <= YARD[1])
    for h in np.unique(half):
        i = np.flatnonzero(near & ~out)
        reach = h + CLEAR + POSITION_MARGIN_M
        out[i] = np.isfinite(cKDTree(points[half == h]).query(p[i], distance_upper_bound=reach, workers=-1)[0])
    tree = cKDTree(p)
    for x, n, degrees, width, depth, *_ in buildings:
        i = np.array(tree.query_ball_point((x, n), np.hypot(width, depth) / 2 + WALL * 1.5), int)
        a, d = np.radians(degrees), p[i] - (x, n)
        along, across = d @ (np.cos(a), np.sin(a)), d @ (-np.sin(a), np.cos(a))
        out[i[(abs(along) < width/2 + WALL) & (abs(across) < depth/2 + WALL)]] = True
    for x, n in stations:
        out[tree.query_ball_point((x, n), STATION)] = True
    return out


def grow(file, bounds, roads, buildings, stations, *, race=False):
    with np.load(file) as z:
        cover, height, stand, fit = z['cover_pct'] / 100, z['height_dm'] / 10, z['stand'], z['to_valley']
    rng = np.random.default_rng(62)
    tree_draws = rng.random((cover.size, CANDIDATES, 5), dtype='f4')
    cell_draws = rng.random((cover.size, 4), dtype='f4')

    row, col = np.indices(cover.shape)
    centre = basis(col + .5, row + .5) @ fit
    west, south, east, north = np.add(bounds, 0 if race else (EDGE, EDGE, -EDGE, -EDGE))
    inside = (cover > 0) & (centre > (west-25, south-25)).all(-1) & (centre < (east+25, north+25)).all(-1)
    cell = np.flatnonzero(inside)
    centre, tree_draws, cell_draws = centre[inside], tree_draws[cell], cell_draws[cell]
    slope = np.stack(np.gradient(cover)[::-1], -1)[inside]
    cover, height, stand = cover[inside], height[inside], stand[inside]

    if race:
        weight, near = cover, np.zeros(len(cell), bool)
    else:
        points, half = road_points(roads)
        far = cKDTree(points).query(centre, workers=-1)[0]
        sand = np.interp(np.hypot(*(centre - SUMMIT).T), [2000, 4200], [1, 0])
        weight = cover * (np.interp(far, [0, 60, 250, 800, 2500], [1, .9, .5, .25, .12]) + 1.5 * sand)
        near = far < half.max() + CLEAR + POSITION_MARGIN_M + 22

    own = np.repeat(np.arange(len(cell)), CANDIDATES)
    margin = POSITION_MARGIN_M / 30
    at = tree_draws[..., :2].clip(margin, 1 - margin)
    spot = .5 + np.clip(slope, -.35, .35) + (cell_draws[:, :2] - .5) * 1.1
    order = (np.hypot(*np.moveaxis(at - spot[:, None], -1, 0)) + tree_draws[..., 2] * .8).ravel()
    a = cell_draws[:, 2] * 2 * np.pi
    side = ((at - .5) @ np.stack([np.cos(a), np.sin(a)], -1)[..., None]).ravel()
    p = basis((col[inside][:, None] + at[..., 0]).ravel(), (row[inside][:, None] + at[..., 1]).ravel()) @ fit
    tree_draws = tree_draws.reshape(-1, 5)

    good = ((p >= (west, south)) & (p <= (east, north))).all(1)
    if not race:
        good[good] = ~blocked(p[good], near[own[good]], points, half, buildings, stations)
    i = np.flatnonzero(good)
    i = i[np.argsort(order[i], kind='stable')]
    pair = cKDTree(p[i]).query_pairs(SPACING, output_type='ndarray')
    i = np.delete(i, pair.max(1)) if len(pair) else i
    i = i[np.argsort(own[i], kind='stable')]
    first = np.searchsorted(own[i], np.arange(len(cell)))
    rank, room = np.arange(len(i)) - first[own[i]], np.bincount(own[i], minlength=len(cell))

    count = lambda scale: np.minimum(room, np.floor(weight * scale + cell_draws[:, 3])).astype(int)
    low, high = 0., 200.
    for _ in range(40):
        middle = (low + high) / 2
        low, high = (middle, high) if count(middle).sum() <= (RACE if race else REALISTIC) else (low, middle)
    i = i[rank < count(low)[own[i]]]

    c, u = own[i], tree_draws[i]
    share, girth = STANDS[stand[c]].T
    kind = ((share == 1) | (share == .5) & (side[i] > 0)).astype(int)
    metres = height[c] * (1.04 - .45 * u[:, 3]**2.2)
    wide = girth * (metres / TOP[kind])**.7 * (1.25 - .55 * cover[c]) * np.exp((u[:, 4] - .5) * .6)
    byte = lambda scale, unit, low, high: np.clip(np.round(scale * unit), np.ceil(low * unit), np.floor(high * unit))
    out = np.column_stack([p[i], kind, byte(metres, 8, 3, 28), byte(wide, 128, .53, 1.75)])
    return out[np.lexsort((out[:, 0], out[:, 1] // 64))]
