import * as THREE from "three";
import { Build } from "./build";
import type { Spot } from "./extras";
import { bands, LANES } from "./roster";
import { around, type Zone } from "./spots";
import { clamp, damp, rng, wrapAngle } from "./util";
import { leg, mammal, Species } from "./wildlife";
import { edge, FOREST, height, key, kindAt, N, SNOW, type World } from "./world";

export const BREEDS = ["thoroughbred", "paint", "draft", "friesian"] as const;
export type Breed = (typeof BREEDS)[number];
export const HORSE_NAMES: Record<Breed, string> = { thoroughbred: "Thoroughbred", paint: "Paint horse", draft: "Draft horse", friesian: "Friesian horse" };
const isBreed = (k: Kind): k is Breed => BREEDS.some(b => b === k);
type Kind = Breed | "moose" | "bear" | "antelope";
interface Habit { guide: string; text: string; n: [number, number]; walk: number; run: number; near: number; color: string }
const HABITS: Record<Kind, Habit> = {
  thoroughbred: { guide: "Horse", text: "Wild Thoroughbreds", n: [5, 7], walk: 2.4, run: 17, near: 80, color: "#b9783f" },
  paint: { guide: "Horse", text: "Wild Paint horses", n: [5, 7], walk: 2.2, run: 14, near: 80, color: "#b9783f" },
  draft: { guide: "Horse", text: "Wild Draft horses", n: [4, 5], walk: 1.8, run: 10, near: 80, color: "#b9783f" },
  friesian: { guide: "Horse", text: "Wild Friesian horses", n: [4, 6], walk: 2.2, run: 13, near: 80, color: "#b9783f" },
  moose: { guide: "Moose", text: "Wild moose", n: [1, 3], walk: 1.6, run: 6, near: 90, color: "#5b3a26" },
  bear: { guide: "Black bear", text: "Black bear with cubs", n: [2, 3], walk: 1.7, run: 7, near: 90, color: "#8a4b22" },
  antelope: { guide: "Pronghorn", text: "Pronghorn herd", n: [7, 11], walk: 2, run: 19, near: 110, color: "#e0a457" },
};
const KINDS = Object.keys(HABITS) as Kind[], tame = (k: Kind) => k === "moose" || k === "bear";

