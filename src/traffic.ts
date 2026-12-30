import * as THREE from "three";
import { Build } from "./build";
import { person } from "./figure";
import { campSled } from "./icefishers";
import { merge } from "./kit";
import { plastic } from "./light";
import { type Look, RIVALS, SKINS, STANDING, SWATCHES } from "./rider";
import { around } from "./spots";
import { isStunt } from "./stunts";
import { clamp, damp, lerp, rng, smooth, wrapAngle } from "./util";
import { edge, farHeight, height, type World } from "./world";

type Spot = { x: number; z: number };
/** Somebody the traffic can see and must not run into. With `y` it does not stop for a rider who is up in the air. */
export type Observer = Spot & { y?: number };

const SPACING = 2;
const FADE = [2200, 2700] as const, GLOW = [4800, 6400] as const;
const CLEAR = 280;
const POOL = 400;
const FLIGHT = { speed: 90, out: 8000, unseen: 6500, ice: 450, hills: 200 };

const DARK = 0x1b1d22, STEEL = 0x8b929b, GLASS = 0x24384c, WHITE = 0xeeeeea, HEAD = 0xffeec8, TAIL = 0xb81c14, FLIP = new THREE.Matrix4();

export interface Lane { x: Float32Array; z: Float32Array; n: number; length: number; /** Fastest speed for the bends, with room to brake for them. */ limit: Float32Array; /** From the middle of the road to the middle of the lane, and how far a sled weaves either side of the middle. */ off: number; weave: number; /** Metres along at which an out-and-back lane turns round. */ tips: number[] }

const reach = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.z - b.z);
const measure = (p: Spot[]) => p.reduce((s, q, i) => s + (i ? reach(q, p[i - 1]) : 0), 0);

function even(line: Spot[], closed: boolean): Spot[] {
  const p = closed ? [...line, line[0]] : line, total = measure(p), n = Math.max(2, Math.round(total / SPACING)), out: Spot[] = [];
  for (let i = 0, j = 0, from = 0; i < (closed ? n : n + 1); i++) {
    const s = (i / n) * total;
    let d = reach(p[j], p[j + 1]);
    while (from + d < s && j < p.length - 2) { from += d; j++; d = reach(p[j], p[j + 1]); }
    const u = d ? Math.min(1, (s - from) / d) : 0;
    out.push({ x: lerp(p[j].x, p[j + 1].x, u), z: lerp(p[j].z, p[j + 1].z, u) });
  }
  return out;
}
function soften(p: Spot[], closed: boolean, times: number): Spot[] {
  for (; times > 0; times--) p = p.map((q, i) => {
    if (!closed && (i === 0 || i === p.length - 1)) return q;
    const a = p[(i + p.length - 1) % p.length], b = p[(i + 1) % p.length];
    return { x: (a.x + 2 * q.x + b.x) / 4, z: (a.z + 2 * q.z + b.z) / 4 };
  });
  return p;
}
const beside = (p: Spot[], off: number, closed: boolean) => p.map((q, i) => {
  const a = closed ? p[(i + p.length - 1) % p.length] : p[Math.max(0, i - 1)], b = closed ? p[(i + 1) % p.length] : p[Math.min(p.length - 1, i + 1)], l = reach(a, b) || 1;
  return { x: q.x - ((b.z - a.z) / l) * off, z: q.z + ((b.x - a.x) / l) * off };
});
function turn(a: Spot, b: Spot, wide: number): Spot[] {
  const l = reach(a, b) || 1, rx = (a.x - b.x) / l, rz = (a.z - b.z) / l, out: Spot[] = [];
  for (let i = 1; i < 16; i++) {
    const t = i / 16, u = 1 - t, side = 3 * u * u * t * wide - 3 * u * t * t * wide, on = 3 * u * t * wide * 1.6, k = u * u * u + 3 * u * u * t;
    out.push({ x: lerp(b.x, a.x, k) + rx * side + rz * on, z: lerp(b.z, a.z, k) + rz * side - rx * on });
  }
  return out;
}
function trimEnd(w: World, p: Spot[]): Spot[] {
  let best = 0, least = Infinity;
  for (let k = 0; k <= 100 && k < p.length / 4; k += 5) {
    const e = p[p.length - 1 - k], q = p[p.length - 4 - k], l = reach(e, q) || 1, x = e.x + ((e.x - q.x) / l) * 9, z = e.z + ((e.z - q.z) / l) * 9, y = height(w, e.x, e.z);
    const score = around(w, x, z, 11).length * 4 + Math.abs(height(w, x + 9, z) - y) + Math.abs(height(w, x - 9, z) - y) + Math.abs(height(w, x, z + 9) - y) + Math.abs(height(w, x, z - 9) - y) + k * 0.02;
    if (score < least) { least = score; best = k; }
  }
  return p.slice(0, p.length - best);
}
function lay(w: World, line: Spot[], closed: boolean, off: number, weave: number, grip: number): Lane {
  let mid = soften(even(line, closed), closed, 3), path: Spot[], far = 0;
  if (closed) path = beside(mid, off, true);
  else {
    mid = trimEnd(w, trimEnd(w, mid).reverse()).reverse();
    const wide = weave ? 7 : 11, out = beside(mid, off, false), back = beside([...mid].reverse(), off, false), first = turn(out[out.length - 1], back[0], wide), last = turn(back[back.length - 1], out[0], wide);
    path = [...out, ...first, ...back, ...last]; far = (out.length + first.length / 2) / path.length;
  }
  path = soften(even(path, true), true, 4);
  for (let i = 0; i < 4; i++) path = soften(path.map(q => { for (const k of around(w, q.x, q.z, 2.4)) { const t = { x: w.trees.x[k], z: w.trees.z[k] }, d = reach(q, t) || 1; q = { x: t.x + ((q.x - t.x) / d) * 2.6, z: t.z + ((q.z - t.z) / d) * 2.6 }; } return q; }), true, 1);
  path = even(path, true);
  const n = path.length, length = n * SPACING, limit = new Float32Array(n), at = (i: number) => path[(i + n) % n];
  for (let i = 0; i < n; i++) {
    const a = at(i - 3), b = at(i), c = at(i + 3), bend = Math.abs(wrapAngle(Math.atan2(c.x - b.x, c.z - b.z) - Math.atan2(b.x - a.x, b.z - a.z))) / (reach(a, b) + reach(b, c)) * 2;
    limit[i] = Math.min(40, Math.sqrt(grip / Math.max(bend, 1e-4)));
  }
  for (let i = 2 * n - 1; i >= 0; i--) limit[i % n] = Math.min(limit[i % n], Math.sqrt(limit[(i + 1) % n] ** 2 + 2 * 2.5 * SPACING));
  return { x: Float32Array.from(path, q => q.x), z: Float32Array.from(path, q => q.z), n, length, limit, off, weave, tips: closed ? [] : [far * length, length - 8] };
}

