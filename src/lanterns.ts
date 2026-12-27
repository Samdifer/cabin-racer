import * as THREE from "three";
import { Build } from "./build";
import { plastic } from "./light";
import { glowMat } from "./props";
import { type Circle, type Sled, SONIC } from "./sim";
import { around } from "./spots";
import { STEP, TAIL } from "./track";
import { bearing, clamp, clock as lapTime, damp, lerp, smooth } from "./util";
import { edge, height, wall, type World } from "./world";

export type Rider = Pick<Sled, "human" | "x" | "y" | "z" | "vx" | "vz" | "yaw" | "along" | "lost" | "charge">;
type Spot = Pick<Sled, "x" | "y" | "z">;
interface Light extends Spot { floor: number; warm: boolean }
/** `gap` is metres between lights at an ordinary speed, `side` goes from -1 to 1 across the trail, `up` is metres. */
interface Pattern { name: string; count: number; goal: number; gap: number; side(k: number): number; up(k: number): number }
const PATTERNS = {
  stars: { name: "Snow Stars", count: 12, goal: 10, gap: 40, side: k => Math.sin(k * 0.6) * 0.3, up: () => 0 },
  slalom: { name: "Slalom", count: 10, goal: 8, gap: 36, side: k => (k ? (k % 2 ? 1 : -1) : 0), up: () => 0 },
  fireflies: { name: "Fireflies", count: 12, goal: 9, gap: 24, side: k => Math.sin(k * 0.75) * 0.8, up: k => Math.abs(Math.sin(k * 0.8)) * 1.6 },
} satisfies Record<string, Pattern>;
export type PatternId = keyof typeof PATTERNS;
const IDS = Object.keys(PATTERNS) as PatternId[], MOST = Math.max(...IDS.map(id => PATTERNS[id].count));
const COLORS: ((k: number) => boolean)[] = [k => k % 2 === 0, k => k < 6, k => k % 3 !== 2];

/** One stretch of trail with lights on it. `reach` is how near a sled has to pass, `patience` how many seconds there are to reach another light. */
export interface Stretch extends Pick<Pattern, "name" | "goal"> { id: PatternId; reach: number; patience: number; lights: Light[] }
/** What one rider makes of it. `taken` has a bit for each light, so they may come in any order. */
type Hunt = { kind: "on"; taken: number; time: number; left: number } | { kind: "over" } | null;
type State = { kind: "rest"; wait: number } | { kind: "out"; run: Stretch; left: number; hunts: [Hunt, Hunt]; glow: [number, number]; next: [number, number] };
export interface News { human: number; x: number; y: number; z: number; color: number; message?: string }

const WARM = 0xffa63d, COOL = 0x4fc3ff, WAIT = 60, SIGHT = 700, STORY = 6, LIFT = 1.5;
const count = (bits: number) => { let n = 0; for (; bits; bits &= bits - 1) n++; return n; };