interface Shape { coat: number; mane: number; hoof: number; leg: number; wide: number; deep: number; long: number; rise: number; neck: number; limb: number; feather?: number; flowing?: true; white?: "star" | "blaze"; patch?: number }
const SHAPES: Record<Breed, Shape> = {
  thoroughbred: { coat: 0x7d3d1c, mane: 0x17120f, hoof: 0x17120f, leg: 1.85, wide: 0.7, deep: 0.78, long: 2.2, rise: 1.02, neck: 0.36, limb: 0.21, white: "star" },
  paint: { coat: 0xf3ece0, mane: 0x6e3417, hoof: 0x5a4a3c, leg: 1.5, wide: 0.86, deep: 0.86, long: 2.05, rise: 0.8, neck: 0.44, limb: 0.26, white: "blaze", patch: 0x8a451f },
  draft: { coat: 0xc88f4e, mane: 0xf4e6c4, hoof: 0x4a3a2c, leg: 1.62, wide: 1.28, deep: 1.2, long: 2.6, rise: 0.86, neck: 0.66, limb: 0.4, feather: 0xf6f1e6, white: "blaze" },
  friesian: { coat: 0x14151a, mane: 0x2b2d36, hoof: 0x0b0b0e, leg: 1.62, wide: 0.96, deep: 0.94, long: 2.1, rise: 1.2, neck: 0.5, limb: 0.29, feather: 0x2b2d36, flowing: true },
};
export function wildHorse(breed: Breed, count: number) {
  const { coat, mane, hoof, leg: L, wide: W, deep: H, long: D, rise, neck, limb, feather, flowing, white, patch } = SHAPES[breed], b = new Build(), top = L - 0.07 + H, front = -0.36 * D, y = top + rise, z = front - 0.62, back = 0.1 + D / 2, big = neck / 0.42;
  b.box(0, L - 0.07, 0.1, W, H, D, coat).box(0, L - 0.02, front, W * 0.88, H * 1.06, 0.62, coat).box(0, L + 0.02, back - 0.34, W * 1.03, H, 0.66, coat);
  b.bar([0, top - H * 0.36, front], [0, y, z], neck, neck * 1.5, coat).box(0, y - 0.19, z - 0.22, 0.44 * big, 0.5, 0.62, coat).box(0, y - 0.29, z - 0.66, 0.36 * big, 0.36, 0.5, patch ?? coat).box(0, y - 0.31, z - 0.92, 0.38 * big, 0.3, 0.14, hoof);
  b.bar([0, top - 0.02, front + neck * 0.74], [0, y + 0.25, z + neck * 0.56], 0.16, 0.28, mane).box(0, y + 0.28, z - 0.12, 0.16, 0.16, 0.42, mane);
  b.bar([0, top - 0.08, back - 0.05], [0, top - (flowing ? 1.9 : 1.25), back + (flowing ? 0.5 : 0.34)], flowing ? 0.4 : 0.2 * big, flowing ? 0.36 : 0.2, mane);
  for (const s of [-1, 1]) {
    b.box(s * 0.14 * big, y + 0.29, z + 0.04, 0.11, 0.24, 0.1, coat).box(s * 0.225 * big, y + 0.05, z - 0.32, 0.03, 0.11, 0.11, white === "blaze" || patch ? 0x111318 : 0xe9e4d8);
    if (flowing) b.bar([s * 0.29, top - 0.1, front + 0.1], [s * 0.29, y - 0.02, z + 0.12], 0.08, 0.62, mane);
    if (patch) b.box(s * W * 0.5, L + 0.12, s * 0.34 + 0.05, 0.05, H * 0.7, 0.85, patch).box(s * W * 0.47, L + 0.3, front - s * 0.04, 0.09, H * 0.55, 0.4, patch).bar([s * neck * 0.46, top + 0.1, front - 0.22], [s * neck * 0.46, y - 0.3, z + 0.12], 0.08, 0.4, patch);
  }
  if (patch) b.box(0.08, top - 0.03, back - 0.5, W * 0.8, 0.16, 0.7, patch);
  if (white) b.box(0, y + (white === "star" ? 0.12 : -0.1), z - 0.545, 0.16, white === "star" ? 0.15 : 0.4, 0.05, 0xf6f1e6); if (white === "blaze") b.box(0, y + 0.055, z - 0.68, 0.16, 0.04, 0.44, 0xf6f1e6);
  const shin = feather ? new Build().box(0, 0.25 - L, 0, limb, L, limb * 1.15, coat).box(0, 0.12 - L, 0, limb * 1.6, 0.55, limb * 1.7, feather).box(0, -L, 0, limb * 1.4, 0.2, limb * 1.55, hoof).geometry() : leg(L, limb, breed === "thoroughbred" ? 0x33201a : coat, hoof);
  return new Species(count, b.geometry(), shin, L, W * 0.32, D * 0.37);
}

