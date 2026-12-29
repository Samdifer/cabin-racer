import collections, itertools, json, math, re
from pathlib import Path
import numpy as np
from shapely import STRtree, points
from shapely.geometry import LineString, box, shape
from shapely.ops import linemerge, nearest_points, substring, unary_union

SOURCE = Path('trail-source')
OUTPUT = Path(__file__).resolve().parents[2] / 'src/trails.json'
LAYERS = ('trails', 'roads', 'roads_closed_motorized')
LAT, LON = 40.784977, -106.976053
KX, KY = 111320 * math.cos(math.radians(LAT)), 111132
MAP = box(-8030.4, -9312, 6158.4, 7200)
STEP = 5
SAME = 15
SAME_ID = 45   # the same, when the route number or name also agrees (OSM and USFS differ by 43 m on 1175.1)
BRANCH = 5 / 3
SHORT = 40
SIMPLIFY = 1.5
FOOT = {"path", "footway", "cycleway", "steps", "bridleway"}
WEST = -1500


def lines(g):
    return [g] if g.geom_type == "LineString" else [x for p in getattr(g, "geoms", []) for x in lines(p)]


def clip(lonlat):
    g = LineString([((x - LON) * KX, (y - LAT) * KY) for x, y, *_ in lonlat]).intersection(MAP)
    return [x for x in lines(g) if x.length > 0]


def number(text):
    found = re.search(r"(?:FR |^)(\d+(?:\.\d+[A-Z]?)?)\b", text or "")
    return found[1] if found else ""


def record(source, name, ref, kind, g, road):
    return dict(source=source, name=name.strip(), ref=ref, kind=kind, line=g, road=road)


def osm():
    elements = json.loads((SOURCE / "whole.json").read_text())["elements"]
    node = {e["id"]: (e["lon"], e["lat"]) for e in elements if e["type"] == "node"}
    chosen, snap_lines, loose, routes = [], [], [], collections.defaultdict(set)
    for e in elements:
        t = e.get("tags", {})
        way, piste = t.get("highway"), t.get("piste:type")
        if e["type"] != "way" or not (way or piste):
            continue
        name, ref, ends = t.get("name", ""), number(t.get("ref")), (e["nodes"][0], e["nodes"][-1])
        for g in clip([node[n] for n in e["nodes"]]):
            snap_lines.append(g)
            county = re.match(r"County Road R\d+$", name) and g.bounds[0] < WEST
            forest = ref or re.search(r"\bfsr\b|forest service", name, re.I)
            if way in FOOT or way == "track" or piste or forest or county:
                kind = ("restricted" if t.get("access") in ("private", "no") else "winter" if piste and not way
                        else "path" if way in FOOT else "forest")
                chosen.append(record("osm", name, ref, kind, g, way not in FOOT and bool(way)))
                if ref and chosen[-1]["road"]:
                    for n in ends:
                        routes[n].add((name, ref))
            elif not name and way != "service":
                loose.append((g, ends))
    closed = [r for r in usfs() if r["kind"] == "restricted"]
    for g, (a, b) in loose:
        for name, ref in sorted(routes[a] & routes[b]) if a != b else []:
            if distance(samples(g)[1], [r["line"] for r in closed if r["ref"] == ref]).max() < SAME:
                chosen.append(record("osm", name, ref, "restricted", g, True))
    return chosen, snap_lines


def usfs():
    out = []
    for layer in LAYERS:
        road = layer != "trails"
        kind = "restricted" if layer == "roads_closed_motorized" else "forest" if road else "path"
        for f in json.loads((SOURCE / (layer + ".geojson")).read_text())["features"]:
            p = f["properties"]
            name = p["name" if road else "trail_name"].title()
            number = p["id" if road else "trail_no"]
            for part in lines(shape(f["geometry"])):
                out += [record("usfs", name, number, kind, g, road) for g in clip(part.coords)]
    return out


def cotrex():
    out = []
    for f in json.loads((SOURCE / "cpw.geojson").read_text())["features"]:
        p = {k: v.strip() if isinstance(v, str) else v for k, v in f["properties"].items()}
        road, snow = p["type"] == "Road", p["surface"] == "snow"
        alias = p["name_1"] if p["seasonal_1"] == "winter" else ""
        for g in clip(f["geometry"]["coordinates"]):
            if not snow:
                out.append(record("cotrex", p["name"], p["trail_num"], "forest" if road else "path", g, road))
            if snow or alias or p["groomed"] == "yes":
                out.append(record("cotrex", alias or p["name"], p["trail_num"], "winter", g, road))
    return out


def samples(g):
    at = np.linspace(0, g.length, max(2, math.ceil(g.length / STEP) + 1))
    return at, points([g.interpolate(d).coords[0] for d in at])


def distance(pts, shapes):
    if not shapes:
        return np.full(len(pts), np.inf)
    out = np.full(len(pts), np.inf)
    (i, _), d = STRtree(shapes).query_nearest(pts, return_distance=True, all_matches=False)
    out[i] = d
    return out


def key(r):
    return re.sub(r"\b(trail|road)\b|\W", "", r["name"].lower())


def alike(a, b):
    return a["ref"] == b["ref"] if a["ref"] and b["ref"] else bool(key(a)) and key(a) == key(b) and a["road"] == b["road"]


def corridor(r, pts, others):
    twins = [o["line"] for o in others if alike(r, o)]
    return np.minimum(distance(pts, [o["line"] for o in others]) / SAME, distance(pts, twins) / SAME_ID)


