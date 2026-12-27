"""Pack the printed cabin kit for the game: every brick for the build scene, plus a light shell for the open world.
Run: uv run -q --with numpy --with trimesh --with embreex geo/cabin.py"""
import base64, gzip, json, re
from pathlib import Path
import numpy as np, trimesh
from trimesh.ray.ray_pyembree import RayMeshIntersector
KIT = Path(__file__).parents[2]/'Brick Kits/library/bob-cabin-lego/v3-fit-065/Model.html'
OUT = Path(__file__).parent.parent/'assets'
d = json.loads(re.search(r'<script id="data" type="application/json">(.*?)</script>', KIT.read_text(), re.S).group(1))
S = {k: (np.frombuffer(base64.b64decode(v), '<f4').reshape(-1, 3), np.frombuffer(base64.b64decode(f), '<u4').reshape(-1, 3)) for k, (v, f) in d['shapes'].items()}
SKIP = 'Baseplate-28x28'
items = [i for i in d['items'] if i[0] != SKIP]
V, F, C, n = [], [], [], 0
for k, m, paint, step, role in items:
    if k == 'Tree-Spruce': continue
    v, f = S[k]; M = np.array(m).reshape(4, 4).T; w = v@M[:3, :3].T+M[:3, 3]
    if role == 'supports' and w[:, 2].max() > 51: continue          # roof frames fill the upper room; without them it can be walked in
    V.append(w); F.append(f+n); n += len(w); C += [paint[0]]*len(f)
V, F, C = np.concatenate(V), np.concatenate(F), np.array(C)
mesh = trimesh.Trimesh(V, F, process=False); ray = RayMeshIntersector(mesh)
a, b, c = V[F[:, 0]], V[F[:, 1]], V[F[:, 2]]; N = np.cross(b-a, c-a); L = np.linalg.norm(N, axis=1); good = L > 1e-7; N /= np.maximum(L, 1e-9)[:, None]
i = np.arange(38)+.5; ph = np.pi*(1+5**.5)*i; z = 1-1.75*i/38; s = np.sqrt(1-z*z)
eyes = [np.array([112, 100, 60])+600*np.array([np.cos(p)*q, np.sin(p)*q, zz]) for p, q, zz in zip(ph, s, z)]
eyes = [np.array([e[0], e[1], max(e[2], 3)]) for e in eyes]
eyes += [np.array(e, float) for e in ((60, 100, 62), (110, 110, 62), (150, 100, 62), (70, 60, 70), (140, 60, 70), (110, 70, 120), (60, 70, 125), (150, 70, 125),
         (20, 81, 20), (50, 81, 14), (90, 81, 20), (-60, 81, 20), (50, 160, 22), (120, 160, 26), (20, 150, 60), (100, 155, 62), (10, 60, 62))]
eyes += [np.array((x, y, zz), float) for x in (65, 100, 135, 165, 200) for y in (50, 80, 110, 130) for zz in (60, 78, 100)]
seen = np.zeros(len(F), bool); wide = np.maximum(np.linalg.norm(b-a, axis=1), np.maximum(np.linalg.norm(c-b, axis=1), np.linalg.norm(a-c, axis=1))) > 5; pts = [(a+b+c)/3, a*.8+b*.1+c*.1, a*.1+b*.8+c*.1, a*.1+b*.1+c*.8]
for e in eyes:
    for j, p in enumerate(pts):
        t = e-p; dist = np.linalg.norm(t, axis=1); t /= dist[:, None]
        todo = np.nonzero(~seen & good & (wide | (j == 0)) & ((t*N).sum(1) > .01))[0]
        if not len(todo): continue
        o = p[todo]+N[todo]*.03
        hit = ray.intersects_first(o, t[todo])
        clear = hit < 0
        far = np.nonzero(~clear)[0]                               # blocked only by something behind the eye is still clear
        if len(far) and dist[todo][far].max() < 400:
            h = V[F[hit[far]]].mean(1); clear[far] = np.linalg.norm(h-o[far], axis=1) > dist[todo][far]+4
        seen[todo[clear]] = True
print('triangles', len(F), 'kept', seen.sum())
keep = np.nonzero(seen)[0]
colors = sorted(set(C)|{p[3] for p in d['snow']['pieces']}); ci = {c: i for i, c in enumerate(colors)}
def pack(v, f):
    q = np.round(v*100).astype(int); u, inv = np.unique(q, axis=0, return_inverse=True); g = inv.reshape(-1)[f]
    g = g[(g[:, 0] != g[:, 1]) & (g[:, 1] != g[:, 2]) & (g[:, 0] != g[:, 2])]
    return u.astype('<i2'), g.astype('<u4')
blob = b''; index = {}
def add(name, v, f):
    global blob
    u, g = pack(v, f); used = np.unique(g); remap = np.zeros(len(u), 'u4'); remap[used] = np.arange(len(used)); u, g = u[used], remap[g]
    g = g.astype('<u2') if len(u) < 65536 else g.astype('<u4')
    index[name] = [len(blob), len(u), 0, len(g), g.itemsize]; blob += u.tobytes(); blob += b'\0'*(-len(blob) % 4); index[name][2] = len(blob); blob += g.tobytes(); blob += b'\0'*(-len(blob) % 4)
shell = {}
for col in sorted(set(C[keep])):
    f = F[keep[C[keep] == col]]; add('shell'+col, V, f); shell[col] = 'shell'+col
for k, (v, f) in S.items():
    if k != SKIP: add(k, v, f)
head = {'index': index, 'shell': shell, 'items': [[k, [round(x, 3) for x in m], p[0], s, r] for k, m, p, s, r in items],
        'door': d['door'], 'snow': d['snow'], 'chapters': d['chapters'], 'steps': [[x['step'], x['title'], x['pieces']] for x in d['cards']]}
h = json.dumps(head, separators=(',', ':')).encode(); h += b' '*(-len(h) % 4)
data = gzip.compress(len(h).to_bytes(4, 'little')+h+blob, 9); OUT.mkdir(exist_ok=True); (OUT/'cabin.bin').write_bytes(data); print('cabin.bin', len(data)//1024, 'KB')
