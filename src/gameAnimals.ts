import * as THREE from "three";
import { drawings, tagged } from "./gameMesh";
import { type Ground, groundAt, GROUNDS } from "./grounds";
import type { Pack } from "./logbook";
import { harvest, SPECIES, type Species } from "./pantry";
import { type Fighter, meet, type Obstacle, practiceEnd, type Quarry, type Shot, type Vec } from "./pvp";
import { around } from "./spots";
import { clamp, damp, rng, wrapAngle } from "./util";
import { FOREST, girth, height, kindAt, SNOW, type World } from "./world";
export { cargo } from "./gameMesh";

interface Spot { x: number; z: number }
export interface Visitor extends Spot { vx?: number; vz?: number }
/** x, y and z are the middle of the body, `r` is how big it is around. */
export interface Target extends Vec { readonly species: Species; readonly r: number; readonly active: boolean }
interface Animal extends Vec { readonly species: Species; readonly r: number; readonly active: boolean; back: number; ox: number; oz: number; to: Spot; yaw: number; size: number; pace: number; stride: number; wait: number; graze: number }
interface Herd { ground: Ground; at: Spot; all: Animal[]; alarm: number; roam: number }

const HABITS: Record<Species, { n: number; walk: number; run: number; gap: number; body: number; r: number; reach: number }> = {
  elk: { n: 5, walk: 1.7, run: 13, gap: 4.6, body: 2.3, r: 1.1, reach: 0.9 },
  bear: { n: 3, walk: 1.4, run: 9, gap: 5.5, body: 1.8, r: 1.15, reach: 1 },
  antelope: { n: 6, walk: 1.6, run: 17, gap: 3.8, body: 1.9, r: 0.9, reach: 0.6 },
};
const RANGE = 38, STRAY = 58;
const VIEW = 900, NEAR = 30, NEAR_FAST = 85, FAST = 8, TREE = 2.4;
const TRUNKS = [{ r: 0.4, high: 12 }, { r: 0.27, high: 6.7 }] as const, STOUT = 1.5;
export const RETURN = 90;
const gap = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.z - b.z);

export class GameAnimals implements Quarry {
  readonly group = new THREE.Group();
  private herds: Herd[]; private rand = rng(41); private live = new WeakMap<Shot, Herd>();
  private drawn = drawings(Object.fromEntries(SPECIES.map(s => [s, GROUNDS.filter(g => g.species === s).length * HABITS[s].n])) as Record<Species, number>);
  private scenes: Record<Species, THREE.Mesh>[];
  private riderCount = 0;
  /** Every animal, for the scope. Skip those that are not active. */
  readonly targets: readonly Target[];
  constructor(private w: World, private packs: readonly Pack[], private taken: (seat: number, species: Species) => void) {
    this.herds = GROUNDS.map(ground => ({ ground, at: ground, alarm: 0, roam: 0, all: Array.from({ length: HABITS[ground.species].n }, (_, k): Animal => {
      const { gap, r } = HABITS[ground.species], a = k * 2.4, d = gap * Math.sqrt(k + 0.4);
      return { species: ground.species, r, get active() { return this.back <= 0; }, back: 0, ox: Math.cos(a) * d, oz: Math.sin(a) * d, x: 0, y: 0, z: 0, to: ground, yaw: 0, size: 0.94 + (k * 5 % 4) * 0.04, pace: 0, stride: k, wait: 0, graze: 0 };
    }) }));
    this.targets = this.herds.flatMap(h => h.all);
    for (const s of SPECIES) this.group.add(...this.drawn.all[s].meshes);
    const lying = { elk: tagged("elk"), bear: tagged("bear"), antelope: tagged("antelope") };
    this.scenes = packs.map(() => ({ elk: lying.elk.clone(), bear: lying.bear.clone(), antelope: lying.antelope.clone() }));
    for (const s of this.scenes) this.group.add(...Object.values(s));
    this.reset();
  }
  reset(riderCount = this.packs.length) {
    this.riderCount = riderCount;
    this.rand = rng(41); this.live = new WeakMap();
    for (const h of this.herds) {
      h.alarm = 0; this.lead(h, this.pick(h.ground, RANGE / 2, this.rand));
      for (const a of h.all) { a.x = a.to.x; a.z = a.to.z; a.yaw = this.rand() * Math.PI * 2; a.back = a.pace = a.graze = 0; a.wait = this.rand() * 8; a.y = this.floor(a) + HABITS[a.species].body; }
    }
    this.update(0);
  }
  /** `riders` are the same feet the wild herds get. Without them nothing is afraid. */
  update(dt: number, riders: readonly Visitor[] = []) {
    const n: Record<Species, number> = { elk: 0, bear: 0, antelope: 0 };
    for (const h of this.herds) {
      for (const a of h.all) if (a.back > 0 && (a.back -= dt) <= 0) this.arrive(h, a, riders);
      if (riders.length && riders.every(p => gap(p, h.ground) > VIEW)) continue;
      if (dt > 0) this.graze(h, dt, riders);
      for (const a of h.all) if (a.active) {
        const v = a.pace, go = clamp(v / 9, 0, 1);
        this.drawn.pose(a.species, n[a.species]++, a.x, this.floor(a) + Math.abs(Math.sin(a.stride)) * 0.35 * go, a.z, a.yaw, a.size, a.stride, 0.3 * Math.min(1, v) + 0.35 * go, a.graze);
      }
    }
    for (const s of SPECIES) { const d = this.drawn.all[s]; d.meshes.forEach((m, k) => { m.count = n[s] * (k === 1 ? 4 : 1); m.visible = n[s] > 0; }); d.flush(); }
    this.scenes.forEach((all, seat) => {
      const hunt = seat < this.riderCount ? this.packs[seat].pantry?.hunt : undefined;
      for (const s of SPECIES) all[s].visible = hunt?.step === "down" && hunt.species === s;
      if (hunt?.step === "down") all[hunt.species].position.set(hunt.x, height(this.w, hunt.x, hunt.z), hunt.z);
    });
  }

