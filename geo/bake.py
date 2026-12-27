"""Turn the downloaded survey data into the two files the game loads: assets/world.bin and a preview image.
Run: uv run -q --with pillow --with numpy --with scipy --with tifffile --with imagecodecs geo/bake.py [site]"""
import gzip, json, math, sys
from pathlib import Path
import numpy as np, tifffile
from PIL import Image, ImageDraw
from scipy import ndimage as nd
SITE = sys.argv[1] if len(sys.argv) > 1 else ''
R = Path(__file__).parent/'raw'/SITE; OUT = Path(__file__).parent.parent/'assets'
site = json.loads((R/'site.json').read_text())
KX = 111320*math.cos(math.radians(site['lat'])); KY = 111132
LAKE = 2449.9
def survey(name):
    # The server returns square pixels in degrees, so rows are farther apart than columns in metres. Put both on a square metre grid.
    with tifffile.TiffFile(R/name) as t:
        a = t.pages[0].asarray().astype('f4'); s, tie = t.pages[0].tags['ModelPixelScaleTag'].value, t.pages[0].tags['ModelTiepointTag'].value
    step = s[0]*KX; m = (np.arange(1024)-511.5)*step
    cols = (m/KX+site['lon']-tie[3])/s[0]-.5; rows = (tie[4]-(site['lat']-m/KY))/s[1]-.5
    return nd.map_coordinates(a, np.meshgrid(rows, cols, indexing='ij'), order=1, mode='nearest')
near = survey('dem-near.tif'); far = survey('dem-far.tif')
near = nd.gaussian_filter(near, .8)
far = nd.zoom(nd.gaussian_filter(far, 1.0), .5, order=1)
# Height 0 in the game: the lake at the cabin and the state park, the lowest ground on the mountain sites.
ZERO = LAKE if SITE in ('', 'park') else math.floor(float(near.min()))-1
rgb = np.asarray(Image.open(R/'aerial.png').convert('RGB')).astype('f4')
soft = nd.gaussian_filter(rgb, (1.4, 1.4, 0)); r, g, b = soft[..., 0], soft[..., 1], soft[..., 2]
lum = .3*r+.59*g+.11*b
z1 = nd.zoom(near, 2, order=1)                                   # metre grid to match the aerial
lake = nd.binary_opening(z1 < LAKE+.12, iterations=3)
lab, n = nd.label(lake); size = nd.sum(lake, lab, range(1, n+1)); lake = np.isin(lab, [i+1 for i, s in enumerate(size) if s > 20000])
land = ~nd.binary_dilation(lake, iterations=5)
big = nd.gaussian_filter(lum, 14)
dark = np.clip((58-lum)/30, 0, 1)*land                          # shaded conifer crowns
leaf = np.clip((g-r-6)/16, 0, 1)*np.clip((lum-52)/20, 0, 1)*np.clip((92-lum)/20, 0, 1)*land  # brighter broadleaf crowns
leaf *= nd.gaussian_filter((lum < 48).astype('f4'), 12) > .10    # only beside real woods, not irrigated grass
score = np.maximum(dark, leaf*.55)
rng = np.random.default_rng(62); score = score + rng.random(score.shape)*.12*(score > .15)
peak = (score == nd.maximum_filter(score, size=7)) & (score > .34)
ys, xs = np.nonzero(peak); o = np.argsort(-score[ys, xs]); ys, xs = ys[o], xs[o]
taken = np.zeros((2048//5+2,)*2, bool); trees = []
for y, x in zip(ys, xs):
    c = (y//5, x//5)
    if taken[c]: continue
    taken[c] = True
    trees.append((x-1024+rng.random()-.5, 1024-y+rng.random()-.5, 1 if leaf[y, x]*.55 > dark[y, x] else 0, min(255, int(score[y, x]*200))))
print('trees', len(trees), 'broadleaf', sum(t[2] for t in trees))
P = lambda p: ((p['lon']-site['lon'])*KX, (p['lat']-site['lat'])*KY)
roads = []; creek = []
osm = R/'osm.json'
if not osm.exists(): print('no map vectors for this site, so no roads or creeks')
for e in json.loads(osm.read_text())['elements'] if osm.exists() else []:
    t = e.get('tags', {})
    if 'geometry' not in e: continue
    line = [[round(v, 1) for v in P(p)] for p in e['geometry']]
    line = [p for p in line if max(map(abs, p)) < 1100]
    if len(line) < 2: continue
    if 'highway' in t and t['highway'] not in ('path', 'footway'): roads.append({'name': t.get('name', ''), 'line': line})
    if 'waterway' in t: creek.append(line)
T = np.array(trees, 'f4').reshape(-1, 4)
q = lambda a, s: np.round((a-2000)*s).clip(0, 65535).astype('<u2')
parts = {'near': q(near, 40), 'far': q(far, 30), 'lake': np.packbits(nd.zoom(lake.astype('u1'), .5, order=0)),
         'treePos': np.round(T[:, :2]*16).astype('<i2'), 'treeKind': T[:, 2].astype('u1'), 'treeSize': T[:, 3].astype('u1')}
head = {'site': SITE or 'Steamboat Lake', 'lake': ZERO, 'iceAt': LAKE, 'base': 2000, 'nearScale': 40, 'farScale': 30, 'roads': roads, 'creek': creek, 'parts': {}}
blob = b''
for k, a in parts.items():
    blob += b'\0'*(-len(blob) % 4); head['parts'][k] = [len(blob), a.size, a.dtype.str]; blob += a.tobytes()
h = json.dumps(head, separators=(',', ':')).encode(); h += b' '*(-len(h) % 4)
OUT.mkdir(exist_ok=True); data = gzip.compress(len(h).to_bytes(4, 'little')+h+blob, 9); (OUT/f"{SITE or 'world'}.bin").write_bytes(data)
print(SITE or 'world', 'zero', ZERO, 'top', near.max(), len(data)//1024, 'KB; roads', [r['name'] for r in roads], 'creeks', len(creek))
im = Image.open(R/'aerial.png').convert('RGB'); d = ImageDraw.Draw(im); m = Image.fromarray((lake*110).astype('u1')); im.paste((120, 200, 255), mask=m)
for x, y, k, s in trees: d.ellipse((x+1022, 1022-y, x+1026, 1026-y), fill='#fb3' if k else '#f35')
im.resize((1400, 1400)).save(R/'bake-check.jpg', quality=84)
