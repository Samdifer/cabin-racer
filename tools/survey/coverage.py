import collections, json, math
import numpy as np
from shapely import STRtree
from shapely.geometry import LineString
from trails import SOURCE, OUTPUT, LAYERS, MAP, SAME, STEP, cotrex, distance, lines, osm, samples, usfs

TOL = (2, 5, 10, 15, 25, 45)
MARKS = {
    "Sand Mountain summit path 1175.1": lambda n, r: r == "1175.1",
    "Sand Mountain Road 480.1": lambda n, r: r == "480.1",
    "Sand Mountain Trail Road 480.1A": lambda n, r: r == "480.1A",
    "Moss Quarry Road 480.1B": lambda n, r: r == "480.1B",
    "Meaden Peak Road 42.1": lambda n, r: r == "42.1",
    "Floyd Creek 481.1 and spurs": lambda n, r: r.startswith("481.1"),
    "South Milk Creek 482.1 and 482.1A": lambda n, r: r.startswith("482.1"),
    "Hahns Peak Trail 1158.1": lambda n, r: r == "1158.1",
    "Prospector Trail 1156.1": lambda n, r: r == "1156.1",
    "Ellis Trail 1155.1": lambda n, r: r == "1155.1",
    "Hahns Peak Lake Trail 1191.1": lambda n, r: r == "1191.1",
    "Willow Creek Trail": lambda n, r: n == "Willow Creek Trail",
    "Poverty Bar Trail": lambda n, r: n == "Poverty Bar Trail",
    "Tombstone Nature Trail": lambda n, r: n == "Tombstone Nature Trail",
    "Steamboat Lake Snowmobile Trail": lambda n, r: n == "Steamboat Lake Snowmobile Trail",
}

trails = json.loads(OUTPUT.read_text())
for t in trails:
    t["g"] = LineString(t["line"])
    assert set(t) - {"ref", "g"} == {"name", "kind", "line"} and t.get("ref") != "", t["name"]
    assert t["kind"] in ("path", "forest", "winter", "restricted") and t["g"].length > 0
    assert MAP.buffer(.05).covers(t["g"]), ("outside the map", t["name"])
    assert all(v == round(v, 1) for p in t["line"] for v in p)

chosen, _ = osm()
sources = {"OpenStreetMap": chosen, "USDA Forest Service": usfs(), "CPW COTREX": cotrex()}
raw = dict(zip(sources, (
    sum(e["type"] == "way" and bool({"highway", "piste:type"} & set(e.get("tags", {}))) for e in json.loads((SOURCE / "whole.json").read_text())["elements"]),
    sum(len(json.loads((SOURCE / (layer + ".geojson")).read_text())["features"]) for layer in LAYERS),
    len(json.loads((SOURCE / "cpw.geojson").read_text())["features"]))))


def missed(routes, drawn):
    out = np.zeros(len(TOL))
    for r in routes:
        at, pts = samples(r["line"])
        out += (distance(pts, drawn)[:, None] > np.array(TOL)).mean(0) * r["line"].length
    return out


md = ["# Coverage of trails.json", "", f"Source lines are clipped to the map and sampled every {STEP} m. A sample is missed at a tolerance when no",
      "matching output line is that close. Winter is compared only with winter and closed only with restricted.", "",
      "| source | raw features | in-bounds lines | group | km | " + " | ".join(f"missed > {t} m" for t in TOL) + " |",
      "|---|---|---|---|---|" + "---|" * len(TOL)]
worst = []
for name, routes in sources.items():
    for group, kinds in (("path, forest", ("path", "forest")), ("winter", ("winter",)), ("restricted", ("restricted",))):
        part = [r for r in routes if r["kind"] in kinds]
        if not part:
            continue
        allowed = ("path", "forest", "restricted") if group == "path, forest" else kinds
        drawn = [t["g"] for t in trails if t["kind"] in allowed]
        km = sum(r["line"].length for r in part) / 1000
        gone = missed(part, drawn)
        md.append(f"| {name} | {raw[name]} | {len(part)} | {group} | {km:.2f} | " + " | ".join(f"{m:.0f} m" for m in gone) + " |")
        for r in part:
            m = missed([r], drawn)
            if m[3] > 10:
                worst.append((m[3], name, r["name"] or "(no name)", r["ref"], r["kind"], m[5]))
md += ["", f"## Source lines missed by more than {SAME} m", "", "| source | route | kind | > 15 m | > 45 m |", "|---|---|---|---|---|"]
md += [f"| {s} | {n} {f} | {k} | {m:.0f} m | {z:.0f} m |" for m, s, n, f, k, z in sorted(worst, reverse=True)]

md += ["", "## Output length", "", "| kind | lines | km |", "|---|---|---|"]
for kind in ("path", "forest", "winter", "restricted"):
    part = [t for t in trails if t["kind"] == kind]
    md.append(f"| {kind} | {len(part)} | {sum(t['g'].length for t in part) / 1000:.2f} |")

md += ["", "## Landmarks", "", "Boxes are west, south, east, north in local metres.", "", "| route | kinds | km | box |", "|---|---|---|---|"]
for label, test in MARKS.items():
    part = [t for t in trails if test(t["name"], t.get("ref", ""))]
    assert part, ("landmark missing", label)
    b = np.array([t["g"].bounds for t in part])
    kinds = ", ".join(f"{k} {sum(t['g'].length for t in part if t['kind'] == k) / 1000:.2f}" for k in sorted({t["kind"] for t in part}))
    md.append(f"| {label} | {kinds} | {sum(t['g'].length for t in part) / 1000:.2f} | {b[:, 0].min():.0f}, {b[:, 1].min():.0f}, {b[:, 2].max():.0f}, {b[:, 3].max():.0f} |")

beside = collections.Counter()
for part in (trails,):
    tree = STRtree([t["g"] for t in part])
    for i, t in enumerate(part):
        at, pts = samples(t["g"])
        for j in tree.query(t["g"].buffer(SAME)):
            if j != i:
                d = distance(pts, [part[j]["g"]])
                n, best = 0, 0
                for near in (d > 3) & (d < SAME):
                    n = n + 1 if near else 0
                    best = max(best, n)
                if best * STEP >= 60:
                    pair = tuple(sorted(f"{x['name'] or '(no name)'} {x.get('ref', '')} {x['kind']} at {x['line'][0]}" for x in (t, part[j])))
                    beside[pair] = max(beside[pair], best * STEP)
md += ["", "## Lines that still run 3 to 15 m apart for 60 m or more", ""] + ([f"- {n} m: {a} / {b}" for (a, b), n in beside.most_common()] or ["None."])

spikes = [(t["name"], t["line"][i]) for t in trails for i in range(1, len(t["line"]) - 1)
          if (lambda a, b: np.dot(a, b) < -.94 * np.hypot(*a) * np.hypot(*b))(np.subtract(t["line"][i], t["line"][i - 1]), np.subtract(t["line"][i + 1], t["line"][i]))]
md += ["", "## Turns sharper than 160 degrees", ""] + ([f"- {n or '(no name)'} at {p}" for n, p in spikes] or ["None."])
(SOURCE / "coverage.md").write_text("\n".join(md) + "\n")
print("\n".join(md))