const M = new THREE.Matrix4(), POS = new THREE.Vector3(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), NONE = new THREE.Matrix4().makeScale(0, 0, 0);
function shell() {
  const b = new Build(), dark = 0x27313f, gold = 0xf7bd42; b.box(0, -0.8, 0, 1, 0.18, 1, dark).box(0, 0.56, 0, 1.06, 0.2, 1.06, gold, true).box(0, 0.76, 0, 0.5, 0.26, 0.5, dark);
  for (const x of [-0.42, 0.42]) for (const z of [-0.42, 0.42]) b.box(x, -0.62, z, 0.12, 1.18, 0.12, dark); return b.geometry();
}
function lightScale(distance: number, next: boolean, clock: number) {
  const pulse = next ? 1.25 + Math.sin(clock * 5) * 0.12 : 1;
  return smooth(4, 9, distance) * clamp(distance / 60, 1, 2.4) * pulse;
}
class Picture {
  readonly group = new THREE.Group(); private frame: THREE.InstancedMesh; private warm: THREE.InstancedMesh; private cool: THREE.InstancedMesh; private halo: THREE.Mesh;
  constructor(shape: { frame: THREE.BufferGeometry; flame: THREE.BufferGeometry; ring: THREE.BufferGeometry }, coat: THREE.Material, warm: THREE.Material, cool: THREE.Material) {
    const many = (g: THREE.BufferGeometry, m: THREE.Material) => { const mesh = new THREE.InstancedMesh(g, m, MOST); mesh.frustumCulled = false; this.group.add(mesh); return mesh; };
    this.frame = many(shape.frame, coat); this.warm = many(shape.flame, warm); this.cool = many(shape.flame, cool); this.halo = new THREE.Mesh(shape.ring, warm); this.halo.rotation.x = Math.PI / 2; this.group.add(this.halo); this.group.visible = false;
  }
  draw(run: Stretch, taken: number, next: number, glow: number, eye: THREE.Vector3, clock: number) {
    this.frame.count = this.warm.count = this.cool.count = run.lights.length;
    run.lights.forEach((l, k) => {
      const far = Math.hypot(l.x - eye.x, l.y - eye.y, l.z - eye.z), size = taken & (1 << k) ? 0 : glow * lightScale(far, k === next, clock);
      const m = size > 0.01 ? M.compose(POS.set(l.x, l.y + Math.sin(clock * 1.8 + k) * 0.15, l.z), Q.setFromAxisAngle(UP, clock * 0.7 + k), S.setScalar(size)) : NONE;
      this.frame.setMatrixAt(k, m); this.warm.setMatrixAt(k, l.warm ? m : NONE); this.cool.setMatrixAt(k, l.warm ? NONE : m);
    });
    for (const m of [this.frame, this.warm, this.cool]) m.instanceMatrix.needsUpdate = true;
    const l = run.lights[next]; this.halo.visible = !!l; if (l) { this.halo.position.set(l.x, l.floor + 0.3, l.z); this.halo.scale.setScalar(run.reach * glow); }
  }
}

export class Lanterns {
  readonly group = new THREE.Group(); state: State = { kind: "rest", wait: 0 }; private last: PatternId | null = null; private pictures: Picture[]; private at: [Rider | null, Rider | null] = [null, null]; private was: [Spot | null, Spot | null] = [null, null];
  constructor(private world: World, private solids: () => readonly Circle[], public random: () => number = Math.random) {
    const shape = { frame: shell(), flame: new Build().round(0, -0.62, 0, 0.3, 0.4, 1.16, 8, 0xffffff).geometry(), ring: new THREE.TorusGeometry(1, 0.04, 6, 28) }, coat = plastic(), warm = glowMat(WARM, 2.4), cool = glowMat(COOL, 2.4);
    this.pictures = [0, 1].map(() => new Picture(shape, coat, warm, cool)); this.group.add(...this.pictures.map(p => p.group)); this.reset();
  }
  reset() { this.rest(30, 60); }
  private rest(min: number, max: number) { this.at = [null, null]; this.was = [null, null]; for (const p of this.pictures) p.group.visible = false; this.state = { kind: "rest", wait: lerp(min, max, this.random()) }; }