const south = (line: World["roads"][number]["line"]): Spot[] => line.map(([x, n]) => ({ x, z: -n }));
function chain(lines: Spot[][]): Spot[] {
  let out = [...lines[0]];
  for (const next of lines.slice(1)) {
    const ends = (q: Spot) => Math.min(reach(q, next[0]), reach(q, next[next.length - 1]));
    if (ends(out[0]) < ends(out[out.length - 1])) out.reverse();
    const e = out[out.length - 1];
    out = [...out, ...(reach(e, next[0]) <= reach(e, next[next.length - 1]) ? next : [...next].reverse()).slice(1)];
  }
  return out;
}
function inside(w: World, line: Spot[]): Spot[] {
  let best: Spot[] = [], run: Spot[] = [];
  const mx = w.cols * w.cell, mz = w.rows * w.cell;
  for (const q of even(line, false)) {
    if (q.x > w.x0 + 24 && q.x < w.x0 + mx - 24 && q.z > w.z0 + 24 && q.z < w.z0 + mz - 24 && (run.length < 6 || Math.abs(height(w, q.x, q.z) - height(w, run[run.length - 6].x, run[run.length - 6].z)) < 6 * SPACING * 0.4)) run.push(q); else run = [];
    if (run.length > best.length) best = run;
  }
  return best;
}
/** The middle of Steamboat Lake, or null on a map from where it cannot be seen. */
export function lake(w: World): Spot | null {
  let n = 0, x = 0, z = 0;
  for (let a = -6000; a <= 6000; a += 100) for (let b = -6000; b <= 6000; b += 100) if (farHeight(w, a, b) === w.iceY) { n++; x += a; z += b; }
  return n > 100 ? { x: x / n, z: z / n } : null;
}