  /** Only a rifle round fired on foot, inside a ground that matches the rider's unused tag, can ever count. This is settled as it leaves the gun. */
  fired(s: Shot, me: Fighter) { const herd = s.kind === "bullet" && this.game(s.by, me); if (herd) this.live.set(s, herd); }
  flew(s: Shot, to: Vec, wall: number) {
    const herd = this.live.get(s); if (!herd) return Infinity;
    const tree = this.trunk(s.at, to), hit = this.first(herd, s.at, to, Math.min(wall, tree, 1)); if (!hit || !harvest(this.packs[s.by], hit.prey.species, hit.prey.x, hit.prey.z)) return tree;
    hit.prey.back = RETURN; this.scare(herd, [hit.prey]); this.taken(s.by, hit.prey.species); return hit.t;
  }
  /** Whether a round fired right now would take an animal, if they all stood still. Changes nothing. */
  aimed(seat: number, me: Fighter, blocked: Obstacle): boolean {
    const herd = this.game(seat, me); if (!herd) return false;
    const a = me.gun, b = practiceEnd(me), hit = this.first(herd, a, b, 1);
    if (!hit) return false;
    const end = { x: a.x + (b.x - a.x) * hit.t, y: a.y + (b.y - a.y) * hit.t, z: a.z + (b.z - a.z) * hit.t };
    return this.trunk(a, end) > 1 && blocked(a, end) > 1;
  }

  private game(seat: number, me: Fighter): Herd | undefined {
    const pack = this.packs[seat], hunt = pack?.pantry?.hunt, ground = groundAt(me.at);
    if (me.down || (me.stance !== "foot" && me.stance !== "scope") || !pack?.rifle || hunt?.step !== "tag" || ground?.species !== hunt.species) return;
    return this.herds.find(h => h.ground === ground);
  }
  private first(herd: Herd, a: Vec, b: Vec, t: number) {
    let prey: Animal | undefined;
    for (const o of herd.all) if (o.active) for (const k of [-1, 0, 1]) {
      const d = k * HABITS[o.species].reach, at = { x: o.x + Math.sin(o.yaw) * d, y: o.y, z: o.z - Math.cos(o.yaw) * d }, m = meet(a, b, at, at, o.r); if (m < t) { t = m; prey = o; }
    }
    return prey && { prey, t };
  }
  private trunk(a: Vec, b: Vec) {
    const { trees: t } = this.w, dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, flat = dx * dx + dz * dz, parts = Math.max(1, Math.ceil(Math.sqrt(flat) / 16)), half = Math.sqrt(flat) / parts / 2; let first = Infinity;
    for (let i = 0; i < parts && i / parts < first; i++) { const m = (i + 0.5) / parts; for (const k of around(this.w, a.x + dx * m, a.z + dz * m, half + STOUT)) if (t.size[k] > 0 && t.gone[k] <= t.now) {
      const { r, high } = TRUNKS[t.kind[k] ? 1 : 0], wide = r * girth(t, k), x = a.x - t.x[k], z = a.z - t.z[k], h = x * dx + z * dz, c = x * x + z * z - wide * wide, root = h * h - flat * c, low = t.y[k] - a.y, top = low + high * t.size[k];
      if (flat ? root < 0 : c > 0) continue; if (!dy && (low > 0 || top < 0)) continue;
      const enter = Math.max(0, flat ? (-h - Math.sqrt(root)) / flat : 0, dy ? Math.min(low / dy, top / dy) : 0), leave = Math.min(1, flat ? (-h + Math.sqrt(root)) / flat : 1, dy ? Math.max(low / dy, top / dy) : 1); if (enter <= leave) first = Math.min(first, enter);
    } }
    return first;
  }

