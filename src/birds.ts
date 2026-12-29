import * as THREE from "three";
import { Build } from "./build";
import type { Spot } from "./extras";
import { plastic } from "./light";
import { branch, flocks as wildFlocks, perchable } from "./roster";
import { around } from "./spots";
import { clamp, damp, rng, wrapAngle } from "./util";
import { edge, height, ICE, key, kindAt, type World } from "./world";

const WHITE = 0xf4f1ea, BLACK = 0x15181d, HORN = 0xf2a900;
type Call = "eagle" | "hawk" | "owl" | "raven" | "magpie" | "jay" | "chickadee" | "grosbeak" | "grouse";
interface Kind { id: string; /** Its recording. */ call: Call; name: string; /** How tall it stands, in metres. Bigger than life, or nobody would see them. */ size: number; at: "sky" | "nest" | "top"; body: number; belly: number; head: number; wing: number; tail: number; beak: number; long?: number; extra?: "ears" | "crest" | "cap" | "fan"; /** Sits in aspens; all others in evergreens. */ aspen?: boolean; /** How well a tree suits it: the lower the better. */ home?: (t: Site) => number }
/** What a bird looks for in a tree: how tall, how high up the mountain, how many trees stand around it, and how far it is to water and to a house. */
interface Site { size: number; y: number; wood: number; water: number; house: number }
/** The ten birds of the park, each where it lives in winter, and none on the ground: eagles nest in the biggest trees near water, the hawk circles over open country away from them, the owl from the edge of a wood, the raven from the tallest tree on high ground. Magpies like aspens by a creek or a house and stay out of thick woods, Steller's jays hang around cabins in the evergreens, chickadees keep to thick evergreens and grosbeaks to open ones high up. Dusky grouse spend the winter up in the evergreens near the tree line and eat the needles. Eric Young's hints in lines.json go by `id`. */
export const KINDS: Kind[] = [
  { id: "eagle", call: "eagle", name: "Bald eagle in flight", size: 2.3, at: "sky", body: 0x3b2718, belly: 0x33210f, head: WHITE, wing: 0x33210f, tail: WHITE, beak: HORN },
  { id: "nest", call: "eagle", name: "Bald eagle on her nest", size: 2.3, at: "nest", body: 0x3b2718, belly: 0x33210f, head: WHITE, wing: 0x33210f, tail: WHITE, beak: HORN, home: t => 6 + t.water / 60 - t.size * 8 },
  { id: "hawk", call: "hawk", name: "Red-tailed hawk", size: 1.7, at: "sky", body: 0x7a4b2c, belly: 0xe6d3b4, head: 0x6a3f24, wing: 0x5e3921, tail: 0xb4482a, beak: 0x3a3f46 },
  { id: "owl", call: "owl", name: "Great horned owl", size: 1.9, at: "top", body: 0x8a7358, belly: 0xc9b594, head: 0x7a6248, wing: 0x5f4a35, tail: 0x5f4a35, beak: 0x24272d, extra: "ears", home: t => Math.abs(t.wood - 5) - t.size * 3 },
  { id: "raven", call: "raven", name: "Common raven", size: 1.6, at: "top", body: BLACK, belly: 0x1c2027, head: BLACK, wing: 0x20252e, tail: BLACK, beak: 0x2a2f38, home: t => t.wood * 0.3 - t.size * 5 - t.y / 15 },
  { id: "magpie", call: "magpie", name: "Black-billed magpie", size: 1.4, at: "top", body: BLACK, belly: WHITE, head: BLACK, wing: 0x1d5fa0, tail: 0x17523f, beak: BLACK, long: 1, aspen: true, home: t => t.wood * 0.6 + Math.min(t.water, t.house) / 80 },
  { id: "jay", call: "jay", name: "Steller's jay", size: 1.3, at: "top", body: 0x1f63c0, belly: 0x2f7ad8, head: 0x1b2230, wing: 0x1a4c99, tail: 0x1a4c99, beak: BLACK, long: 0.7, extra: "crest", home: t => Math.abs(t.wood - 8) * 0.5 + t.house / 150 },
  { id: "chickadee", call: "chickadee", name: "Mountain chickadee", size: 1, at: "top", body: 0x8b929b, belly: 0xe9e4d8, head: WHITE, wing: 0x6a717b, tail: 0x5a616b, beak: BLACK, extra: "cap", home: t => Math.abs(t.wood - 12) * 0.5 },
  { id: "grosbeak", call: "grosbeak", name: "Pine grosbeak", size: 1.1, at: "top", body: 0xc8323c, belly: 0xd9535a, head: 0xc8323c, wing: 0x4a4f58, tail: 0x3b4048, beak: 0x3a3f46, home: t => Math.abs(t.wood - 4) * 0.7 - t.y / 30 },
  { id: "grouse", call: "grouse", name: "Dusky grouse", size: 1.4, at: "top", body: 0x6a6660, belly: 0x8d877d, head: 0x5b5750, wing: 0x4f4b45, tail: 0x2d2b29, beak: 0x24272d, extra: "fan", home: t => Math.abs(t.wood - 9) * 0.8 - t.y / 30 },
];
/** A bird sitting up and facing north, about one metre tall and standing on y = 0. Goes wherever the builder is. */
function sitting(b: Build, k: Kind) {
  const l = k.long ?? 0.3; b.box(0, 0.12, 0.02, 0.44, 0.5, 0.42, k.body).box(0, 0.16, -0.2, 0.36, 0.42, 0.08, k.belly).box(0, 0.6, -0.08, 0.34, 0.32, 0.36, k.head).box(0, 0.68, -0.32, 0.12, 0.12, 0.16, k.beak).box(0, 0.63, -0.38, 0.1, 0.08, 0.06, k.beak).bar([0, 0.24, 0.18], [0, 0.06 - l * 0.35, 0.36 + l * 0.55], 0.28, 0.08, k.tail);
  for (const s of [-1, 1]) b.box(s * 0.25, 0.16, 0.06, 0.08, 0.42, 0.44, k.wing).box(s * 0.175, 0.76, -0.17, 0.03, 0.08, 0.08, k.id === "owl" ? HORN : k.head === BLACK || k.id === "jay" ? WHITE : BLACK).box(s * 0.1, 0, -0.04, 0.06, 0.14, 0.12, k.id === "raven" ? BLACK : HORN);
  if (k.extra === "ears") for (const s of [-1, 1]) b.box(s * 0.13, 0.92, -0.08, 0.09, 0.16, 0.09, k.head).box(s * 0.1, 0.72, -0.27, 0.15, 0.15, 0.03, HORN).box(s * 0.1, 0.76, -0.29, 0.06, 0.07, 0.03, BLACK);
  if (k.extra === "crest") b.box(0, 0.92, 0.02, 0.12, 0.14, 0.2, k.head).box(0, 1.02, 0.1, 0.08, 0.12, 0.12, k.head);
  if (k.extra === "cap") { b.box(0, 0.86, -0.08, 0.36, 0.1, 0.38, BLACK).box(0, 0.58, -0.27, 0.2, 0.08, 0.04, BLACK); for (const s of [-1, 1]) b.box(s * 0.178, 0.72, -0.1, 0.02, 0.05, 0.36, BLACK); }
  if (k.extra === "fan") for (let i = -2; i <= 2; i++) b.bar([0, 0.24, 0.2], [i * 0.17, 0.66 - Math.abs(i) * 0.08, 0.46], 0.15, 0.05, i % 2 ? k.tail : k.wing);
  if (k.id === "magpie") for (const s of [-1, 1]) b.box(s * 0.296, 0.4, 0, 0.03, 0.14, 0.2, WHITE);
  return b;
}
/** A big pile of sticks with an eagle and two chicks in it. Its floor is at y = 0. */
function nest(k: Kind) {
  const b = new Build(); b.round(0, -0.9, 0, 0.5, 1.5, 0.9, 10, 0x4a3423); for (let i = 0; i < 34; i++) { const a = i * 2.4, r = 1.35 + (i % 4) * 0.12, y = -0.55 + (i % 7) * 0.13; b.bar([Math.cos(a) * r, y, Math.sin(a) * r], [Math.cos(a + 1.1) * r, y + 0.12, Math.sin(a + 1.1) * r], 0.11, 0.11, [0x5b3a26, 0x7a5638, 0x8f6f4c][i % 3]); }
  sitting(b.at(0, 0, 0.3, 0, k.size), k); const chick: Kind = { ...k, body: 0x9a9389, belly: 0xb8b1a5, head: 0xa8a196, wing: 0x857e74, tail: 0x857e74, beak: 0x3a3f46 }; for (const s of [-1, 1]) sitting(b.at(s * 0.7, 0, -0.55, -s * 0.5, 0.95), chick); return b.geometry();
}
/** An eagle or a hawk on the wing, without the wings, about 2.3 long. Each wing is a shape of its own, hinged at its root. */
function glider(k: Kind) { return new Build().box(0, -0.2, 0.05, 0.5, 0.42, 1.3, k.body).box(0, -0.12, -0.8, 0.36, 0.34, 0.5, k.head).box(0, -0.12, -1.12, 0.14, 0.14, 0.2, k.beak).box(0, -0.1, 0.95, 0.7, 0.08, 0.7, k.tail).geometry(); }
function wing(k: Kind, s: number) { const b = new Build().box(s * 0.75, -0.04, -0.05, 1.1, 0.1, 0.85, k.wing).box(s * 1.65, -0.04, 0.02, 0.8, 0.08, 0.72, k.body); for (let i = 0; i < 4; i++) b.box(s * 2.25, -0.04, -0.28 + i * 0.2, 0.62 - i * 0.07, 0.05, 0.13, BLACK); return b.geometry(); }

