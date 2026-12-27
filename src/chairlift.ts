import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { Build } from "./build";
import type { Place } from "./levels";
import { plastic } from "./light";
import mountain from "./mountain.json";
import { glowMat, sign } from "./props";
import type { Circle } from "./sim";
import { clearTrees } from "./spots";
import { blur } from "./track";
import { clamp, lerp, smooth } from "./util";
import { FOREST, fromLine, height, type Line, PAD, SNOW, type World } from "./world";

/** The rope runs this far either side of the towers, and this high above the boots of whoever sits under it. */
const LANE = 2.6, HANG = 5;
/** Metres per second on the line and round the wheels, seconds between chairs, and half the distance between two riders. */
const FAST = 8.5, SLOW = 2.4, GAP = 3.6, ELBOW = 0.84;
/** Level rope inside a station, and where on it riders get on. They get off as far before the top wheel. */
const LEVEL = 10, LOAD = 5;
const WHITE = 0xf4f8ff, STEEL = 0x8b929b, DARK = 0x2a2f38, WOOD = 0x8a5a34, ORANGE = 0xe34d22, GOLD = 0xffc233;

interface Plan { name: string; sub: string; color: number; paint: string; /** The two wheels, metres east and north. */ from: Place; to: Place; /** Riders go up on the left (-1) or the right (1). */ side: -1 | 1; /** Where they stand after getting off, and what they look at. */ out: Place; look: Place }
const [VILLAGE, BOWL, LOOKOUT] = mountain.stations;
const by = ([x, n]: number[], east: number, north: number): Place => [x + east, n + north];
/** Every wheel stands beside its station's runs. The second lift starts a few steps from where the first one ends. */
const PLANS: Plan[] = [
  { name: "VILLAGE EXPRESS", sub: "HAHNS PEAK VILLAGE  ·  THE BOWL", color: 0xc4161f, paint: "#a3141c", from: by(VILLAGE, 11, 38), to: by(BOWL, 36, -4), side: -1, out: by(BOWL, 27, -6), look: by(BOWL, 19, 2) },
  { name: "LOOKOUT CHAIR", sub: "THE BOWL  ·  THE LOOKOUT", color: 0x2a55c8, paint: "#1f3f9c", from: by(BOWL, 18, -4), to: by(LOOKOUT, -8, 6), side: 1, out: by(LOOKOUT, 5, -2), look: by(LOOKOUT, 64, -41) },
];
const jumps: Line[] = mountain.jumps.map(([x, n, , run, face]) => {
  const a = (face * Math.PI) / 180, p = (s: number): Place => [x + Math.sin(a) * s, -n - Math.cos(a) * s];
  return { a: p(-run - 30), b: p(70), r: 12 };
});
/** Every road and run on the mountain as straight pieces. */
const lanesOf = (w: World): Line[] => w.roads.flatMap(({ line, width = 6 }) => line.slice(1).flatMap(([x, n], i): Line[] => {
  const [px, pn] = line[i]; return Math.max(x, px) < 2700 || Math.max(n, pn) < 2900 ? [] : [{ a: [px, -pn], b: [x, -n], r: width / 2 }];
}));
/** Metres from the nearest edge, negative on top of one. */
const room = (lines: Line[], x: number, z: number) => lines.reduce((m, l) => Math.min(m, fromLine(l, x, z) - l.r), 1e9);