interface Route { name: string; lane: Lane; count: number }
export function routes(w: World): { cars: Route[]; sleds: Route[] } {
  const cars: Route[] = [], sleds: Route[] = [], named = (n: string) => w.roads.find(r => r.name === n);
  const loop = named("County roads 62 and 129");
  if (loop) {
    const line = south(loop.line); if (reach(line[0], line[line.length - 1]) < 1) line.pop();
    cars.push({ name: "county loop, clockwise", lane: lay(w, line, true, 2.3, 0, 3), count: 7 }, { name: "county loop, counter-clockwise", lane: lay(w, [...line].reverse(), true, 2.3, 0, 3), count: 7 });
    const trail = (name: string, parts: string[], off: number, weave: number, count: number, skip = 0) => {
      const found = parts.map(named).filter(r => !!r); if (found.length === parts.length) sleds.push({ name, count, lane: lay(w, even(chain(found.map(r => south(r.line))), false).slice(skip), false, off, weave, 5) });
    };
    trail("Sand Mountain", ["US Forest Service Road 42", "Meaden Peak Road", "Mill Creek", "Sand Mountain"], 1.4, 1.9, 5, 20);
    trail("Aspen Bowl", ["Aspen Bowl"], 1.3, 1.6, 1, 50);
    trail("Middle Deep Creek", ["Middle Deep Creek Road"], 1.1, 1.1, 2);
    return { cars, sleds };
  }
  const pieces = w.roads.filter(r => /\b(road|drive)\b/i.test(r.name) && (!r.kind || r.kind === "road")).map(r => ({ name: r.name, line: south(r.line) }));
  for (let i = 0; i < pieces.length; i++) for (let j = i + 1; j < pieces.length; j++) {
    const a = pieces[i], b = pieces[j], ends = [a.line[0], a.line[a.line.length - 1]].flatMap(p => [reach(p, b.line[0]), reach(p, b.line[b.line.length - 1])]);
    if (a.name === b.name && Math.min(...ends) < 8) { a.line = chain([a.line, b.line]); pieces.splice(j, 1); j = i; }
  }
  for (const { name, line } of pieces.map(p => ({ ...p, line: inside(w, p.line) })).filter(p => p.line.length * SPACING > 900).sort((a, b) => b.line.length - a.line.length).slice(0, 3))
    cars.push({ name, lane: lay(w, line, false, 1.8, 0, 3), count: line.length * SPACING > 3000 ? 2 : 1 });
  if (!w.track.open && !isStunt(w.level.id)) {
    const t = w.track, line = Array.from(t.x, (x, i) => ({ x, z: t.z[i] })), lane = lay(w, line, true, 2, 3, 5);
    sleds.push({ name: "the lap", lane, count: Math.round(clamp(lane.length / 5000, 2, 8)) });
  }
  return { cars, sleds };
}

interface Mover { lane: Lane; sled: boolean; group: THREE.Group; body: THREE.Group; stop: THREE.Mesh; pool: THREE.Mesh; cruise: number; phase: number; s: number; speed: number; side: number; dodge: boolean; held: number; rest: number; yaw: number; lean: number; up: number; at: THREE.Vector3 }