  private floor(a: Spot) { return height(this.w, a.x, a.z); }
  private open(x: number, z: number) { const k = kindAt(this.w, x, z); return (k === SNOW || k === FOREST) && !around(this.w, x, z, TREE + 1.4).some(t => this.w.trees.size[t] > 0); }
  private pick(g: Spot, reach: number, score: (at: Spot) => number): Spot {
    let best: Spot = { x: g.x, z: g.z }, high = -Infinity;
    for (let k = 0; k < 24; k++) { const a = this.rand() * Math.PI * 2, d = Math.sqrt(this.rand()) * reach, at = { x: g.x + Math.cos(a) * d, z: g.z + Math.sin(a) * d }; if (!this.open(at.x, at.z)) continue; const s = score(at); if (s > high) { high = s; best = at; } }
    return best;
  }
  private lead(h: Herd, at: Spot) { h.at = at; h.roam = 18 + this.rand() * 16; for (const a of h.all) { this.stroll(h, a); a.wait = 0; } }
  private stroll(h: Herd, a: Animal) {
    const x = a.ox + (this.rand() - 0.5) * 3, z = a.oz + (this.rand() - 0.5) * 3; a.wait = 5 + this.rand() * 7;
    a.to = [1, 0.7, 0.4].map(k => ({ x: h.at.x + x * k, z: h.at.z + z * k })).find(p => this.open(p.x, p.z)) ?? h.at;
  }
  private scare(h: Herd, from: readonly Spot[]) { h.alarm = 5; this.lead(h, this.pick(h.ground, RANGE, at => Math.min(...from.map(p => gap(p, at))))); }
  private arrive(h: Herd, a: Animal, riders: readonly Visitor[]) { const { x, z } = this.pick(h.ground, RANGE + 10, at => Math.min(1e9, ...riders.map(p => gap(p, at)))); a.back = a.pace = 0; a.x = x; a.z = z; a.y = this.floor(a) + HABITS[a.species].body; this.stroll(h, a); }

  private graze(h: Herd, dt: number, riders: readonly Visitor[]) {
    const { walk, run, body } = HABITS[h.ground.species]; h.alarm -= dt; h.roam -= dt;
    const close = (p: Visitor) => h.all.some(a => a.active && gap(a, p) < (Math.hypot(p.vx ?? 0, p.vz ?? 0) > FAST ? NEAR_FAST : NEAR));
    if (h.alarm < 3 && riders.some(close)) this.scare(h, riders); else if (h.alarm <= 0 && h.roam <= 0) this.lead(h, this.pick(h.ground, RANGE, this.rand));
    for (const a of h.all) if (a.active) {
      const dx = a.to.x - a.x, dz = a.to.z - a.z, d = Math.hypot(dx, dz), still = d < 0.8;
      if (still) { a.wait -= dt; if (a.wait <= 0 && h.alarm <= 0) this.stroll(h, a); } else a.yaw += wrapAngle(Math.atan2(dx, -dz) - a.yaw) * damp(6, dt);
      a.pace += ((still ? 0 : h.alarm > 0 ? Math.min(run, 2 + d) : walk) - a.pace) * damp(4, dt); a.graze += ((still && h.alarm <= 0 && a.wait > 1.5 ? 1 : 0) - a.graze) * damp(3, dt);
      const step = still ? 0 : Math.min(d, a.pace * dt); a.stride += a.pace * dt * (a.pace > 5 ? 0.62 : 1.3) / a.size; a.x += dx / (d || 1) * step; a.z += dz / (d || 1) * step;
      for (const t of around(this.w, a.x, a.z, TREE)) if (this.w.trees.size[t] > 0) { const tx = this.w.trees.x[t], tz = this.w.trees.z[t], e = Math.hypot(a.x - tx, a.z - tz) || 1, nx = (a.x - tx) / e, nz = (a.z - tz) / e; a.x = tx + nx * TREE - nz * step * 0.7; a.z = tz + nz * TREE + nx * step * 0.7; }
      const out = gap(a, h.ground); if (out > STRAY) { a.x = h.ground.x + (a.x - h.ground.x) * STRAY / out; a.z = h.ground.z + (a.z - h.ground.z) * STRAY / out; }
      a.y = this.floor(a) + body;
    }
  }
}