interface Tower { s: number; y: number; x: number; z: number; ground: number }
/** One lift. Everything that moves, hangs or is drawn reads the same rope, sampled once per metre along the ground. */
class Rope {
  readonly length: number; readonly yaw: number; readonly rope: Float32Array; readonly towers: Tower[]; /** Seconds for a chair to come round. */ readonly period: number; readonly chairs: number; readonly on: number; readonly off: number;
  private fx: number; private fz: number; private path: Float32Array; private ticks: number;
  /** Packed snow at the bottom station. */ readonly base: number;
  /** `top` is the snow level to share when the top station stands beside another lift. */
  constructor(w: World, readonly plan: Plan, lanes: Line[], top?: number) {
    const [ax, an] = plan.from, [bx, bn] = plan.to, L = (this.length = Math.hypot(bx - ax, bn - an));
    this.fx = (bx - ax) / L; this.fz = (an - bn) / L; this.yaw = Math.atan2(bx - ax, bn - an);
    this.base = this.level(w, -LANE - 1, LEVEL + 3); this.level(w, L - LEVEL - 3, L + LANE + 1, top);
    this.towers = this.place(w, lanes);
    this.rope = this.string([{ s: 0, y: this.deck(w, 0) }, { s: LEVEL, y: this.deck(w, 0) }, ...this.towers, { s: L - LEVEL, y: this.deck(w, L) }, { s: L, y: this.deck(w, L) }]);
    for (const t of this.towers) t.y = this.height(t.s);
    // Time round the loop: slow through the stations, quick on the line, like a real detachable chair.
    const arc = Math.PI * LANE, whole = 2 * (L + arc), n = Math.ceil(whole / 0.4), at = new Float64Array(n + 1), p = this.point(0), q = [...p];
    for (let i = 1; i <= n; i++) {
      this.point((i / n) * whole, p); const u = ((i - 0.5) / n) * whole, up = u < L ? u : u - L - arc, d = Math.min(up, L - up);
      at[i] = at[i - 1] + Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) / lerp(SLOW, FAST, smooth(LEVEL, LEVEL + 28, d)); q.splice(0, 4, ...p);
    }
    const when = (u: number) => at[Math.round((u / whole) * n)];
    this.period = at[n]; this.chairs = Math.round(this.period / GAP); this.on = when(LOAD); this.off = when(L - LOAD);
    this.ticks = Math.ceil(this.period * 10); this.path = new Float32Array((this.ticks + 1) * 4);
    for (let i = 0, k = 0; i <= this.ticks; i++) {
      const t = (i / this.ticks) * this.period; while (k < n - 1 && at[k + 1] < t) k++;
      this.point(((k + clamp((t - at[k]) / (at[k + 1] - at[k]), 0, 1)) / n) * whole, p); this.path.set(p, i * 4);
    }
  }
  /** From metres up the line and to its right, to the world. */
  at(s: number, side = 0) { const [x, n] = this.plan.from; return { x: x + this.fx * s - this.fz * side, z: -n + this.fz * s + this.fx * side }; }
  height(s: number) { const m = clamp(s, 0, this.length), i = Math.min(m | 0, this.rope.length - 2), last = i === this.rope.length - 2; return lerp(this.rope[i], this.rope[i + 1], last ? (m - i) / (this.length - i) : m - i); }
  /** Rope `u` metres round the loop as x, y, z and yaw. It starts up from the bottom wheel. */
  private point(u: number, out = [0, 0, 0, 0]) {
    const L = this.length, arc = Math.PI * LANE, back = u >= L + arc, v = back ? u - L - arc : u, a = clamp((v - L) / LANE, 0, Math.PI), k = back ? -1 : 1;
    const s = Math.min(v, L) + LANE * Math.sin(a), p = this.at(back ? L - s : s, this.plan.side * k * LANE * Math.cos(a));
    out[0] = p.x; out[1] = this.height(back ? L - s : s); out[2] = p.z; out[3] = this.yaw - this.plan.side * (a + (back ? Math.PI : 0)); return out;
  }
  /** Where a chair hangs from the rope: x, y, z and yaw. */
  hang(chair: number, time: number, out: number[]) {
    const f = this.phase(chair, time) / this.period * this.ticks, i = Math.min(f | 0, this.ticks - 1), k = f - i, o = i * 4;
    for (let j = 0; j < 4; j++) out[j] = lerp(this.path[o + j], this.path[o + 4 + j], k); return out;
  }
  /** Seconds since this chair last left the bottom wheel. */
  phase(chair: number, time: number) { const t = (time + (chair * this.period) / this.chairs) % this.period; return t < 0 ? t + this.period : t; }
  private deck(w: World, s: number) { const p = this.at(s); return height(w, p.x, p.z) + HANG + 0.3; }
  /** Pack level snow under a station, leaving the runs and roads as they are. */
  private level(w: World, from: number, to: number, share?: number) {
    const a = this.at(from), b = this.at(to), line: Line = { a: [a.x, a.z], b: [b.x, b.z], r: 7 }, R = line.r + 9; let y = share ?? 0;
    if (share === undefined) for (let i = 0; i <= 8; i++) { const p = this.at(lerp(from, to, i / 8)); y += height(w, p.x, p.z) / 9; }
    const cell = (v: number, o: number) => Math.floor((v - o) / w.cell);
    for (let j = cell(Math.min(a.z, b.z) - R, w.z0); j <= cell(Math.max(a.z, b.z) + R, w.z0); j++) for (let i = cell(Math.min(a.x, b.x) - R, w.x0); i <= cell(Math.max(a.x, b.x) + R, w.x0); i++) {
      const o = j * w.cols + i, d = fromLine(line, w.x0 + (i + 0.5) * w.cell, w.z0 + (j + 0.5) * w.cell); if (d > R || (w.kind[o] !== SNOW && w.kind[o] !== FOREST && w.kind[o] !== PAD)) continue;
      w.h[o] = lerp(y, w.h[o], smooth(line.r, R, d)); if (d < line.r) w.kind[o] = PAD;
    }
    return y;
  }
  /** The fewest, shortest towers that keep boots clear of the snow, and none on a run, a road or a landing. */
  private place(w: World, lanes: Line[]): Tower[] {
    const L = this.length, low = new Float32Array(Math.ceil(L) + 1), free = new Uint8Array(low.length), a = this.at(0), b = this.at(L), own: Line = { a: [a.x, a.z], b: [b.x, b.z], r: 0 };
    lanes = lanes.filter(l => fromLine(own, (l.a[0] + l.b[0]) / 2, (l.a[1] + l.b[1]) / 2) < Math.hypot(l.a[0] - l.b[0], l.a[1] - l.b[1]) / 2 + l.r + 12);
    for (let s = 0; s < low.length; s++) {
      const p = this.at(s), off = room(lanes, p.x, p.z), fly = room(jumps, p.x, p.z), end = Math.max(0, Math.min(s, L - s) - LEVEL); let land = -1e9;
      for (const side of [-LANE - 1.8, -LANE, -LANE + 1.8, LANE - 1.8, LANE, LANE + 1.8]) { const q = this.at(s, side); land = Math.max(land, height(w, q.x, q.z)); }
      low[s] = land + HANG + Math.min(fly < 4 ? 11 : off < 5 ? 8 : 5.5, 0.2 + end * 0.14); free[s] = Number(off > 3.5 && fly > 2 && end > 8 && !w.nearbyHouses(p.x, p.z).length);
    }
    interface Step { s: number; y: number; cost: number; slope: number; from: number }
    const steps: Step[] = [{ s: LEVEL, y: this.deck(w, 0), cost: 0, slope: 0, from: -1 }];
    const reach = (s: number, y: number, extra: number) => {
      const best: Step = { s, y, cost: Infinity, slope: 0, from: -1 };
      for (let i = steps.length - 1; i >= 0 && s - steps[i].s < 260; i--) {
        const a = steps[i], span = s - a.s; if (span < 16) continue; const slope = (y - a.y) / span, bend = i ? slope - a.slope : 0;
        let cost = a.cost + extra + (span / 85 - 1) ** 2 * 0.6 + Math.max(0, bend) * 5 + Math.abs(bend) * 0.6;
        for (let d = 2; d < span && cost < best.cost; d += 3) cost += Math.max(0, low[Math.round(a.s + d)] + 0.3 - a.y - slope * d + sag(span, d)) * 20;
        if (cost < best.cost) { best.cost = cost; best.slope = slope; best.from = i; }
      }
      return best;
    };
    for (let s = 18; s < L - 18; s += 6) if (free[s]) { const p = this.at(s), y = height(w, p.x, p.z), next = [7.5, 10.5, 12.5, 15, 18, 22].map(h => reach(s, y + h, 1 + (h / 15) ** 2 * 0.7)); steps.push(...next.filter(n => n.cost < Infinity)); }
    const out: Tower[] = []; for (let i = reach(L - LEVEL, this.deck(w, L), 0).from; i > 0; i = steps[i].from) { const { s, y } = steps[i], p = this.at(s); out.unshift({ s, y, ...p, ground: height(w, p.x, p.z) }); }
    return out;
  }
  private string(on: { s: number; y: number }[]) {
    const out = new Float32Array(Math.ceil(this.length) + 1);
    for (let s = 0, k = 0; s < out.length; s++) { const m = Math.min(s, this.length); while (k < on.length - 2 && on[k + 1].s < m) k++; const a = on[k], b = on[k + 1], span = b.s - a.s; out[s] = lerp(a.y, b.y, (m - a.s) / span) - (span > LEVEL + 1 ? sag(span, m - a.s) : 0); }
    for (let i = 0; i < 2; i++) blur(out, 2, true); return out;  // the row of sheaves on a tower bends the rope gently
  }
}
/** How far the rope hangs down, `d` metres into a span. */
const sag = (span: number, d: number) => 0.0005 * d * (span - d);