const wheel = () => new Build().round(0, -0.17, 0, 0.58, 0.58, 0.34, 12, DARK).round(0, -0.2, 0, 0.3, 0.3, 0.4, 8, STEEL).geometry();
const KINDS = ["wagon", "pickup", "camper", "offroader"] as const;
function car(kind: (typeof KINDS)[number], hull: number, load: number) {
  const b = new Build();
  b.box(0, 0.5, 0, 2.5, 0.68, 5.6, hull).box(0, 0.42, -2.86, 2.4, 0.3, 0.24, DARK).box(0, 0.42, 2.86, 2.4, 0.3, 0.24, DARK);
  for (const x of [-1, 1]) for (const z of [-1.8, 1.8]) b.box(x * 1.14, 0.5, z, 0.32, 0.78, 1.5, DARK);
  b.box(0, 0.76, -2.84, 1.05, 0.28, 0.1, STEEL).box(0, 0.6, 2.84, 0.66, 0.2, 0.08, WHITE);
  const cabin = (z0: number, z1: number, top: number, roof: number, slope: number) => {
    b.wedge(z0 - slope, z0 + 0.02, 1.08, 1.08, 1.18, 1.2, top, GLASS).box(0, 1.18, (z0 + z1) / 2, 2.16, top - 1.18, z1 - z0, GLASS);
    for (const x of [-1, 1]) for (const z of [z0 + 0.12, (z0 + z1) / 2, z1 - 0.08]) b.box(x * 1.06, 1.18, z, 0.14, top - 1.18, 0.2, hull);
    b.box(0, top, (z0 + z1) / 2, 2.3, 0.2, z1 - z0 + 0.16, roof, true);
    for (const x of [-1, 1]) b.box(x * 1.36, 1.2, z0 - slope * 0.4, 0.28, 0.24, 0.16, DARK);
  };
  const hood = () => { for (const x of [-0.8, 0, 0.8]) for (const z of [-2.35, -1.75]) b.stud(x, 1.18, z, hull); };
  if (kind === "wagon") {
    hood(); cabin(-0.75, 2.65, 1.95, hull, 0.7);
    for (const z of [0, 1.9]) b.box(0, 2.3, z, 2.1, 0.1, 0.12, DARK);
    for (const [x, c] of [[-0.6, load], [-0.35, load], [0.35, WHITE], [0.6, WHITE]]) b.box(x, 2.4, 0.9, 0.16, 0.08, 3.3, c);
  } else if (kind === "pickup") {
    hood(); cabin(-0.85, 0.65, 2, hull, 0.65);
    for (const x of [-1, 1]) b.box(x * 1.16, 1.18, 1.75, 0.18, 0.4, 2.1, hull);
    b.box(0, 1.18, 2.72, 2.5, 0.4, 0.18, hull);
    for (const [x, y] of [[-0.6, 1.18], [0, 1.18], [0.6, 1.18], [-0.3, 1.66], [0.3, 1.66]]) b.box(x, y, 1.75, 0.5, 0.46, 1.8, load);
  } else if (kind === "camper") {
    b.box(0, 1.18, 0.25, 2.42, 0.3, 5.1, WHITE); cabin(-2, 2.75, 2.35, WHITE, 0.55);
    b.box(0, 2.55, 0.9, 1.5, 0.34, 1.6, load, true);
  } else {
    hood(); cabin(-0.95, 2.6, 2.12, load, 0.25);
    b.round(0, 0.95, 2.82, 0.5, 0.5, 0.3, 12, DARK).box(0, 0.6, -3.02, 1.2, 0.5, 0.12, DARK);
  }
  const rim = wheel(), on = (x: number, z: number) => ({ g: rim, m: new THREE.Matrix4().makeRotationZ(Math.PI / 2).setPosition(x, 0.58, z), color: null });
  return merge([{ g: b.geometry(), m: FLIP, color: null }, on(-1.18, -1.8), on(1.18, -1.8), on(-1.18, 1.8), on(1.18, 1.8)]);
}
function plane() {
  const RED = 0xc4161f, b = new Build();
  b.box(0, 0.6, -1.2, 1.9, 2.1, 5.6, WHITE).box(0, 1.1, -1.2, 1.96, 0.5, 5.62, RED).wedge(1.6, 7.6, 0.95, 0.22, 1.5, 2.7, 2.2, WHITE);
  b.box(0, 0.8, -4.5, 1.6, 1.5, 1.1, RED).box(0, 2, -2.4, 1.98, 0.62, 2.6, GLASS).box(0, 2.7, -1.4, 18, 0.26, 2.5, WHITE, false);
  for (const x of [-1, 1]) {
    b.box(x * 7.93, 2.69, -1.4, 2.2, 0.29, 2.52, RED).bar([x * 0.9, 0.8, -1.3], [x * 4.6, 2.7, -1.4], 0.16, 0.3, STEEL).bar([x * 0.8, 0.7, -2], [x * 1.3, -0.5, -2], 0.18, 0.2, STEEL).box(x * 1.3, -0.65, -2, 0.5, 0.15, 3.4, DARK);
    for (let i = 0; i < 9; i++) for (const z of [-2.1, -0.8]) b.stud(x * (1.2 + i * 0.85), 2.96, z, i > 6 ? RED : WHITE);
  }
  return b.box(0, 2, 7, 6, 0.18, 1.5, WHITE).wedge(6, 7.9, 0.12, 0.12, 2.1, 2.5, 4.6, RED).box(0, 2.1, 7.6, 0.24, 2.5, 0.7, RED).geometry();
}

const ACROSS = 7, AHEAD = [-7, -4.6, -2.8, 2.6, 5, 8, 11.5, 16, 22, 29, 38];
const SHEET = AHEAD.flatMap(f => Array.from({ length: ACROSS }, (_, i) => [((i / (ACROSS - 1)) * 2 - 1) * (2.6 + Math.max(0, f) * 0.17), f] as const));