export function birdPortrait(k: Kind) {
  if (k.at === "sky") return [glider(k), wing(k, -1).rotateZ(-.32), wing(k, 1).rotateZ(.32)];
  return [k.at === "nest" ? nest(k) : sitting(new Build(), k).geometry()];
}
export interface Bird extends Spot { kind: number; y: number; yaw: number; /** The tree it sits in; -1 for one on the wing. */ tree: number; /** Somebody is around, and it has made up its mind about calling. */ met: boolean; /** Its tree is down and no other is free. Nobody can see, mark or be sent to it. */ away?: boolean; round?: { x: number; z: number; r: number; y: number; at: number; dir: number } }
/** One of the thirty round the cabin has a mesh of its own. Those of the fixed roster have none. */
interface HomeBird extends Bird { mesh?: THREE.Object3D; wings?: THREE.Mesh[] }
/** Where a kind lives, from near the cabin to far away. */
const BANDS = [[60, 150], [150, 400], [300, 700]] as const, SEEN = 520;
/** How far a call carries: from a tree, and from high up. A bird calls for one visit in five, once. */
const EAR = 55, SKY = 90, CHANCE = 0.2;
export const DISTRICT = 256; const YARD = 180, CAP = 96, HUSH = 12;
const FLOCK: Record<string, [few: number, many: number]> = { eagle: [1, 2], nest: [1, 1], hawk: [1, 1], owl: [1, 1], raven: [2, 3], magpie: [2, 4], jay: [2, 3], chickadee: [3, 6], grosbeak: [2, 5], grouse: [1, 3] };
/** Thirty birds of ten kinds, three of each, and more in every district. Whole Valley Realistic has the fixed roster of roster.ts instead, and `all` is every bird on that map. One look at any of the three counts for its kind, for the rider who marks it. */
export class Birds {
  readonly group = new THREE.Group(); readonly all: HomeBird[] = []; readonly close: Bird[] = [];
  readonly marked = [new Set<number>(), new Set<number>()] as const;
  /** Birds that have just called because somebody is near, and how loud, 0 to 1. */ readonly calls: { bird: Bird; loud: number }[] = []; private V = new THREE.Vector3(); private sites: Site[] = []; private wet: Spot[] = [];
  private seed = 1; private districts = new Map<number, Bird[]>(); private flocks: THREE.InstancedMesh[][] = []; private hush = 0; private M = new THREE.Matrix4(); private N = new THREE.Matrix4(); private Q = new THREE.Quaternion(); private E = new THREE.Euler(0, 0, 0, "YXZ"); private S = new THREE.Vector3();
  private readonly fixed: boolean;
  constructor(private w: World) { this.fixed = !!w.level.route; if (!this.fixed) this.survey();
    const mat = plastic(); KINDS.forEach((k, kind) => {
      const geo = k.at === "nest" ? nest(k) : k.at === "sky" ? glider(k) : sitting(new Build(), k).geometry(), wings = k.at === "sky" ? [wing(k, -1), wing(k, 1)] : [];
      this.flocks.push([geo, ...wings].map(g => { const m = new THREE.InstancedMesh(g, mat, CAP); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.castShadow = true; m.frustumCulled = false; m.count = 0; m.visible = false; this.group.add(m); return m; }));
      if (!this.fixed) for (let n = 0; n < 3; n++) { const mesh = new THREE.Mesh(geo, mat); mesh.castShadow = true; if (k.at !== "nest") mesh.scale.setScalar(k.at === "sky" ? k.size * 0.55 : k.size); mesh.rotation.order = "YXZ"; const own = wings.map((g, i) => { const m = new THREE.Mesh(g, mat); m.position.x = i ? 0.2 : -0.2; m.castShadow = true; mesh.add(m); return m; }); this.group.add(mesh); this.all.push({ kind, x: 0, y: 0, z: 0, yaw: 0, mesh, tree: -1, met: false, wings: own.length ? own : undefined }); }
    }); this.reset(1);
  }
  get found(): ReadonlySet<number> { return new Set(this.marked.flatMap(m => [...m])); }
  /** Look at every tree once. */
  private survey() {
    const { w } = this, t = w.trees, homes = [{ x: 0, z: 0 }, ...w.houses]; for (let x = -960; x <= 960; x += 80) for (let z = -960; z <= 960; z += 80) if (kindAt(w, x, z) === ICE) this.wet.push({ x, z }); for (const [x, north] of w.creek) if (Math.hypot(x, north) < 1300) this.wet.push({ x, z: -north });
    for (let i = 0; i < t.n; i++) { const x = t.x[i], z = t.z[i]; if (Math.hypot(x, z) > 1010) { this.sites.push({ size: 0, y: t.y[i], wood: -1, water: 2000, house: 1e4 }); continue; } /* the flock lives round the cabin, also on the big map */ this.sites.push({ size: t.size[i], y: t.y[i], wood: this.wood(x, z), water: this.toWater(x, z), house: homes.reduce((d, h) => Math.min(d, Math.hypot(h.x - x, h.z - z)), 1e4) }); }
  }
  /** The birds to look among. On Realistic `close` is the part of `all` that is drawn; elsewhere it holds the district birds, which are not in `all`. */
  private watchable() { return this.fixed ? [this.close] : [this.all, this.close]; }
  private down(tree: number) { const { gone, now } = this.w.trees; return gone[tree] > now; }
  private wood(x: number, z: number) { let n = -1; for (const a of [-8, 0, 8]) for (const b of [-8, 0, 8]) n += (this.w.grid.get(key(x + a, z + b)) ?? []).length; return n; }
  private toWater(x: number, z: number) { return this.wet.reduce((d, p) => Math.min(d, Math.hypot(p.x - x, p.z - z)), 2000); }
  /** Put a bird on top of the free tree that suits it best, between `near` and `far` metres from a spot, or as close to that as there is one. */
  private settle(b: Bird, x: number, z: number, near: number, far: number, r: () => number) {
    const t = this.w.trees, k = KINDS[b.kind], used = new Set(this.all.map(o => (o === b ? -1 : o.tree))); let low = Infinity;
    this.sites.forEach((s, i) => { if (!s.size || used.has(i) || !!t.kind[i] !== !!k.aspen || !perchable(t, i) || this.down(i) || edge(this.w, t.x[i], t.z[i]).past > -30) return; const d = Math.hypot(t.x[i] - x, t.z[i] - z), cost = (k.home?.(s) ?? 0) + Math.max(0, near - d, d - far) * 0.1 + r() * 4; if (cost < low) { low = cost; b.tree = i; } });
    this.perch(b, b.tree); b.yaw = Math.atan2(-b.x, b.z) + (r() - 0.5) * 1.6; // more or less towards the cabin, where you come from
  }
  private perch(b: Bird, i: number) { const t = this.w.trees; b.tree = i; b.x = t.x[i]; b.z = t.z[i]; b.y = t.y[i] + branch(t, i); }
  reset(seed: number) {
    this.seed = seed; this.districts.clear(); this.close.length = 0; this.hush = 0; for (const m of this.flocks.flat()) { m.count = 0; m.visible = false; }
    const r = rng(seed); for (const m of this.marked) m.clear(); this.calls.length = 0; for (const b of this.all) { b.tree = -1; b.met = false; } if (this.fixed) return this.populate(r);
    this.all.forEach((b, n) => {
      const [near, far] = BANDS[n % 3]; if (KINDS[b.kind].at !== "sky") return this.settle(b, 0, 0, near, far, r);
      let x = 0, z = 0, low = Infinity; for (let i = 0; i < 30; i++) { const a = r() * Math.PI * 2, d = near + (far - near) * r(), p = Math.cos(a) * d, q = Math.sin(a) * d, /* The eagle fishes, so she circles near water. The hawk wants open country to himself. */ cost = KINDS[b.kind].id === "eagle" ? this.toWater(p, q) : (this.w.grid.get(key(p, q)) ?? []).length * 40 - this.all.reduce((m, o) => (o.round && o !== b && o.kind !== b.kind ? Math.min(m, Math.hypot(o.round.x - p, o.round.z - q)) : m), 250); if (cost < low) { low = cost; x = p; z = q; } }
      b.round = { x, z, r: 30 + r() * 16, y: 34 + r() * 14, at: r() * 6, dir: r() < 0.5 ? -1 : 1 }; b.x = x + Math.cos(b.round.at) * b.round.r; b.z = z + Math.sin(b.round.at) * b.round.r; b.y = height(this.w, b.x, b.z) + b.round.y;
    });
  }
  private populate(r: () => number) {
    const { perches, circles } = wildFlocks(this.w, r), kind = (id: string) => KINDS.findIndex(k => k.id === id); this.all.length = 0;
    for (const { id, r: R, x, z, y, at, dir } of circles) this.all.push({ kind: kind(id), x: x + Math.cos(at) * R, y, z: z + Math.sin(at) * R, yaw: 0, tree: -1, met: false, round: { x, z, r: R, y, at, dir } });
    for (const { id, tree } of perches) { const b: Bird = { kind: kind(id), x: 0, y: 0, z: 0, yaw: r() * Math.PI * 2, tree: -1, met: false }; this.perch(b, tree); this.all.push(b); }
  }
  update(dt: number, clock: number, eyes: (Spot & { y: number })[]) {
    const { w } = this; this.calls.length = 0; this.all.forEach((b, n) => {
      const m = b.mesh; if (!m) return; const d = eyes.reduce((m, e) => Math.min(m, Math.hypot(e.x - b.x, e.y - b.y, e.z - b.z)), 1e9), ear = b.round ? SKY : EAR; if (d > ear * 1.3) b.met = false; else if (!b.met && d < ear * 0.7) { b.met = true; if (Math.random() < CHANCE) this.calls.push({ bird: b, loud: clamp(1.25 - d / ear, 0.25, 1) }); }
      if (b.tree >= 0 && this.down(b.tree)) this.settle(b, b.x, b.z, 15, 120, Math.random); // somebody rode the tree down, so it flies to another one
      const c = b.round; if (c && b.wings) { c.at += (dt * 9 * c.dir) / c.r; const a = c.at, beat = Math.sin(clock * 0.45 + n) > 0.35 ? Math.sin(clock * 7) * 0.5 : 0.1; b.x = c.x + Math.cos(a) * c.r; b.z = c.z + Math.sin(a) * c.r; const over = height(w, b.x, b.z) + c.y + Math.sin(clock * 0.3 + n) * 4; b.y += (over - b.y) * damp(1.2, dt); b.yaw = Math.atan2(-Math.sin(a) * c.dir, -Math.cos(a) * c.dir); b.wings[0].rotation.z = -beat; b.wings[1].rotation.z = beat; }
      m.visible = eyes.some(e => Math.hypot(e.x - b.x, e.z - b.z) < SEEN); if (!m.visible) return; const small = KINDS[b.kind].size < 1.5 && !c, look = c || KINDS[b.kind].at === "nest" ? 0 : Math.round(Math.sin(clock * 0.7 + n * 2)) * 0.5 * Math.min(1, Math.abs(Math.sin(clock * 0.35 + n)));
      m.position.set(b.x, b.y + (small ? Math.max(0, Math.sin(clock * 5 + n * 3)) * Math.max(0, Math.sin(clock * 0.8 + n)) * 0.12 : 0), b.z); m.rotation.set(0, -(b.yaw + look), c ? -c.dir * 0.4 : 0);
    }); this.roam(dt, clock, eyes);
  }
  private shore(x: number, z: number) { for (const r of [0, 50, 110, 180, 260, 340]) for (let k = 0; k < 10; k++) if (kindAt(this.w, x + Math.cos(k * 0.628) * r, z + Math.sin(k * 0.628) * r) === ICE) return r; return 2000; }
  district(i: number, j: number): Bird[] {
    if (this.fixed) return [];
    const id = (i + 512) * 1024 + j + 512, known = this.districts.get(id); if (known) return known;
    const { w } = this, t = w.trees, list: Bird[] = [], r = rng(Math.imul(this.seed + 1, 7919) ^ Math.imul(id, 0x9e3779b1)), x0 = i * DISTRICT, z0 = j * DISTRICT, woods: [number[], number[]] = [[], []], used = new Set(this.all.map(b => b.tree)); let trees = 0; this.districts.set(id, list);
    for (let x = x0 + 4; x < x0 + DISTRICT; x += 8) for (let z = z0 + 4; z < z0 + DISTRICT; z += 8) for (const k of w.grid.get(key(x, z)) ?? []) if (t.size[k] > 0 && !used.has(k) && Math.hypot(t.x[k], t.z[k]) > YARD && edge(w, t.x[k], t.z[k]).past < -30) { trees++; if (perchable(t, k)) woods[t.kind[k] ? 1 : 0].push(k); }
    const [pines, aspens] = woods, wet = !this.wet.length || this.shore(x0 + DISTRICT / 2, z0 + DISTRICT / 2) < 2000, likes = (k: Kind) => (k.id === "hawk" ? trees < 260 : k.id === "eagle" ? wet : k.id === "nest" ? wet && pines.length > 5 : k.aspen ? aspens.length > 0 : pines.length > 5), first = i * 3 + j * 7 + this.seed, groups: Spot[] = [];
    for (let n = 0, want = trees < 6 ? 1 : trees < 40 ? 2 : 3; n < 10 && groups.length < want; n++) {
      const kind = (((first + n * 3) % 10) + 10) % 10, k = KINDS[kind], [few, many] = FLOCK[k.id], count = few + Math.floor(r() * (many - few + 1)); if (!likes(k)) continue;
      if (k.at === "sky") {
        for (let q = 0; q < 8; q++) { const x = x0 + r() * DISTRICT, z = z0 + r() * DISTRICT; if (edge(w, x, z).past > -60 || Math.hypot(x, z) < YARD) continue; const R = 28 + r() * 16, dir = r() < 0.5 ? -1 : 1, at = r() * 6; let top = height(w, x, z); for (let a = 0; a < 8; a++) top = Math.max(top, height(w, x + Math.cos(a * 0.785) * R, z + Math.sin(a * 0.785) * R)); for (let c = 0; c < count; c++) list.push({ kind, x, y: 0, z, yaw: 0, tree: -1, met: false, round: { x, z, r: R, y: top + 30 + r() * 14, at: at + c * 2.6, dir } }); groups.push({ x, z }); break; }
        continue;
      }
      const pool = woods[k.aspen ? 1 : 0]; let best = -1, low = Infinity;
      for (let q = 0; q < 28; q++) { const c = pool[Math.floor(r() * pool.length)], x = t.x[c], z = t.z[c], luck = r() * 4; if (used.has(c)) continue; const house = w.nearbyHouses(x, z).reduce((d, h) => Math.min(d, Math.hypot(h.x - x, h.z - z)), 1500), cost = (k.home?.({ size: t.size[c], y: t.y[c], wood: this.wood(x, z), water: k.at === "nest" || k.aspen ? this.shore(x, z) : 2000, house }) ?? 0) + luck + groups.reduce((m, g) => m + Math.max(0, 110 - Math.hypot(g.x - x, g.z - z)) * 0.15, 0); if (cost < low) { low = cost; best = c; } }
      if (best < 0) continue; const x = t.x[best], z = t.z[best], near = (c: number) => Math.hypot(t.x[c] - x, t.z[c] - z); groups.push({ x, z });
      for (const c of pool.filter(c => !used.has(c) && near(c) < 30).sort((a, b) => near(a) - near(b)).slice(0, count)) { const b: Bird = { kind, x: 0, y: 0, z: 0, yaw: r() * Math.PI * 2, tree: -1, met: false }; this.perch(b, c); used.add(c); list.push(b); }
    }
    return list;
  }
  private roam(dt: number, clock: number, eyes: (Spot & { y: number })[]) {
    const { close, flocks, M, N, Q, E, S, V } = this, been = new Set<Bird[]>(); close.length = 0; this.hush -= dt; for (const [m] of flocks) m.count = 0;
    if (this.fixed) been.add(this.all); else for (const e of eyes) for (let i = Math.floor((e.x - SEEN) / DISTRICT); i <= (e.x + SEEN) / DISTRICT; i++) for (let j = Math.floor((e.z - SEEN) / DISTRICT); j <= (e.z + SEEN) / DISTRICT; j++) been.add(this.district(i, j));
    for (const list of been) for (const b of list) {
      const c = b.round, k = KINDS[b.kind]; b.away = b.tree >= 0 && this.down(b.tree) && !this.flit(b); if (b.away) { if (!this.fixed) list.splice(list.indexOf(b), 1); continue; }
      if (c) { const a = c.at + (clock * 9 * c.dir) / c.r; b.x = c.x + Math.cos(a) * c.r; b.z = c.z + Math.sin(a) * c.r; b.y = c.y + Math.sin(clock * 0.3 + c.at) * 3; b.yaw = Math.atan2(-Math.sin(a) * c.dir, -Math.cos(a) * c.dir); }
      let flat = Infinity, d = Infinity; for (const e of eyes) { flat = Math.min(flat, Math.hypot(e.x - b.x, e.z - b.z)); d = Math.min(d, Math.hypot(e.x - b.x, e.y - b.y, e.z - b.z)); } const ear = c ? SKY : EAR;
      if (d > ear * 1.3) b.met = false; else if (!b.met && d < ear * 0.7) { b.met = true; if (this.hush <= 0 && Math.random() < CHANCE) { this.hush = HUSH; this.calls.push({ bird: b, loud: clamp(1.25 - d / ear, 0.25, 1) }); } }
      const [body, ...wings] = flocks[b.kind], n = body.count; if (flat > SEEN || n >= CAP) continue; close.push(b); body.count++;
      const p = c ? c.at : b.yaw * 7, look = c || k.at === "nest" ? 0 : Math.round(Math.sin(clock * 0.7 + p)) * 0.5 * Math.min(1, Math.abs(Math.sin(clock * 0.35 + p))), hop = !c && k.size < 1.5 ? Math.max(0, Math.sin(clock * 5 + p)) * Math.max(0, Math.sin(clock * 0.8 + p)) * 0.12 : 0;
      M.compose(V.set(b.x, b.y + hop, b.z), Q.setFromEuler(E.set(0, -(b.yaw + look), c ? -c.dir * 0.4 : 0)), S.setScalar(k.at === "nest" ? 1 : c ? k.size * 0.55 : k.size)); body.setMatrixAt(n, M);
      const beat = Math.sin(clock * 0.45 + p) > 0.35 ? Math.sin(clock * 7) * 0.5 : 0.1; wings.forEach((m, s) => m.setMatrixAt(n, N.makeRotationZ(s ? beat : -beat).setPosition(s ? 0.2 : -0.2, 0, 0).premultiply(M)));
    }
    for (const [body, ...wings] of flocks) for (const m of [body, ...wings]) { m.count = body.count; m.visible = m.count > 0; if (m.visible) m.instanceMatrix.needsUpdate = true; }
  }
  private flit(b: Bird) {
    const { trees: t } = this.w, far = (i: number) => Math.hypot(t.x[i] - b.x, t.z[i] - b.z), used = new Set([...this.all, ...this.districts.values()].flat().map(o => o.tree)), free = around(this.w, b.x, b.z, 120).filter(i => perchable(t, i) && t.size[i] > (this.fixed && KINDS[b.kind].at === "nest" ? 1 : 0) && !this.down(i) && !!t.kind[i] === !!KINDS[b.kind].aspen && !used.has(i) && far(i) > 8).sort((p, q) => far(p) - far(q)); if (free.length) this.perch(b, free[0]); return free.length > 0;
  }
  holds(tree: number) { return this.all.some(b => b.tree === tree) || this.close.some(b => b.tree === tree); }
  /** Middle of a bird, for aiming at. */
  private mid(b: Bird) { return this.V.set(b.x, b.y + (b.round ? 0 : KINDS[b.kind].size * 0.5), b.z); }
  /** The bird closest to the middle of the binoculars. A hill in between hides it. ponytail: trees do not; add them if spotting through a wood feels like cheating. */
  aim(eye: THREE.Vector3, dir: THREE.Vector3): Bird | null {
    let best: Bird | null = null, low = 0.05; for (const l of this.watchable()) for (const b of l) { const v = this.mid(b).sub(eye), far = v.length(); if (far > SEEN || far < 2) continue; const off = v.angleTo(dir); if (off < Math.max(low, 0)) { if (this.hidden(eye, v, far)) continue; low = off; best = b; } } return best;
  }
  /** Which way to look to have a bird right in the middle. */
  point(eye: THREE.Vector3, b: Bird, aim: { yaw: number; pitch: number }) { const v = this.mid(b).sub(eye); aim.yaw = Math.atan2(v.x, -v.z); aim.pitch = Math.atan2(v.y, Math.hypot(v.x, v.z)); }
  private hidden(eye: THREE.Vector3, v: THREE.Vector3, far: number) { for (let k = 1; k < 24; k++) { const s = k / 24; if (s * far > 4 && height(this.w, eye.x + v.x * s, eye.z + v.z * s) > eye.y + v.y * s + 0.3) return true; } return false; }
  /** A bird you can make out with bare eyes: close, and in front of you. Only kinds this rider still misses. */
  near(who: number, x: number, y: number, z: number, yaw: number): Bird | null { let best: Bird | null = null, low = 42; for (const l of this.watchable()) for (const b of l) { if (this.marked[who].has(b.kind)) continue; const d = Math.hypot(b.x - x, b.y - y, b.z - z); if (d < low && Math.abs(wrapAngle(Math.atan2(b.x - x, z - b.z) - yaw)) < 0.7) { low = d; best = b; } } return best; }
  mark(who: number, b: Bird) {
    const marks = this.marked[who];
    if (b.away || marks.has(b.kind)) return false;
    marks.add(b.kind);
    return true;
  }
  /** The nearest bird of a kind this rider still misses, for a hint. */
  missing(who: number, x: number, z: number): Bird | null { let best: Bird | null = null, low = Infinity; for (const b of this.all) { const d = Math.hypot(b.x - x, b.z - z); if (!b.away && !this.marked[who].has(b.kind) && d < low) { low = d; best = b; } } return best; }
}
/** How the glasses turn: slower the more they magnify, and slower still with a bird in the middle, so that it can be held there. */
export const turnRate = (up: number, bird: boolean) => clamp(1.9 - up * 1.45, 0.3, 1.9) * (bird ? 0.45 : 1);
/** What a bird sounds like. The one on the nest is an eagle too. */
export const callOf = (b: Bird) => `bird.${KINDS[b.kind].call}` as const;