/** A double chair. The origin is where a seated person of the game stands, so their hips land on the cushion; the front is -z. */
function chair() {
  const b = new Build(); b.box(0, 0.45, -0.08, 3.4, 0.16, 1.02, 0xffffff).bar([0, 0.72, 0.47], [0, 1.7, 0.66], 3.4, 0.12, 0xffffff);
  for (const s of [-1, 1]) b.bar([s * 1.72, 0.44, 0.5], [s * 1.72, 1.8, 0.72], 0.12, 0.12, DARK).bar([s * 1.72, 1.12, 0.6], [s * 1.72, 1.12, -0.5], 0.14, 0.12, DARK).bar([s * 1.72, 0.44, -0.5], [s * 1.72, 1.12, -0.5], 0.1, 0.1, DARK).bar([s * 1.62, 1.8, 0.72], [s * 1.62, 3.15, -0.2], 0.08, 0.08, STEEL);
  return b.bar([-1.66, 3.15, -0.2], [1.66, 3.15, -0.2], 0.1, 0.1, STEEL).bar([-1.72, 0.42, 0.5], [1.72, 0.42, 0.5], 0.14, 0.14, DARK).bar([0, 0.42, 0.52], [0, 3.5, 0.92], 0.18, 0.18, DARK).bar([0, 3.45, 0.92], [0, 4.5, 0.12], 0.18, 0.18, DARK).box(0, 4.4, 0, 0.2, 0.6, 0.2, DARK).box(0, HANG - 0.14, 0, 0.3, 0.28, 0.9, STEEL).geometry();
}
function wheel() {
  const b = new Build().round(0, -0.12, 0, LANE, LANE, 0.3, 24, DARK).round(0, 0.18, 0, LANE - 0.3, LANE - 0.3, 0.04, 24, STEEL).round(0, 0.2, 0, 0.8, 0.8, 0.22, 10, GOLD);
  for (let i = 0; i < 3; i++) { const a = (i * Math.PI) / 3, x = Math.cos(a) * 2.2, z = Math.sin(a) * 2.2; b.bar([-x, 0.24, -z], [x, 0.24, z], 0.3, 0.1, WHITE).bar([-x, -0.15, -z], [x, -0.15, z], 0.3, 0.1, WHITE); }
  return b.geometry();
}
/** One picture on several boards. Without a page, as in the tests, boards stay blank. */
function boards(text: string, sub: string, paint: string, at: { x: number; y: number; z: number; yaw: number; wide: number }[]) {
  const all = at.map(({ x, y, z, yaw, wide }) => new THREE.PlaneGeometry(wide, wide / 6.4).rotateY(yaw).translate(x, y, z));
  return new THREE.Mesh(mergeGeometries(all), new THREE.MeshStandardMaterial({ map: typeof document === "undefined" ? null : sign(text, sub, paint, "#fff6e0", 1024, 160), roughness: 0.5 }));
}
const solid = (b: Build) => { const m = new THREE.Mesh(b.geometry(), plastic()); m.castShadow = m.receiveShadow = true; return m; };