export class Traffic {
  readonly group = new THREE.Group();
  readonly movers: Mover[] = [];
  /** The aircraft, in the air only now and then, and the seconds until the next pass. */
  readonly aircraft = new THREE.Group(); wait = 0;
  private lake: Spot | null; private fresh = true; private clock = 0; private course = { x: 0, z: 0 }; private prop?: THREE.Mesh; private strobe?: THREE.Points;
  private paint = plastic(); private lamp = new THREE.MeshBasicMaterial({ vertexColors: true }); private brake = new THREE.MeshBasicMaterial({ color: new THREE.Color(7, 0.35, 0.2) });
  private far = new THREE.ShaderMaterial({ uniforms: { power: { value: 1 }, size: { value: 2 } }, vertexShader: `attribute vec3 color; varying vec3 c; uniform float size; void main(){ c = color; vec4 p = modelViewMatrix*vec4(position,1.); float s = 1.-smoothstep(${GLOW[0]}.,${GLOW[1]}.,length(p.xyz)); gl_PointSize = size*s; gl_Position = s > 0. ? projectionMatrix*p : vec4(2.,2.,2.,1.); }`, fragmentShader: "varying vec3 c; uniform float power; void main(){ gl_FragColor = vec4(c*power,1.); }" });
  private snow = new THREE.ShaderMaterial({ uniforms: { night: { value: 0 } }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    vertexShader: "attribute vec2 lay; varying vec2 v; void main(){ v = lay; vec3 p = position; p.y += .1+distance(p,cameraPosition)*.0035; gl_Position = projectionMatrix*viewMatrix*vec4(p,1.); }",
    fragmentShader: "uniform float night; varying vec2 v; void main(){ float d = v.y-2.6, w = .9+max(d,0.)*.13, a = (v.x-.8)/w, b = (v.x+.8)/w; float beam = (exp(-a*a)+exp(-b*b))*smoothstep(0.,4.,d)*exp(-max(d,0.)/12.)*(1.-smoothstep(28.,35.,d)); float back = exp(-v.x*v.x*.5)*smoothstep(-6.8,-4.,v.y)*(1.-smoothstep(-3.4,-2.8,v.y)); gl_FragColor = vec4((vec3(1.,.84,.56)*beam*.75+vec3(.5,.03,.02)*back)*night,1.); }" });