  /** `riders` are those on a sled and free to play, `calm` is false while something else is going on. A pause or another mode simply does not call this. */
  update(dt: number, riders: readonly Rider[], calm = true): News[] {
    const e = this.state;
    if (e.kind === "rest") {
      const out = riders.filter(r => this.travels(r)); if (!calm || !out.length || (e.wait -= dt) > 0) return [];
      const run = this.lay(out[Math.floor(this.random() * out.length)], riders); if (!run) { e.wait = 3; return []; }
      this.last = run.id; this.state = { kind: "out", run, left: WAIT, hunts: [null, null], glow: [0, 0], next: [0, 0] }; return [];
    }
    const news: News[] = []; for (const i of [0, 1] as const) this.follow(e, i, riders.find(r => r.human === i) ?? null, dt, news);
    if (!e.hunts.some(h => h?.kind === "on")) e.left -= riders.some(r => e.hunts[r.human]?.kind !== "over" && Math.hypot(r.x - e.run.lights[0].x, r.z - e.run.lights[0].z) < SIGHT) ? dt : dt * 6;
    for (const i of [0, 1] as const) e.glow[i] += (Number(this.open(e, i)) - e.glow[i]) * damp(4, dt);
    if (e.left <= 0 && Math.max(...e.glow) < 0.02) this.rest(110, 220);
    return news;
  }
  private open(e: State & { kind: "out" }, i: number) { return e.left > 0 && e.hunts[i]?.kind !== "over"; }
  private follow(e: State & { kind: "out" }, i: 0 | 1, r: Rider | null, dt: number, news: News[]) {
    const from = this.was[i], { run } = e; this.at[i] = r; this.was[i] = r && { x: r.x, y: r.y, z: r.z }; let h = e.hunts[i]; if (!this.open(e, i)) return;
    if (h?.kind === "on") { h.time += dt; h.left -= dt; }
    const dx = r && from ? r.x - from.x : 0, dz = r && from ? r.z - from.z : 0, long = Math.hypot(dx, dz);
    // Whoever is put somewhere else did not ride through what lies between.
    if (r && from && long <= SONIC * dt * 1.1 + 4) for (const [k, l] of run.lights.entries()) {
      if (h?.kind === "on" && h.taken & (1 << k)) continue;
      const u = long ? clamp(((l.x - from.x) * dx + (l.z - from.z) * dz) / (long * long), 0, 1) : 0; if (Math.hypot(from.x + dx * u - l.x, from.z + dz * u - l.z) > run.reach || Math.abs(lerp(from.y, r.y, u) - l.floor) > STORY) continue;
      if (h?.kind !== "on") h = e.hunts[i] = { kind: "on", taken: 0, time: 0, left: 0 };
      h.taken |= 1 << k; h.left = run.patience; const got: News = { human: i, x: l.x, y: l.y, z: l.z, color: l.warm ? WARM : COOL }; news.push(got);
      if (count(h.taken) >= run.goal) { r.charge = 1; got.message = `${run.name}! ${run.goal} lights in ${lapTime(h.time)} · Boost full`; e.hunts[i] = { kind: "over" }; return; }
    }
    if (h?.kind === "on" && h.left <= 0) { e.hunts[i] = { kind: "over" }; return; }
    if (r) e.next[i] = this.ahead(run, h?.kind === "on" ? h.taken : 0, r);
  }
  private ahead(run: Stretch, taken: number, r: Rider) {
    if (!taken) return 0; let best = -1, least = Infinity;
    for (const [k, l] of run.lights.entries()) { if (taken & (1 << k)) continue; const x = l.x - r.x, z = l.z - r.z, d = Math.hypot(x, z) + (x * r.vx + z * r.vz < 0 ? 1e4 : 0); if (d < least) { least = d; best = k; } }
    return best;
  }

  hudText(i: number) {
    const e = this.state; if (e.kind !== "out") return ""; const h = e.hunts[i], r = this.at[i], l = e.run.lights[e.next[i]]; if (h?.kind !== "on" || !r || !l) return "";
    const a = bearing(r, l), off = Math.abs(a); return `${e.run.name} ${count(h.taken)}/${e.run.goal} · Next ${off < 0.12 ? "ahead" : off > 2 ? "behind" : a < 0 ? "left" : "right"} · ${Math.floor(h.time)} s`;
  }
  dots() {
    const e = this.state; if (e.kind !== "out") return [];
    return ([0, 1] as const).flatMap(i => { const l = e.run.lights[e.next[i]]; return this.at[i] && l && this.open(e, i) ? [{ x: l.x, z: l.z, color: l.warm ? "#ffa63d" : "#4fc3ff", r: 5, onlyPlayer: (i + 1) as 1 | 2 }] : []; });
  }
  /** Just before rider `i`'s picture is taken: only what is still there for them. */
  light(i: number, eye: THREE.Vector3, clock: number) {
    const e = this.state; this.pictures.forEach((p, k) => { p.group.visible = k === i && e.kind === "out" && e.glow[k] > 0.01; });
    if (e.kind === "out" && this.pictures[i].group.visible) { const h = e.hunts[i]; this.pictures[i].draw(e.run, h?.kind === "on" ? h.taken : 0, h?.kind === "over" ? -1 : e.next[i], e.glow[i], eye, clock); }
  }