/** The two chairlifts of Hahns Peak with their stations, the trail markers and the park. Make it before the Stage and the trail: it packs the snow under the stations and fells the trees below the rope. */
export class Chairlifts {
  readonly loading: { x:number; z:number; y:number; text:string; close:number }[];
  readonly group = new THREE.Group(); readonly solids: Circle[] = []; readonly lifts: readonly Rope[];
  private chairs: THREE.InstancedMesh[]; private wheels: THREE.InstancedMesh; private now = [0, 0, 0, 0]; private m = new THREE.Matrix4();
  constructor(w: World) {
    const lanes = lanesOf(w); const lookout = new Rope(w, PLANS[1], lanes); this.lifts = [new Rope(w, PLANS[0], lanes, lookout.base), lookout];
    this.loading = this.lifts.map((l,i) => {
      const {x,z} = l.at(LOAD,l.plan.side * LANE);
      return {x,z,y:height(w,x,z)+3, text:i === 0 ? "Village Express" : "Lookout Chair", close:8};
    });
    const seat = chair(), paint = plastic({ roughness: 0.4 });
    this.chairs = this.lifts.map(l => {
      for (let s = -14; s < l.length + 14; s += 6) clearTrees(w, { ...l.at(s), r: s < 20 || s > l.length - 20 ? 15 : 8.5 });
      const m = new THREE.InstancedMesh(seat, paint, l.chairs), c = new THREE.Color(), mid = l.at(l.length / 2), ends = [l.height(0), l.height(l.length)];
      for (let k = 0; k < l.chairs; k++) m.setColorAt(k, c.set(k % 9 ? l.plan.color : GOLD));
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.castShadow = m.receiveShadow = true;
      m.boundingSphere = new THREE.Sphere(new THREE.Vector3(mid.x, (ends[0] + ends[1]) / 2, mid.z), Math.hypot(l.length, ends[1] - ends[0]) / 2 + 60);
      this.group.add(m, ...this.build(w, l)); return m;
    });
    this.wheels = new THREE.InstancedMesh(wheel(), plastic(), this.lifts.length * 2); this.wheels.castShadow = true; this.wheels.frustumCulled = false; this.group.add(this.wheels);
    this.group.add(...this.trails(w, lanes)); this.update(0);
  }
  private build(w: World, l: Rope) {
    const b = new Build(), glow = new Build(), line = new Build(), { plan, length: L, yaw } = l, put = (s: number, side = 0, y?: number) => { const p = l.at(s, side); return b.at(p.x, y ?? height(w, p.x, p.z), p.z, -yaw); };
    const block = (s: number, side: number, r: number, up: number) => { const p = l.at(s, side); this.solids.push({ ...p, r, top: height(w, p.x, p.z) + up }); };
    // The rope, drawn from the same samples the chairs follow, in short pieces where it bends.
    for (const side of [-LANE, LANE]) for (let s = 0, e = 0; s < L; s = e) { e = Math.min(L, s + clamp(Math.min(s, L - s, ...l.towers.map(t => Math.abs(t.s - s))) - 12, 1.5, 10)); const p = l.at(s, side), q = l.at(e, side); line.bar([p.x, l.height(s), p.z], [q.x, l.height(e), q.z], 0.13, 0.13, 0x1b1d22); }
    l.towers.forEach((t, i) => {
      const up = t.y - t.ground; b.at(t.x, t.ground, t.z, -yaw).round(0, -3, 0, 0.62, 0.42, up + 3.9, 10, STEEL).box(0, -1, 0, 1.7, 1.25, 1.7, 0x6b7078, true).round(0, 0.25, 0, 0.85, 0.85, 2.1, 10, i % 2 ? ORANGE : GOLD);
      b.box(0, up + 0.75, 0, LANE * 2 + 1.5, 0.42, 0.55, plan.color).box(0, up + 1.17, 0, LANE * 2 + 1.5, 0.12, 0.6, WHITE).box(0, up - 1.6, 0.5, 1.1, 0.9, 0.08, WHITE).box(0, up - 1.45, 0.55, 0.62, 0.6, 0.06, plan.color);
      for (const s of [-1, 1]) { b.box(s * LANE, up + 0.38, 0, 0.26, 0.4, 3.4, DARK); for (let k = -2; k <= 2; k++) b.box(s * LANE, up + 0.07, k * 0.72, 0.16, 0.32, 0.46, GOLD); }
      for (let y = 2.6; y < up - 2; y += 0.7) b.box(0, y, 0.62, 0.5, 0.07, 0.07, DARK); for (const s of [-1, 1]) b.bar([s * 0.25, 2.5, 0.62], [s * 0.25, up - 1.8, 0.62], 0.06, 0.06, DARK);
      this.solids.push({ x: t.x, z: t.z, r: 0.9, top: t.y + 1.3 });
    });
    const faces: { x: number; y: number; z: number; yaw: number; wide: number }[] = [];
    for (const [end, way] of [[0, 1], [L, -1]] as const) {
      // Both posts stand between the ropes and carry a long shell over the wheel. `way` points from the wheel down the line.
      const y = l.height(end), mid = end + way * 3.4, long = 15;
      for (const s of [0, 8.4]) { const at = end + way * s, p = l.at(at), g = height(w, p.x, p.z); put(at).box(0, -2, 0, 0.9, y - g + 2.6, 0.9, STEEL).box(0, -0.4, 0, 1.3, 0.8, 1.3, 0x6b7078); block(at, 0, 0.8, y - g + 2); }
      put(mid, 0, y).box(0, 0.6, 0, LANE * 2 + 2.6, 0.35, long, DARK).box(0, 0.95, 0, LANE * 2 + 2.5, 1.45, long - 0.2, plan.color).box(0, 1.55, 0, LANE * 2 + 2.56, 0.18, long - 0.1, GOLD).box(0, 2.4, 0, LANE * 2 + 2.9, 0.4, long + 0.4, WHITE).box(0, 2.8, 0, 2.6, 0.45, long - 3, WHITE, true);
      { const p = l.at(mid); glow.at(p.x, y, p.z, -yaw); for (const s of [-1, 1]) for (let k = -2; k <= 2; k++) glow.box(s * 1.4, 0.5, k * 2.8, 0.3, 0.1, 1.6, 0xffffff); }
      for (const s of [-1, 1]) faces.push({ ...l.at(mid, s * (LANE + 1.32)), y: y + 1.72, yaw: -yaw + (s * Math.PI) / 2, wide: 9 });
      faces.push({ ...l.at(mid - way * (long / 2 + 0.03)), y: y + 1.72, yaw: -yaw + (way > 0 ? 0 : Math.PI), wide: 7.2 });
      // The line to stand on, or to stand up at.
      const stop = end + way * LOAD, side = plan.side; put(stop, side * LANE).box(0, -0.2, 0, 3.6, 0.26, 0.5, way > 0 ? ORANGE : 0x2c9a57); for (const s of [-1, 1]) b.box(s * 1.9, -0.2, 0, 0.3, 1, 0.3, GOLD);
      for (const [s, c] of [[-4, plan.color], [0, GOLD], [4, 0x0d7f86]] as const) put(end - way * 5.6, s).box(0, -1, 0, 0.14, 6.4, 0.14, WHITE).box(0.75, 4.2, 0, 1.4, 1.1, 0.08, c);
    }
    // Down at the bottom: the operator's hut, a rack of skis, a bench and a rope to queue along.
    const out = plan.side; put(-10.5).box(0, -1.5, 0, 3.8, 1.6, 3.6, 0x7d848e); for (let i = 0; i < 4; i++) b.box(0, 0.1 + i * 0.72, 0, 3.4 - (i % 2) * 0.1, 0.7, 3.2 - (i % 2) * 0.1, i % 2 ? WOOD : 0x774c2b);
    b.box(0, 2.98, 0, 4.2, 0.24, 4, plan.color).box(0, 3.22, 0, 4, 0.3, 3.8, WHITE, true).box(out * 1.72, 0.1, 0.8, 0.12, 2.1, 1, DARK).box(0.9, 3.5, 0.9, 0.5, 1.1, 0.5, 0x6b5d57); block(-10.5, 0, 2.1, 4);
    { const p = l.at(-10.5); glow.at(p.x, height(w, p.x, p.z), p.z, -yaw).box(0, 1.35, -1.62, 2.2, 0.95, 0.08, 0xffffff).box(out * 1.72, 1.35, -0.7, 0.08, 0.95, 1, 0xffffff); }
    put(-9.5, out * 6.5); for (const s of [-1, 1]) b.box(s * 1.8, -0.6, 0, 0.2, 1.9, 0.2, WOOD); b.box(0, 1.1, 0, 4, 0.16, 0.24, WOOD);
    [ORANGE, 0x0d7f86, GOLD, 0x2a55c8, 0x7c3f98].forEach((c, i) => { for (const s of [-0.13, 0.13]) b.bar([-1.4 + i * 0.7 + s, 0, 0.45], [-1.4 + i * 0.7 + s, 2.5, -0.1], 0.2, 0.07, c); }); block(-9.5, out * 6.5, 1.2, 2);
    put(-14.8).box(0, 0.45, 0, 2.6, 0.14, 0.7, WOOD).box(-1, -0.4, 0, 0.2, 0.85, 0.6, DARK).box(1, -0.4, 0, 0.2, 0.85, 0.6, DARK).box(0, 0.8, -0.36, 2.6, 0.5, 0.12, WOOD); block(-14.8, 0, 1.1, 1.4);
    for (let i = 0; i < 4; i++) { const s = 1.5 - i * 2; put(s, out * 5.4).box(0, -0.5, 0, 0.16, 1.7, 0.16, i % 2 ? WHITE : plan.color); if (i) b.bar([0, 1, 0], [0, 1, -2], 0.07, 0.07, ORANGE); }
    return [solid(b), solid(line), new THREE.Mesh(glow.geometry(), glowMat(0xffc870, 2)), boards(plan.name, plan.sub, plan.paint, faces)];
  }
  /** Coloured posts down both edges of every run, its name at the top, and the rails and boxes. */
  private trails(w: World, lanes: Line[]) {
    const b = new Build(), park = parkRails(w), out: THREE.Object3D[] = [], spots: [x: number, z: number, yaw: number, color: number][] = [];
    const rails = park.map((r): Line => ({ a: [r.x, r.z], b: [r.x + r.fx * r.length, r.z + r.fz * r.length], r: 1 }));
    const stations = this.lifts.flatMap(l => [l.at(0), l.at(l.length), ...l.towers]), open = (x: number, z: number, gap: number) => room(lanes, x, z) > gap && room(jumps, x, z) > -4 && room(rails, x, z) > 6 && stations.every(p => Math.hypot(p.x - x, p.z - z) > 19);
    for (const { road, x, z, spacing } of w.beds) {
      const look = RUNS[road.name]; if (!look) continue; const half = (road.width ?? 24) / 2; let named = false;
      for (let i = 1, next = 5; i < x.length - 1; i++) {
        const dx = x[i + 1] - x[i - 1], dz = z[i + 1] - z[i - 1], d = Math.hypot(dx, dz), tx = dx / d, tz = dz / d, yaw = Math.atan2(-tx, -tz), beside = (off: number): Place => [x[i] - tz * off, z[i] + tx * off];
        if (!named && i * spacing > 14) for (const s of [1, -1]) {
          const [px, pz] = beside(s * (half + 5)); if (!open(px, pz, 4)) continue; named = true;
          const y = Math.max(...[-3.3, 0, 3.3].map(e => height(w, px + Math.cos(yaw) * e, pz - Math.sin(yaw) * e))); b.at(px, y, pz, yaw); for (const e of [-2.6, 2.6]) { b.box(e, -5, -0.3, 0.35, 8.4, 0.35, WOOD); this.solids.push({ x: px + Math.cos(yaw) * e, z: pz - Math.sin(yaw) * e, r: 0.3, top: y + 3.6 }); }
          b.box(0, 1.9, -0.02, 6.6, 1.3, 0.22, DARK).box(0, 3.2, 0, 6.8, 0.22, 0.6, WHITE, true); out.push(boards(road.name.toUpperCase(), look.sub, look.paint, [{ x: px + Math.sin(yaw) * 0.12, y: y + 2.55, z: pz + Math.cos(yaw) * 0.12, yaw, wide: 6.3 }])); break;
        }
        if (i < next) continue; next = i + Math.round(54 / spacing); for (const s of [-1, 1]) { const [px, pz] = beside(s * (half + 1.2)); if (open(px, pz, 0.6)) spots.push([px, pz, yaw, look.color]); }
      }
    }
    const post = new Build().box(0, -1, 0, 0.16, 3.1, 0.16, DARK).put([[0, 1.45, -0.1], [0.62, 2.1, -0.1], [0, 2.75, -0.1], [-0.62, 2.1, -0.1], [0, 1.45, 0.1], [0.62, 2.1, 0.1], [0, 2.75, 0.1], [-0.62, 2.1, 0.1]], [[0, 3, 2, 1], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]], 0xffffff);
    const posts = new THREE.InstancedMesh(post.geometry(), plastic(), spots.length), c = new THREE.Color(); posts.castShadow = true;
    spots.forEach(([x, z, yaw, color], i) => { posts.setMatrixAt(i, this.m.makeRotationY(yaw).setPosition(x, height(w, x, z), z)); posts.setColorAt(i, c.set(color)); }); out.push(posts);
    for (const r of park) {
      const box = r.width > 1, thick = box ? 0.3 : 0.2, p = (s: number, side = 0, up = 0): [number, number, number] => [r.x + r.fx * s - r.fz * side, r.y + (r.rise * s) / r.length + up, r.z + r.fz * s + r.fx * side]; b.at();
      b.bar(p(0, 0, -thick / 2), p(r.length, 0, -thick / 2), r.width, thick, box ? 0x2a55c8 : GOLD);
      if (box) for (const s of [-1, 1]) b.bar(p(0, s * (r.width / 2 + 0.05), -0.08), p(r.length, s * (r.width / 2 + 0.05), -0.08), 0.12, 0.2, WHITE);
      for (let s = 1; s < r.length; s += box ? 3.2 : 4.4) for (const e of box ? [-0.6, 0.6] : [0]) { const [x, y, z] = p(s, e, -thick - 0.02), foot = height(w, x, z) - 0.8; b.box(x, foot, z, 0.22, Math.max(0.1, y - foot), 0.22, DARK); }
      for (const [s, color] of [[0.35, ORANGE], [r.length - 0.35, 0x2c9a57]] as const) b.bar(p(s - 0.3, 0, -thick / 2 - 0.02), p(s + 0.3, 0, -thick / 2 - 0.02), r.width + 0.3, thick + 0.02, color);
    }
    out.push(solid(b)); return out;
  }
  /** Move every chair to where it is at this time, in the same seconds as `board` and `seat`. */
  update(time: number) {
    const p = this.now;
    this.lifts.forEach((l, i) => {
      const mesh = this.chairs[i], a = mesh.instanceMatrix.array;
      for (let k = 0, o = 0; k < l.chairs; k++, o += 16) { l.hang(k, time, p); const c = Math.cos(p[3]), s = Math.sin(p[3]); a[o] = c; a[o + 2] = s; a[o + 5] = 1; a[o + 8] = -s; a[o + 10] = c; a[o + 12] = p[0]; a[o + 13] = p[1] - HANG; a[o + 14] = p[2]; a[o + 15] = 1; }
      mesh.instanceMatrix.needsUpdate = true;
      const turn = l.plan.side * ((time * FAST) / LANE) % (Math.PI * 2); [0, l.length].forEach((s, e) => { const q = l.at(s); this.wheels.setMatrixAt(i * 2 + e, this.m.makeRotationY(turn).setPosition(q.x, l.height(s), q.z)); });
    });
    this.wheels.instanceMatrix.needsUpdate = true;
  }
  /** The lift whose loading line is within a few steps, or null. */
  near(x: number, z: number): number | null { const i = this.loading.findIndex(p => Math.hypot(p.x - x, p.z - z) < 9); return i < 0 ? null : i; }
  /** The next chair to reach the loading line: which one, when it does, and when it comes to the top. */
  board(lift: number, time: number): { chair: number; start: number; end: number } {
    const l = this.lifts[lift]; let chair = 0, wait = Infinity;
    for (let k = 0; k < l.chairs; k++) { const t = (l.on - l.phase(k, time) + l.period) % l.period; if (t < wait) { wait = t; chair = k; } }
    return { chair, start: time + wait, end: time + wait + l.off - l.on };
  }
  /** Where a person sits on this chair. `side` is -1 for the left half, 1 for the right and 0 for the middle. */
  seat(lift: number, chair: number, time: number, side = 0): { x: number; y: number; z: number; yaw: number } {
    const [x, y, z, yaw] = this.lifts[lift].hang(chair, time, this.now); return { x: x + Math.cos(yaw) * side * ELBOW, y: y - HANG, z: z + Math.sin(yaw) * side * ELBOW, yaw };
  }
  /** Where to stand after the ride: beside the next lift, or at the top of the Lookout Chutes. */
  exit(lift: number): { x: number; z: number; yaw: number } { const { out: [x, n], look: [tx, tn] } = this.lifts[lift].plan; return { x, z: -n, yaw: Math.atan2(tx - x, tn - n) }; }
}