interface Member { ox: number; oz: number; x: number; z: number; vx: number; vz: number; yaw: number; stride: number; size: number }
export interface Herd extends Spot { kind: Kind; home: Spot; seed: number; far: number; vx: number; vz: number; path: Spot[]; at: number; dir: 1 | -1; wait: number; run: number; all: Member[] | null; met: Set<number> }
export interface Rider extends Spot { y: number; vx: number; vz: number }
interface Site extends Spot { wood: number }
export const VIEW = 600; const WAKE = 640, SLEEP = 760, CAP = 48, GRID = 8;
export class Herds {
  readonly group = new THREE.Group(); all: Herd[] = []; sights: { human: number; text: string; guide?: string; breed?: Breed; x: number; z: number }[] = [];
  readonly apart: number; readonly sites: Site[] = [];
  private busy: Uint8Array; private cols: number; private awake: Herd[] = []; private drawn: Herd[] = []; private found = new Set<string>(); private kinds: Record<Kind, Species>;
  constructor(private w: World, taken: Zone[] = []) {
    const wide = w.cols !== N; this.apart = wide ? 420 : 280; this.cols = Math.ceil((w.cols * w.cell) / GRID); this.busy = new Uint8Array(this.cols * Math.ceil((w.rows * w.cell) / GRID)); this.keepOff(taken); this.scout(wide ? 64 : 32);
    const make = (k: Kind) => { const s = k === "moose" || k === "bear" || k === "antelope" ? mammal(k, CAP) : wildHorse(k, CAP); for (const m of s.meshes) { m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.count = 0; m.visible = false; } this.group.add(...s.meshes); return s; };
    this.kinds = { thoroughbred: make("thoroughbred"), paint: make("paint"), draft: make("draft"), friesian: make("friesian"), moose: make("moose"), bear: make("bear"), antelope: make("antelope") }; this.reset(1);
  }
  private stamp(x: number, z: number, r: number) {
    const { w, cols, busy } = this, a = (x - w.x0) / GRID, b = (z - w.z0) / GRID, q = r / GRID, rows = busy.length / cols;
    for (let j = Math.max(0, Math.floor(b - q)); j <= Math.min(rows - 1, b + q); j++) for (let i = Math.max(0, Math.floor(a - q)); i <= Math.min(cols - 1, a + q); i++) if ((i + 0.5 - a) ** 2 + (j + 0.5 - b) ** 2 <= (q + 0.7) ** 2) busy[j * cols + i] = 1;
  }
  private keepOff(taken: Zone[]) {
    const { w } = this, { level: l, track: t } = w, line = (p: Spot[], r: number) => p.slice(1).forEach((b, i) => { const a = p[i], n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 12); for (let k = 0; k <= n; k++) this.stamp(a.x + ((b.x - a.x) * k) / (n || 1), a.z + ((b.z - a.z) * k) / (n || 1), r); });
    for (let i = 0; i < w.kind.length; i++) { const k = w.kind[i] & 127; if (k !== SNOW && k !== FOREST) this.busy[Math.floor((Math.floor(i / w.cols) * w.cell) / GRID) * this.cols + Math.floor(((i % w.cols) * w.cell) / GRID)] = 1; }
    this.stamp(0, 0, 130); for (let i = 0; i < t.n; i += 6) this.stamp(t.x[i], t.z[i], t.half[i] + 34);
    for (const { road, x, z } of w.beds) for (let i = 0; i < x.length; i += 3) this.stamp(x[i], z[i], road.kind === "piste" ? 55 : (road.width ?? 6) / 2 + 24);
    for (const h of w.houses) this.stamp(h.x, h.z, Math.hypot(h.w, h.d) / 2 + 30); for (const [x, n] of w.creek) this.stamp(x, -n, 12); for (const c of taken) this.stamp(c.x, c.z, c.r + 22);
    for (const { at: [x, n] } of l.hills) this.stamp(x, -n, 50); for (const [x, n, r] of l.yards ?? []) this.stamp(x, -n, r + 40); for (const [x, n] of [...(l.tents ?? []), ...(l.docks ?? [])]) this.stamp(x, -n, 36); if (l.slide) this.stamp(l.slide[0], -l.slide[1], 150);
    if (l.route) for (const lane of LANES) line(lane.map(([x, n]) => ({ x, z: -n })), 30);
    for (const a of l.animals) if (a.kind === "skiers") line(a.run.map(([x, n]) => ({ x, z: -n })), 30); else this.stamp(a.at[0], -a.at[1], 110);
  }
  open(x: number, z: number) {
    const { w } = this; if (edge(w, x, z).past > -45 || this.busy[Math.floor((z - w.z0) / GRID) * this.cols + Math.floor((x - w.x0) / GRID)]) return false; const k = kindAt(w, x, z); return k === SNOW || k === FOREST;
  }
  private roomy(x: number, z: number) { for (const d of [0, 7, 14]) for (let k = 0; k < (d ? 12 : 1); k++) if (!this.open(x + Math.sin(k * 0.524) * d, z + Math.cos(k * 0.524) * d)) return false; return true; }
  private scout(step: number) {
    const { w } = this, r = rng(9182), R = [10, 20];
    for (let a = w.x0 + step; a < w.x0 + w.cols * w.cell; a += step) for (let b = w.z0 + step; b < w.z0 + w.rows * w.cell; b += step) {
      const x = a + (r() - 0.5) * step, z = b + (r() - 0.5) * step; if (!this.roomy(x, z)) continue; const y = height(w, x, z);
      if (!R.every(d => { for (let k = 0; k < 8; k++) { const p = x + Math.sin(k * 0.785) * d, q = z + Math.cos(k * 0.785) * d; if (Math.abs(height(w, p, q) - y) > d * 0.3) return false; } return true; })) continue;
      const wood = around(w, x, z, 14).filter(i => w.trees.size[i] > 0).length; if (wood < 7) this.sites.push({ x, z, wood });
    }
  }
  reset(seed: number) {
    if (this.w.level.route) {
      const r = rng(seed); this.all = bands(this.w, this.sites, BREEDS, r).sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z)).map(({ x, z, kind }) => this.band(kind, { x, z }, r)); return this.rest();
    }
    const r = rng(seed), { apart } = this, order = [...this.sites], blocks = new Map<number, Spot[]>(), block = (x: number, z: number) => (Math.floor(x / apart) + 512) * 1024 + Math.floor(z / apart) + 512, picked: Site[] = [];
    for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
    order.sort((a, b) => Number(a.wood > 2) - Number(b.wood > 2));
    for (const s of order) { let room = true; for (let a = -1; a <= 1 && room; a++) for (let b = -1; b <= 1 && room; b++) room = !(blocks.get(block(s.x + a * apart, s.z + b * apart)) ?? []).some(o => Math.hypot(o.x - s.x, o.z - s.z) < apart); if (!room) continue; const k = block(s.x, s.z); blocks.set(k, [...(blocks.get(k) ?? []), s]); picked.push(s); }
    const turn = Math.floor(r() * 4), kinds: Kind[] = [...KINDS.slice(turn, 4), ...KINDS.slice(0, turn), "antelope", "moose", "bear"], homes = new Map(kinds.map(k => [k, [] as Spot[]]));
    this.all = picked.sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z)).map(s => {
      let kind = kinds[5], best = -1; for (const k of kinds) { if (s.wood > 2 && !tame(k)) continue; const d = (homes.get(k) ?? []).reduce((m, o) => Math.min(m, Math.hypot(o.x - s.x, o.z - s.z)), 1e9); if (d > best) { best = d; kind = k; } }
      const home = { x: s.x, z: s.z }; homes.get(kind)?.push(home); return this.band(kind, home, r);
    }); this.rest();
  }
  private band(kind: Kind, home: Spot, r: () => number): Herd { return { ...home, kind, home, seed: Math.floor(r() * 1e9), far: 1e9, vx: 0, vz: 0, path: [], at: 0, dir: 1, wait: 0, run: 0, all: null, met: new Set<number>() }; }
  private rest() {
    this.awake = []; this.drawn = []; this.sights = []; this.found.clear(); for (const s of Object.values(this.kinds)) for (const m of s.meshes) { m.count = 0; m.visible = false; }
  }
  private wake(h: Herd) {
    const { w } = this, r = rng(h.seed), { n: [few, many] } = HABITS[h.kind], n = few + Math.floor(r() * (many - few + 1)), path = [h.home], clear = (a: Spot, b: Spot) => { const d = Math.hypot(b.x - a.x, b.z - a.z), k = Math.ceil(d / 6); let y = height(w, a.x, a.z); for (let i = 1; i <= k; i++) { const x = a.x + ((b.x - a.x) * i) / k, z = a.z + ((b.z - a.z) * i) / k, q = height(w, x, z); if (!this.roomy(x, z) || Math.abs(q - y) > (d / k) * 0.4 || around(w, x, z, 5).some(t => w.trees.size[t] > 0)) return false; y = q; } return true; };
    for (let i = 0; i < 40 && path.length < 6; i++) { const a = path[path.length - 1], c = r() * Math.PI * 2, d = 26 + r() * 40, p = { x: a.x + Math.cos(c) * d, z: a.z + Math.sin(c) * d }; if (Math.hypot(p.x - h.home.x, p.z - h.home.z) < 130 && path.every(o => Math.hypot(o.x - p.x, o.z - p.z) > 22) && clear(a, p)) path.push(p); }
    for (let i = 0; i < 72 && path.length < 2; i++) { const c = i * 0.262, d = 24 - Math.floor(i / 24) * 6, p = { x: h.home.x + Math.cos(c) * d, z: h.home.z + Math.sin(c) * d }; if (clear(h.home, p)) path.push(p); }
    const gap = h.kind === "antelope" ? 3.4 : h.kind === "bear" ? 2.6 : h.kind === "draft" ? 4.6 : 4, young = h.kind === "bear" ? 0.5 : h.kind === "moose" ? 0.8 : 0.6, heading = r() * 6.28;
    h.path = path; h.x = h.home.x; h.z = h.home.z; h.vx = h.vz = 0; h.at = 0; h.dir = 1; h.wait = r() * 6; h.run = 0;
    h.all = Array.from({ length: n }, (_, k) => { const a = k * 2.4 + heading, d = gap * Math.sqrt(k + 0.4), little = h.kind === "bear" ? k > 0 : h.kind !== "antelope" && k > 1 && k === n - 1, ox = Math.cos(a) * d, oz = Math.sin(a) * d; return { ox, oz, x: h.x + ox, z: h.z + oz, vx: 0, vz: 0, yaw: heading + (r() - 0.5) * 2.4, stride: r() * 6, size: little ? young : 0.94 + r() * 0.12 }; });
  }
  update(dt: number, riders: Rider[]) {
    const { awake, kinds } = this, n = new Map<Kind, number>(); awake.length = 0; this.drawn.length = 0;
    for (const h of this.all) {
      h.far = 1e9; for (const p of riders) h.far = Math.min(h.far, Math.hypot(p.x - h.x, p.z - h.z)); if (h.all ? h.far > SLEEP : h.far > WAKE) { h.all = null; continue; }
      if (!h.all) this.wake(h); awake.push(h);
    }
    awake.sort((a, b) => a.far - b.far);
    for (const h of awake) {
      this.roam(h, dt, riders); const from = n.get(h.kind) ?? 0, body = kinds[h.kind]; if (h.far > VIEW || !h.all || from + h.all.length > CAP) continue; n.set(h.kind, from + h.all.length); this.drawn.push(h); const { run } = HABITS[h.kind];
      h.all.forEach((a, k) => { const v = Math.hypot(a.vx, a.vz), go = clamp(v / Math.min(12, run), 0, 1); body.pose(from + k, a.x, height(this.w, a.x, a.z) + Math.abs(Math.sin(a.stride)) * 0.35 * go, a.z, a.yaw, a.size, a.stride, 0.3 * Math.min(1, v) + 0.4 * go, Math.sin(a.stride * 2) * 0.07 * go); });
    }
    for (const k of KINDS) { const shown = n.get(k) ?? 0, [body, legs] = kinds[k].meshes; body.count = shown; legs.count = shown * 4; body.visible = legs.visible = shown > 0; if (shown) kinds[k].flush(); }
  }
  private roam(h: Herd, dt: number, riders: Rider[]) {
    const { w } = this, { guide, text, walk, run, near } = HABITS[h.kind]; let scare: Rider | null = null;
    riders.forEach((p, human) => {
      const d = Math.hypot(p.x - h.x, p.z - h.z); if (d < near && !h.met.has(human)) { h.met.add(human); const known = this.found.has(guide + human); this.found.add(guide + human); if (!known || guide === "Horse") this.sights.push({ human, text, guide: known ? undefined : guide, breed: isBreed(h.kind) ? h.kind : undefined, x: h.x, z: h.z }); }
      if (d < (Math.hypot(p.vx, p.vz) > 8 ? 85 : 16) && p.y < height(w, h.x, h.z) + 25) scare = p;
    });
    const by = scare as Rider | null, last = h.path.length - 1, away = (i: number) => { const p = h.path[clamp(i, 0, last)]; return by ? Math.hypot(p.x - by.x, p.z - by.z) : 0; };
    if (by) { if (h.run <= 0) h.dir = away(h.at + 1) >= away(h.at - 1) ? 1 : -1; h.run = 4; h.wait = 0; } else h.run -= dt;
    const to = h.path[h.at], dx = to.x - h.x, dz = to.z - h.z, d = Math.hypot(dx, dz); let top = 0;
    if (h.wait > 0) h.wait -= dt;
    else if (d < 4) { if (h.at + h.dir < 0 || h.at + h.dir > last) h.dir = h.dir > 0 ? -1 : 1; h.at = clamp(h.at + h.dir, 0, last); if (h.run <= 0) { h.wait = 5 + ((h.seed >> h.at) % 9); if ((h.seed >> (h.at + 3)) % 3 === 0) { h.wait = 0; h.run = 7; } } }
    else top = h.run > 0 ? Math.min(run, 3 + d * 0.8) : walk;
    h.vx += ((dx / (d || 1)) * top - h.vx) * damp(2.4, dt); h.vz += ((dz / (d || 1)) * top - h.vz) * damp(2.4, dt); h.x += h.vx * dt; h.z += h.vz * dt; const pace = Math.hypot(h.vx, h.vz), close = h.far < 260;
    const turn = last || h.run <= 0 ? 0 : (h.seed & 1 ? 0.9 : -0.9) * dt, sin = Math.sin(turn), cos = Math.cos(turn);
    for (const a of h.all ?? []) {
      if (turn) [a.ox, a.oz] = [a.ox * cos - a.oz * sin, a.ox * sin + a.oz * cos];
      let ax = h.x + a.ox - a.x, az = h.z + a.oz - a.z; const off = Math.hypot(ax, az), room = (x: number, z: number, r: number, push: number) => { const ex = a.x - x, ez = a.z - z, e = Math.hypot(ex, ez); if (e < r && e > 0) { ax += (ex / e) * (r - e) * push; az += (ez / e) * (r - e) * push; } };
      if (close) { for (let p = -8; p <= 8; p += 8) for (let q = -8; q <= 8; q += 8) for (const i of w.grid.get(key(a.x + p, a.z + q)) ?? []) if (w.trees.size[i] > 0) room(w.trees.x[i], w.trees.z[i], 3.6, 4); for (const p of riders) room(p.x, p.z, 7, 4); }
      const still = off < 1.4 && pace < 0.6 && h.run <= 0, pull = Math.min(run * 1.15, Math.hypot(ax, az) * 1.3), l = Math.hypot(ax, az) || 1, vx = still ? 0 : h.vx + (ax / l) * pull, vz = still ? 0 : h.vz + (az / l) * pull;
      a.vx += (vx - a.vx) * damp(5, dt); a.vz += (vz - a.vz) * damp(5, dt); a.x += a.vx * dt; a.z += a.vz * dt; const v = Math.hypot(a.vx, a.vz); if (v > 0.5) a.yaw += wrapAngle(Math.atan2(a.vx, -a.vz) - a.yaw) * damp(6, dt); a.stride += v * dt * (v > 5 ? 0.62 : 1.3) / a.size;
    }
  }
  /** The middle of every wild horse in the picture now, whichever rider it was drawn for, and how big it is around. */
  horses() { return this.drawn.flatMap(({ kind, all }) => isBreed(kind) && all ? all.map(a => ({ breed: kind, x: a.x, y: height(this.w, a.x, a.z) + 2 * a.size, z: a.z, r: 1.6 * a.size })) : []); }
  dots() { return this.awake.filter(h => h.far < 450).map(h => ({ x: h.x, z: h.z, color: HABITS[h.kind].color, r: 3.5 })); }
}