def runs(labels, at, short):
    out = [[k, *(lambda v: (v[0], v[-1]))([i for i, _ in v])] for k, v in itertools.groupby(enumerate(labels), lambda x: x[1])]
    while len(out) > 1:
        weak = [i for i, (k, a, b) in enumerate(out) if short(k, a, b)]
        if not weak:
            break
        i = min(weak, key=lambda i: at[out[i][2]] - at[out[i][1]])
        out[i][0] = out[i - 1 if i else 1][0]
        out = [[k, v[0][1], v[-1][2]] for k, v in ((k, list(v)) for k, v in itertools.groupby(out, lambda x: x[0]))]
    return [(k, at[a], at[out[i + 1][1]] if i + 1 < len(out) else at[b]) for i, (k, a, b) in enumerate(out)]


def label_osm(r, official):
    at, pts = samples(r["line"])
    if r["kind"] == "winter":
        pool = [o for o in official if o["kind"] == "winter"]
    else:
        pool = [o for o in official if o["kind"] != "winter" and (r["road"] or not o["road"])]
    # A shared number holds at any distance, so a closed route stays closed where the two surveys disagree.
    twin = lambda o: r["ref"] and r["ref"] == o["ref"]
    pool = [o for o in pool if twin(o) or o["line"].distance(r["line"]) < SAME_ID]
    score = np.array([(d / (d + SAME_ID) if twin(o) else d / (SAME_ID if alike(r, o) else SAME)) + (o["road"] != r["road"]) * .5
                      for o in pool for d in [distance(pts, [o["line"]])]])
    labels = [None] * len(pts) if not pool else [int(i) if s < 1 else None for i, s in zip(score.argmin(0), score.min(0))]

    def tag(i):
        o = pool[i] if i is not None else dict(name="", ref="", kind=None, road=None)
        closed = r["kind"] == "forest" and o["kind"] == "restricted"
        same = not r["ref"] or not o["ref"] or r["ref"] == o["ref"]
        return ("restricted" if closed else r["kind"], r["name"] or (o["name"] if same else ""), r["ref"] or o["ref"] if not r["name"] or alike(r, o) else r["ref"])
    tags = [tag(i) for i in labels]
    for (kind, name, ref), a, b in runs(tags, at, lambda k, a, b: at[b] - at[a] < SHORT):
        yield r | dict(kind=kind, name=name, ref=ref, line=substring(r["line"], a, b))


def snap(g, tree, shapes):
    at, pts = samples(g)
    out = []
    close = distance(pts, shapes) < SAME
    for on, a, b in runs(close, at, lambda k, a, b: at[b] - at[a] < SHORT):
        for d, p in zip(at, pts):
            if a <= d <= b:
                target = shapes[tree.nearest(p)]
                out.append((nearest_points(target, p)[0] if on and p.distance(target) < SAME else p).coords[0])
    return LineString([p for i, p in enumerate(out) if not i or p != out[i - 1]] if len(set(out)) > 1 else g)


def missing(r, base):
    covers = {"winter": ("winter",), "restricted": ("forest", "restricted")}.get(r["kind"], ("path", "forest", "restricted"))
    base = [b for b in base if b["kind"] in covers and b["line"].distance(r["line"]) < SAME_ID]
    at, pts = samples(r["line"])
    far = corridor(r, pts, base)
    weak = lambda k, a, b: at[b] - at[a] < SHORT if k else far[a:b + 1].max() < BRANCH
    for covered, a, b in runs(far < 1, at, weak):
        if covered:
            continue
        coords = list(substring(r["line"], a, b).coords)
        for cut, end in ((a > 0, 0), (b < r["line"].length, -1)):
            if cut:
                p = LineString([coords[end]] * 2).centroid
                q = min((nearest_points(o["line"], p)[0] for o in base), key=p.distance)
                if q.distance(p) < SAME_ID + STEP:
                    coords.insert(0 if end == 0 else len(coords), q.coords[0])
        yield r | dict(line=LineString(coords))


def build():
    ways, snap_lines = osm()
    forest, state = usfs(), cotrex()
    proper = {r["ref"]: r["name"] for r in state + ways if r["ref"] and r["name"]}
    for r in forest:  # USFS abbreviates in capitals, so prefer the spelling OSM or COTREX gives the same number
        r["name"] = proper.get(r["ref"], r["name"])
    kept = [p for r in ways for p in label_osm(r, forest + state)]
    for source in (forest, state):
        extra = [p for r in source for p in missing(r, kept)]
        tree = STRtree(snap_lines)
        kept += [p | dict(line=snap(p["line"], tree, snap_lines)) for p in extra]
        snap_lines += [p["line"] for p in kept if p["source"] == "usfs"]
    groups = collections.defaultdict(list)
    for r in kept:
        groups[r["name"], r["ref"], r["kind"]].append(r["line"])
    out = []
    for (name, ref, kind), parts in groups.items():
        for g in lines(linemerge(parts)) if len(parts) > 1 else parts:
            pts = [[round(x, 1), round(n, 1)] for x, n in g.simplify(SIMPLIFY).coords]
            pts = [p for i, p in enumerate(pts) if not i or p != pts[i - 1]]
            if len(pts) > 1:
                out.append(dict(name=name, **(dict(ref=ref) if ref else {}), kind=kind, line=pts))
    return sorted(out, key=lambda r: (r["kind"], r["name"], r.get("ref", ""), r["line"]))


if __name__ == "__main__":
    out = build()
    OUTPUT.write_text(json.dumps(out, separators=(",", ":"), ensure_ascii=False) + "\n")
    print(len(out), "lines,", sum(len(r["line"]) for r in out), "points")