const RUNS: Record<string, { color: number; paint: string; sub: string }> = {
  "Lookout Chutes": { color: 0x23272f, paint: "#15181d", sub: "◆ ◆   EXPERTS ONLY" }, "Bowl Run": { color: 0x2a6fe0, paint: "#1f4fa8", sub: "■   TO THE VILLAGE" },
  "Rabbit Ears Park": { color: 0xff8a1f, paint: "#c4511a", sub: "JUMPS  ·  RAILS  ·  BOXES" }, "Village Link": { color: 0x2c9a57, paint: "#1f6b4a", sub: "●   EASY WAY HOME" },
};
/** `x`, `z` and `y` are the middle of the near end, on top. `length` is measured level, along `fx`, `fz`; `rise` is how much higher the far end is, so it is negative downhill. */
export interface ParkRail { x: number; z: number; y: number; fx: number; fz: number; length: number; rise: number; name: string; width: number }
export function parkRails(w: World): ParkRail[] {
  return (mountain.rails as [number, number, number, number, string][]).map(([x, n, face, length, kind]) => {
    const a = (face * Math.PI) / 180, fx = Math.sin(a), fz = -Math.cos(a), z = -n, box = kind === "box", width = box ? 1.8 : 0.5, ground = (s: number) => Math.max(...[-1, 0, 1].map(k => height(w, x + fx * s - (fz * k * width) / 2, z + fz * s + (fx * k * width) / 2)));
    const from = ground(0), rise = ground(length) - from; let bump = 0; for (let s = 0; s <= length; s++) bump = Math.max(bump, ground(s) - from - (rise * s) / length);  // straight, so it stands clear of the highest snow under it
    return { x, z, y: from + bump + (box ? 0.55 : 0.7), fx, fz, length, rise, name: box ? "Park box" : "Park rail", width };
  });
}