  private travels(r: Rider) {
    const t = this.world.track, i = Math.round(r.along / STEP) % t.n, v = Math.hypot(r.vx, r.vz);
    return !r.lost && v > 7 && Math.hypot(t.x[i] - r.x, t.z[i] - r.z) < t.half[i] + 8 && Math.abs(height(this.world, r.x, r.z) - r.y) < STORY && Math.abs(t.tx[i] * r.vx + t.tz[i] * r.vz) > 0.6 * v;
  }
  private lay(r: Rider, riders: readonly Rider[]): Stretch | null {
    const left = IDS.filter(id => id !== this.last), order: PatternId[] = []; while (left.length) order.push(...left.splice(Math.floor(this.random() * left.length), 1));
    const flip = this.random() < 0.5 ? 1 : -1, warm = COLORS[Math.floor(this.random() * COLORS.length)], start = this.random() * 40;
    for (const id of order) { const run = this.fit(id, r, riders, start, flip, warm); if (run) return run; }
    return null;
  }
  private fit(id: PatternId, r: Rider, riders: readonly Rider[], more: number, flip: number, warm: (k: number) => boolean): Stretch | null {
    const w = this.world, t = w.track, p: Pattern = PATTERNS[id], v = Math.hypot(r.vx, r.vz), i = Math.round(r.along / STEP) % t.n, way = Math.sign(t.tx[i] * r.vx + t.tz[i] * r.vz);
    const gap = Math.min(p.gap * clamp(v / 32, 1, 4), (t.length * 0.4) / p.count), lights: Light[] = []; let far = clamp(50 + v * 2, 80, 450) + more, narrow = Infinity, moved = 0, most = 0;
    // A light with no room, at a jump mostly, moves on along the trail and takes the rest with it.
    for (let k = 0; k < p.count;) {
      let j = i + way * Math.round(far / STEP); if (moved > 240 || far > t.length * 0.8 || (t.open && (j < 0 || j >= t.n))) return null; j = ((j % t.n) + t.n) % t.n;
      const side = clamp(t.half[j] - 1.4, 0, 6) * p.side(k) * flip, x = t.x[j] - t.tz[j] * side, z = t.z[j] + t.tx[j] * side, floor = height(w, x, z);
      if (!this.clear(j, x, z, floor, riders)) { far += 16; moved += 16; continue; }
      narrow = Math.min(narrow, t.half[j]); most = Math.max(most, moved); moved = 0; far += gap; k++; lights.push({ x, y: floor + LIFT + p.up(lights.length), z, floor, warm: warm(lights.length) });
    }
    return { id, name: p.name, goal: p.goal, reach: clamp(narrow * 0.35, 1.8, 3.2), patience: 8 + (gap + most) / 12, lights };
  }
  private clear(j: number, x: number, z: number, floor: number, riders: readonly Rider[]) {
    const w = this.world, t = w.track, past = (k: number) => { const d = (j - k) * STEP; return t.open ? d : d - t.length * Math.round(d / t.length); };
    return Math.abs(floor - t.y[j]) < 2 && edge(w, x, z).past < -20
      && !t.jumps.some((k, q) => { const d = past(k), end = TAIL + 24; return d > -Math.max(w.level.jumps[q].run + 10, end) && d < end; })
      && !w.nearbyHouses(x, z).some(h => wall(h, x, z, 2)) && !this.solids().some(c => c.r > 0 && Math.hypot(c.x - x, c.z - z) < c.r + 2)
      && !around(w, x, z, 2).some(k => w.trees.size[k] > 0 && w.trees.gone[k] <= w.trees.now) && !riders.some(q => Math.hypot(q.x - x, q.z - z) < 40);
  }
}