  constructor(private w: World, private random: () => number = Math.random) {
    this.group.name = "traffic";
    const dice = rng(6283), pick = <T>(a: readonly T[]) => a[Math.floor(dice() * a.length)], hue = () => pick(SWATCHES)[1], all = routes(w); let n = 0;
    const sheet = () => { const g = new THREE.BufferGeometry(), index: number[] = []; g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(SHEET.length * 3), 3)); g.setAttribute("lay", new THREE.Float32BufferAttribute(SHEET.flat(), 2)); for (let j = 0; j + 1 < AHEAD.length; j++) for (let i = 0; i + 1 < ACROSS; i++) { const o = j * ACROSS + i; index.push(o, o + ACROSS, o + 1, o + 1, o + ACROSS, o + ACROSS + 1); } g.setIndex(index); return g; };
    const add = (route: Route, sled: boolean, solid: THREE.BufferGeometry, lights: Build, red: Build, dots: number[][], cruise: number) => {
      const group = new THREE.Group(), body = new THREE.Group(), hull = new THREE.Mesh(solid, this.paint), stop = new THREE.Mesh(red.geometry(), this.brake), pool = new THREE.Mesh(sheet(), this.snow);
      hull.castShadow = true; pool.frustumCulled = false; pool.renderOrder = 1; body.add(hull, new THREE.Mesh(lights.geometry(), this.lamp), stop); group.add(body, this.dots(dots), pool);
      group.name = `${sled ? "snowmobiler" : "car"} ${++n}`; group.userData = { route: route.name, speed: 0 }; group.rotation.order = "YXZ"; this.group.add(group);
      this.movers.push({ lane: route.lane, sled, group, body, stop, pool, cruise, phase: dice() * 100, s: 0, speed: 0, side: 0, dodge: false, held: 0, rest: 0, yaw: 0, lean: 0, up: 0, at: group.position });
    };
    let k = 0;
    for (const route of all.cars) for (let i = 0; i < route.count; i++, k++) {
      const lights = new Build(), red = new Build().box(0, 1.24, 2.86, 0.7, 0.12, 0.1, 0xffffff);
      for (const x of [-0.92, 0.92]) { lights.box(x, 0.78, -2.88, 0.46, 0.32, 0.14, HEAD).box(x * 1.1, 0.74, 2.84, 0.32, 0.36, 0.12, TAIL); red.box(x * 1.1, 0.72, 2.88, 0.36, 0.4, 0.12, 0xffffff); }
      add(route, false, car(KINDS[k % KINDS.length], SWATCHES[(k * 5) % 11][1], SWATCHES[(k * 5 + 10 - (k % 3) * 4) % 11][1]), lights, red, [[-0.92, 0.94, -3.02, HEAD], [0.92, 0.94, -3.02, HEAD], [-1, 0.92, 2.98, TAIL], [1, 0.92, 2.98, TAIL]], (route.count > 5 ? 17 : 13) + dice() * 3);
    }
    const size = w.level.route ? STANDING : 1;
    for (const route of all.sleds) for (let i = 0; i < route.count; i++) {
      const coat = hue(), look: Look = { ...RIVALS[0].look, figure: "classic", hat: "helmet", face: "goggles", outfit: pick(["jacket", "racer", "snowsuit", "puffer"] as const), extra: pick(["none", "backpack", "scarf"] as const), coat, hatColor: hue(), legs: pick([DARK, 0x2b3a55, coat]), accent: hue(), skin: pick(SKINS)[1] };
      const solid = merge([{ g: campSled(hue(), hue()), m: FLIP, color: null }, { g: person(look, "ride"), m: new THREE.Matrix4().makeTranslation(0, 0.38, 0.7), color: null }]).scale(size, size, size);
      add(route, true, solid, new Build().at(0, 0, 0, 0, size).box(0, 0.95, -2.5, 1.18, 0.22, 0.2, HEAD).box(0, 0.72, 2.5, 0.9, 0.16, 0.2, TAIL), new Build().at(0, 0, 0, 0, size).box(0, 0.7, 2.54, 0.96, 0.2, 0.2, 0xffffff), [[0, 1.06 * size, -2.66 * size, HEAD], [0, 0.8 * size, 2.66 * size, TAIL]], 12 + dice() * 4);
    }
    this.lake = lake(w);
    if (this.lake) {
      this.prop = new THREE.Mesh(new Build().box(0, -1.5, 0, 0.26, 3, 0.1, DARK).geometry(), this.paint); this.prop.position.set(0, 1.55, -5.2);
      this.strobe = this.dots([[-9.2, 2.9, -1.4, 0xffffff], [9.2, 2.9, -1.4, 0xffffff], [0, 0.4, -1, 0xff3020]]);
      this.aircraft.add(new THREE.Mesh(plane(), this.paint), this.prop, this.strobe, this.dots([[-9.1, 2.8, -2.4, 0xff2010], [9.1, 2.8, -2.4, 0x18ff50], [0, 2.4, 8.2, 0xffffff], [-3, 2.6, -2.8, HEAD]]));
      this.aircraft.name = "aircraft"; this.aircraft.visible = false; this.aircraft.userData = { route: "over Steamboat Lake", speed: 0 }; this.group.add(this.aircraft);
    }
    this.reset();
  }
  private dots(at: number[][]) {
    const g = new THREE.BufferGeometry(), c = new THREE.Color();
    g.setAttribute("position", new THREE.Float32BufferAttribute(at.flatMap(p => p.slice(0, 3)), 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(at.flatMap(p => c.set(p[3]).toArray()), 3));
    return new THREE.Points(g, this.far);
  }

  /** Deal everybody out again. The next `update` moves whoever would then stand in front of a rider. */
  reset() {
    const met = new Map<Lane, number>();
    for (const m of this.movers) {
      const i = met.get(m.lane) ?? 0, of = this.movers.filter(o => o.lane === m.lane).length; met.set(m.lane, i + 1);
      m.s = ((i + this.random() * 0.6) / of) * m.lane.length; m.speed = Math.min(m.cruise, this.limit(m)); m.side = m.held = m.rest = m.lean = m.up = 0; m.dodge = false; this.pose(m, 0);
    }
    this.fresh = true; this.aircraft.visible = false; this.wait = 150 + this.random() * 150;
  }

  update(dt: number, observers: readonly Observer[], night: number) {
    dt = clamp(dt, 0, 0.25); this.clock += dt;
    if (this.fresh) { this.fresh = false; this.makeRoom(observers); }
    this.lamp.color.setScalar(3 + 6 * night); this.far.uniforms.power.value = 1.5 + 5 * night; this.far.uniforms.size.value = 1.6 + 1.6 * night; this.snow.uniforms.night.value = night;
    for (const m of this.movers) {
      this.drive(m, dt, observers); this.pose(m, dt);
      const d = observers.reduce((a, o) => Math.min(a, reach(o, m.at)), Infinity), size = 1 - smooth(...FADE, d);
      m.body.visible = size > 0.01; m.body.scale.setScalar(Math.max(size, 0.01)); m.pool.visible = night > 0.05 && d < POOL; if (m.pool.visible) this.shine(m);
    }
    if (this.lake) this.fly(dt, observers, this.lake);
  }

  private limit(m: Mover) { return m.lane.limit[Math.floor(m.s / SPACING) % m.lane.n]; }
  private spot(m: Mover, ahead: number, side: number): Spot {
    const { x, z, n } = m.lane, f = (m.s + ahead) / SPACING, k = Math.floor(f), i = ((k % n) + n) % n, j = (i + 1) % n, u = f - k, dx = x[j] - x[i], dz = z[j] - z[i], l = Math.hypot(dx, dz) || 1;
    return { x: x[i] + dx * u - (dz / l) * side, z: z[i] + dz * u + (dx / l) * side };
  }
  private weave(m: Mover, ahead: number, calm: number) {
    if (!m.sled) return m.side;
    const round = (2 * Math.PI) / m.lane.length, swing = (every: number) => Math.sin(Math.round(1 / (round * every)) * round * (m.s + ahead) + m.phase * every);
    return m.side + calm * (m.lane.weave * (0.6 * swing(11) + 0.4 * swing(7)) - m.lane.off);
  }
  private blocked(m: Mover, side: number, observers: readonly Observer[]) {
    const close = observers.filter(o => reach(o, m.at) < 75 && (o.y === undefined || o.y < m.at.y + 5));
    if (close.length) for (let d = 2; d < 60; d += 3) { const p = this.spot(m, d, side); if (close.some(o => reach(o, p) < 3.4)) return d; }
    return Infinity;
  }
  private makeRoom(observers: readonly Observer[]) {
    for (const m of this.movers) {
      const bad = () => { const p = this.spot(m, 0, 0); return observers.some(o => reach(o, p) < CLEAR) || this.movers.some(o => o !== m && o.lane === m.lane && Math.abs(wrap(o.s - m.s, m.lane.length)) < 60); };
      for (let i = 0; i < m.lane.n / 10 && bad(); i++) m.s = (m.s + 20) % m.lane.length;
      m.speed = Math.min(m.cruise, this.limit(m)); m.up = 0; this.pose(m, 0);
    }
  }
  private drive(m: Mover, dt: number, observers: readonly Observer[]) {
    const { length, tips, off } = m.lane, over = m.dodge ? -2 * off - 0.6 : 0; let want = Math.min(m.cruise, this.limit(m));
    for (const o of this.movers) if (o !== m && o.lane === m.lane) { const gap = (o.s - m.s + length) % length; if (gap < 90) want = Math.min(want, Math.sqrt(o.speed ** 2 + 6 * Math.max(0, gap - 11))); }
    const crowd = m.sled ? [...observers, ...this.movers.filter(o => !o.sled && reach(o.at, m.at) < 90).flatMap(o => [o.at, this.spot(o, 12, 0), this.spot(o, 24, 0)])] : observers;
    const d = this.blocked(m, over, crowd), stopped = Math.sqrt(8 * Math.max(0, d - 11));
    for (const o of observers) { const r = reach(o, m.at); if (r < 60 && (o.x - m.at.x) * Math.sin(m.yaw) - (o.z - m.at.z) * Math.cos(m.yaw) > 0) want = Math.min(want, 8 + r * 0.2); }
    want = Math.min(want, stopped); if (m.rest > 0) { m.rest -= dt; want = 0; }
    m.held = stopped < 1 && m.speed < 1 ? m.held + dt : 0;
    if (m.held > (m.sled ? 1 : 6) && !this.movers.some(o => o !== m && reach(o.at, m.at) < 140 && Math.cos(o.yaw - m.yaw) < 0)) { m.dodge = !m.dodge; m.held = 0; }
    else if (m.dodge && observers.every(o => reach(o, m.at) > 14) && this.blocked(m, 0, crowd) > 40) m.dodge = false;
    if (m.dodge) want = Math.min(want, 5);
    m.stop.visible = want < m.speed - 0.4 || m.speed < 0.3;
    m.speed = Math.max(0, m.speed + clamp(want - m.speed, -7 * dt, 2.2 * dt));
    m.side += clamp((m.dodge ? -2 * off - 0.6 : 0) - m.side, -0.5 * m.speed * dt, 0.5 * m.speed * dt);
    const next = m.s + m.speed * dt; if (tips.some(t => m.s < t && next >= t)) m.rest = 30 + this.random() * 90;
    m.s = next % length; m.group.userData.speed = m.speed;
  }
  private pose(m: Mover, dt: number) {
    const { w } = this; let calm = 1;
    if (m.sled) for (const o of this.movers) if (o !== m) calm = Math.min(calm, smooth(32, 75, reach(o.at, m.at)));
    const a = this.spot(m, 1.8, this.weave(m, 1.8, calm)), b = this.spot(m, -1.8, this.weave(m, -1.8, calm)), l = reach(a, b) || 1, fx = (a.x - b.x) / l, fz = (a.z - b.z) / l, x = (a.x + b.x) / 2, z = (a.z + b.z) / 2;
    const ha = height(w, a.x, a.z), hb = height(w, b.x, b.z), level = Math.max((ha + hb) / 2, height(w, x, z) - 0.15) + 0.05, yaw = Math.atan2(fx, -fz);
    const turned = dt && wrapAngle(yaw - m.yaw) / dt, first = !dt; let y = level;
    if (m.sled && !first) { m.up -= 14 * dt; y = m.at.y + m.up * dt; if (y <= level) { m.up = clamp((level - m.at.y) / dt, -12, 9); y = level; } }
    m.lean = first || !m.sled ? 0 : m.lean + (clamp(turned * m.speed * 0.025, -0.3, 0.3) - m.lean) * damp(6, dt);
    const pitch = Math.atan2(ha - hb, l), ease = first || y <= level ? 1 : damp(3, dt);
    m.yaw = yaw; m.at.set(x, y, z); m.group.rotation.set(m.group.rotation.x + (pitch - m.group.rotation.x) * ease, -yaw, Math.atan2(height(w, x - fz * 1.1, z + fx * 1.1) - height(w, x + fz * 1.1, z - fx * 1.1), 2.2) - m.lean);
  }
  private shine(m: Mover) {
    const p = m.pool.geometry.attributes.position, sin = Math.sin(m.yaw), cos = Math.cos(m.yaw);
    SHEET.forEach(([r, f], i) => { const x = m.at.x + sin * f + cos * r, z = m.at.z - cos * f + sin * r; p.setXYZ(i, x, height(this.w, x, z), z); }); p.needsUpdate = true;
  }

  private fly(dt: number, observers: readonly Observer[], over: Spot) {
    const { aircraft: a, course: c } = this;
    if (!a.visible) { if ((this.wait -= dt) > 0) return; if (!this.takeOff(observers, over)) { this.wait = 30; return; } }
    a.position.x += c.x * FLIGHT.speed * dt; a.position.z += c.z * FLIGHT.speed * dt;
    this.prop!.rotation.z += dt * 37; this.strobe!.visible = this.clock % 1.3 < 0.12;
    if ((a.position.x - over.x) * c.x + (a.position.z - over.z) * c.z > 0 && observers.every(o => reach(o, a.position) > FLIGHT.unseen)) { a.visible = false; a.userData.speed = 0; this.wait = 300 + this.random() * 300; }
  }
  private takeOff(observers: readonly Observer[], over: Spot) {
    let least = Infinity;
    for (let i = 0; i < 6; i++) {
      const yaw = this.random() * Math.PI * 2, x = Math.sin(yaw), z = -Math.cos(yaw), aside = (this.random() - 0.5) * 900, from = { x: over.x - x * FLIGHT.out - z * aside, z: over.z - z * FLIGHT.out + x * aside };
      if (observers.some(o => reach(o, from) < FLIGHT.unseen)) continue;
      let hills = -Infinity; for (let d = 0; d < 20000; d += 150) hills = Math.max(hills, this.land(from.x + x * d, from.z + z * d));
      if (hills >= least) continue;
      least = hills; this.course = { x, z }; this.aircraft.position.set(from.x, Math.max(this.w.iceY + FLIGHT.ice, hills + FLIGHT.hills), from.z); this.aircraft.rotation.set(0, -yaw, 0);
    }
    this.aircraft.visible = least < Infinity; if (this.aircraft.visible) this.aircraft.userData.speed = FLIGHT.speed; return this.aircraft.visible;
  }
  private land(x: number, z: number) { const y = farHeight(this.w, x, z); return edge(this.w, x, z).past < 0 ? Math.max(y, height(this.w, x, z)) : y; }
}
const wrap = (d: number, length: number) => d - length * Math.round(d / length);
