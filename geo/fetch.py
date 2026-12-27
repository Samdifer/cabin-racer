"""Download the public map layers the game world is built from. Run: uv run --with pillow --with numpy --with tifffile --with imagecodecs geo/fetch.py [site]

With no site it fetches the cabin. The other sites are in SITES.
Elevation  USGS 3DEP (public domain), the survey CalTopo's relief layers also draw on
Imagery    Esri World Imagery tiles, read to find trees and tracks (never shipped in the game)
Vectors    OpenStreetMap via Overpass (ODbL)
"""
import io, json, math, sys, time, urllib.parse, urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

# Flat shelves with room for a warming hut, picked from the elevation survey.
SITES = {"park": (40.805223, -106.972969), "sand": (40.751883, -107.040783), "hahns": (40.839062, -106.949726)}
SITE = sys.argv[1] if len(sys.argv) > 1 else ""
RAW = Path(__file__).parent / "raw" / SITE
RAW.mkdir(exist_ok=True)
# Centre of the cabin roof on the z18 aerial, solved from the county parcel outline.
LAT0, LON0 = SITES.get(SITE, (40.784977, -106.976053))
if SITE: (RAW / "site.json").write_text(json.dumps({"lat": LAT0, "lon": LON0}))
if (RAW / "site.json").exists():
    s = json.loads((RAW / "site.json").read_text()); LAT0, LON0 = s["lat"], s["lon"]
KX = 111320 * math.cos(math.radians(LAT0)); KY = 111132


def box(half):
    return LON0 - half / KX, LAT0 - half / KY, LON0 + half / KX, LAT0 + half / KY


def get(url, name, data=None):
    out = RAW / name
    if out.exists() and out.stat().st_size > 500:
        return print("have", name)
    req = urllib.request.Request(url, data=data, headers={"User-Agent": "map-fetch/1.0"})
    for wait in (2, 5, 10, 0):
        try:
            body = urllib.request.urlopen(req, timeout=45).read(); break
        except Exception as error:
            print(name, error)
            if not wait: return
            time.sleep(wait)
    out.write_bytes(body); print(name, len(body))


def export(service, half, px, name, fmt, pixel):
    q = dict(bbox=",".join(map(str, box(half))), bboxSR=4326, imageSR=4326, size=f"{px},{px}", format=fmt,
             pixelType=pixel, interpolation="RSP_BilinearInterpolation", f="image")
    get(f"{service}/exportImage?" + urllib.parse.urlencode(q), name)


DEM = "https://elevation.nationalmap.gov/arcgis/rest/services/3DEPElevation/ImageServer"
OVERPASS = "https://overpass-api.de/api/interpreter"


def tiles(z=17, half=1024):
    """Stitch imagery to a north-up square, 1 m per pixel, centred on the cabin."""
    out = RAW / "aerial.png"
    if out.exists(): return print("have aerial.png")
    from PIL import Image
    n = 256 * 2 ** z
    px = lambda lo, la: ((lo + 180) / 360 * n, (1 - math.asinh(math.tan(math.radians(la))) / math.pi) / 2 * n)
    w, s, e, nn = box(half); x0, y0 = px(w, nn); x1, y1 = px(e, s)
    tx0, ty0, tx1, ty1 = int(x0 // 256), int(y0 // 256), int(x1 // 256), int(y1 // 256)
    img = Image.new("RGB", ((tx1 - tx0 + 1) * 256, (ty1 - ty0 + 1) * 256))
    def one(t):
        u = f"https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{t[1]}/{t[0]}"
        return t, urllib.request.urlopen(urllib.request.Request(u, headers={"User-Agent": "map-fetch/1.0"}), timeout=30).read()
    with ThreadPoolExecutor(12) as pool:
        for (x, y), body in pool.map(one, [(x, y) for x in range(tx0, tx1 + 1) for y in range(ty0, ty1 + 1)]):
            img.paste(Image.open(io.BytesIO(body)), ((x - tx0) * 256, (y - ty0) * 256))
    img.resize((2 * half, 2 * half), Image.LANCZOS, box=(x0 - tx0 * 256, y0 - ty0 * 256, x1 - tx0 * 256, y1 - ty0 * 256)).save(out)
    print("aerial.png", img.size)


def overpass(q, name):
    get(OVERPASS, name, urllib.parse.urlencode({"data": "[out:json][timeout:40];" + q}).encode())


if __name__ == "__main__":
    w, s, e, n = box(1100); b = f"({s},{w},{n},{e})"
    jobs = [
        lambda: export(DEM, 1024, 1024, "dem-near.tif", "tiff", "F32"),    # 2 m posts, 2 km square
        lambda: export(DEM, 12288, 1024, "dem-far.tif", "tiff", "F32"),    # 24 m posts, the skyline
        tiles,
        lambda: overpass(f"(way[highway]{b};way[building]{b};way[natural]{b};relation[natural=water]{b};way[waterway]{b};);out geom;", "osm.json"),
        lambda: overpass(f"(node[natural=peak](around:14000,{LAT0},{LON0});node[place](around:9000,{LAT0},{LON0}););out;", "names.json"),
    ]
    with ThreadPoolExecutor(5) as pool:
        list(pool.map(lambda f: f(), jobs))
