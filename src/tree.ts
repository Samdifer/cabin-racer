import * as THREE from "three";
import { Build } from "./build";
import type { Spot } from "./extras";
import { STANDING } from "./figure";
import { spruce, TREES } from "./folk";
import { plastic } from "./light";
import { GROVES } from "./outing";
import { glowMat } from "./props";
import { Cabin } from "./cabin";
import type { Circle } from "./sim";
import { shaft } from "./spots";
import { damp } from "./util";
import { height, type World } from "./world";

/** Where the tree goes in the cabin's upper room, in cabin metres, and how high that floor is. */
export const CORNER = { x: -3, z: 4.6, y: 5.12 };
const { STAIRS } = Cabin, /** From this far you reach the trunk with the saw. */ SAW = 4, PULLS = 14, SIZE = 0.65, LONG = 12.1 * SIZE, /** How slim a tree gets when it is netted for the ride. */ NET = 0.42, REACH = 5.6, HOME = 36, COLORS = [0xc4161f, 0xffc233, 0x2a55c8, 0xf4f6fa, 0x7c3f98];
/** Six rings of ornaments, one ring on the edge of every tier of the tree. */
const RINGS = [6, 5, 4, 3, 2, 2]; export const HANG = RINGS.reduce((a, b) => a + b);
/** What there is to do now: ask Santa, saw, strap the tree on, ride home, carry it in, decorate. Only ever forward, but for a tree that comes loose. */
export type Step = "ask" | "saw" | "down" | "haul" | "carry" | "trim" | "done";
export type News = "picked" | "near" | "pull" | "timber" | "strapped" | "spilled" | "home" | "lifted" | "up" | "hung" | "full" | "done";
export interface Body extends Spot { y: number; yaw: number }
/** One player, as far as the tree is concerned. `free`: on your own two feet, without skis or a horse. */
export interface Who extends Body { free: boolean; riding: boolean; indoors: boolean; speed: number; sled: Body & { lost: boolean } }
export interface Goal { text: string; x: number; y: number; z: number; /** Nearer than this the pointer is only in the way. */ close: number }

/** The mission of the free ride: fetch the perfect Christmas tree and decorate it. Everybody works on the same tree. What happens goes out through `news`; words, sounds and points are not its business. */
export class TreeHunt {
  readonly group = new THREE.Group(); readonly solids: Circle[]; step: Step = "ask"; kind = 0; cut = 0; hung = 0; /** Who has it: on the sled, or on the shoulder. */ who = -1; news: (n: News, by: number) => void = () => {};
  private trees = TREES.map((_, k) => spruce(k, SIZE)); private balls = TREES.map((_, k) => ornaments(k)); private star: THREE.Mesh; private bulbs: THREE.Mesh[]; private saw: THREE.Mesh; private ray = shaft(); private base = new THREE.Vector3(); private tip = new THREE.Vector3(); private fall = 0; private away = 0; private seen = false; private near = false; private UP = new THREE.Vector3(0, 1, 0); private dir = new THREE.Vector3();
  constructor(private w: World, private samples: Spot[], readonly santa: Spot, private site: Spot, private floor: number) {
    this.solids = (w.level.route ? GROVES : [site]).map(({ x, z }) => ({ x, z, r: -9 }));
    if (w.level.route) {
      const tag = new Build().bar([-1, 0, 0], [0, -1.5, 0], .55, .55, 0xffffff).bar([0, -1.5, 0], [1, 0, 0], .55, .55, 0xffffff);
      const badge = tag.geometry(), blue = glowMat(0x428cff, 1.5);
      for (const {x,z} of GROVES) {
        const mark = new THREE.Mesh(badge, blue);
        mark.position.set(x, height(w, x, z) + 12, z);
        this.tags.push(mark);
        this.group.add(mark);
      }
    }
    this.star = new THREE.Mesh(starShape(), glowMat(0xffc640, 2.6)); this.star.scale.setScalar(1.8); this.saw = new THREE.Mesh(new Build().box(0.75, 0, 0, 1.3, 0.22, 0.04, 0xc9d2dd, false).box(0, -0.04, 0, 0.34, 0.32, 0.12, 0xc4161f).geometry(), plastic());
    this.bulbs = COLORS.slice(0, 3).map((c, k) => { const b = new Build(); for (let i = k; i < 42; i += 3) { const t = i / 42, a = i * 0.9, r = 2.5 * (1 - 0.86 * t); b.box(Math.cos(a) * r, 1.9 + t * 9.4, Math.sin(a) * r, 0.24, 0.24, 0.24, 0xffffff); } return new THREE.Mesh(b.geometry(), glowMat([0xff5040, 0xffc640, 0x50a0ff][k], 2.4)); });
    this.trees.forEach((t, k) => t.add(this.balls[k])); this.group.add(...this.trees, this.star, this.saw, this.ray, ...this.bulbs); this.reset();
  }
  reset() { this.step = "ask"; this.kind = 0; this.cut = this.hung = this.fall = 0; this.who = -1; this.seen = this.near = false; this.stand(); }
  private tags: THREE.Mesh[] = [];
  get target() { return this.w.level.route ? GROVES[this.kind] : this.site; }
  private stand() {
    const { x, z } = this.target;
    this.base.set(x, height(this.w, x, z), z);
    this.tip.copy(this.base);
    this.seen = false;
    for (const [k, s] of this.solids.entries()) {
      s.r = this.w.level.route || this.step === "saw" ? 1.6 : -9;
      if (this.w.level.route) {
        const t = this.trees[k], type = TREES[k];
        t.position.set(s.x, height(this.w, s.x, s.z), s.z);
        t.scale.set(type.wide * SIZE, type.high * SIZE, type.wide * SIZE);
        t.quaternion.identity();
        this.balls[k].visible = false;
      }
    }
  }
  private tell(n: News, by: number) { this.news(n, by); }
  private from(p: Spot, q: Spot = this.base) { return Math.hypot(p.x - q.x, p.z - q.z); }
  /** Middle of a tree that lies on the ground. */
  private get mid() { return { x: (this.base.x + this.tip.x) / 2, z: (this.base.z + this.tip.z) / 2 }; }
  private get corner() { return { x: CORNER.x, z: CORNER.z }; }
  /** Whether this player's hands are full. */
  carries(i: number) { return this.step === "carry" && this.who === i; }
  /** What this player could do for the tree here and now. */
  offer(i: number, p: Who): { text: string; act: () => void } | null {
    const at = p.riding ? p.sled : p, slow = !p.riding || p.speed < 5; if (!slow) return null;
    if (p.free && (this.step === "ask" || (this.step === "saw" && !this.cut))) {
      const far = this.samples.map(s => this.from(p, s)), low = Math.min(...far);
      const k = low < 3.2 ? far.indexOf(low) : this.w.level.route ? GROVES.findIndex(s => this.from(p, s) < SAW) : -1;
      if (k >= 0 && (this.step === "ask" || k !== this.kind)) return {
        text: `Take the ${TREES[k].name}`,
        act: () => { this.kind = k; this.step = "saw"; this.stand(); this.tell("picked", i); },
      };
    }
    if (this.step === "saw" && p.free && this.from(p) < SAW) return { text: "Saw", act: () => this.pull(i, p) };
    if (this.step === "down" && this.fall >= 1 && this.from(at, this.mid) < 8 && this.from(p.sled, this.mid) < 12) return { text: "Strap the tree to your sled", act: () => { this.step = "haul"; this.who = i; this.near = false; this.tell("strapped", i); } };
    if (this.step === "haul" && this.home && p.free && this.from(p, this.mid) < 7) return { text: "Carry the tree inside", act: () => { this.step = "carry"; this.who = i; this.tell("lifted", i); } };
    if (this.carries(i) && p.indoors && this.from(p, this.corner) < REACH) return { text: "Stand the tree up", act: () => { this.step = "trim"; this.who = -1; this.tell("up", i); } };
    if (this.step === "trim" && p.indoors && this.from(p, this.corner) < REACH) return this.hung < HANG ? { text: "Hang an ornament", act: () => { this.hung = Math.min(HANG, this.hung + 2); this.tell(this.hung < HANG ? "hung" : "full", i); } } : { text: "Put the star on top", act: () => { this.step = "done"; this.tell("done", i); } };
    return null;
  }
  private get home() { return Math.hypot(this.base.x, this.base.z) < HOME; }
  private pull(i: number, p: Spot) { this.cut = Math.min(1, this.cut + 1 / PULLS + 1e-9); if (this.cut < 1) return this.tell("pull", i); this.step = "down"; this.fall = 0; this.away = Math.atan2(this.base.z - p.z, this.base.x - p.x); this.tell("timber", i); }
  /** Something to press again and again: how far along, and what for. */
  bar(i: number, p: Who): { far: number; text: string } | null { const o = this.step === "saw" || this.step === "trim" ? this.offer(i, p) : null; return !o || o.text.startsWith("Take") ? null : this.step === "saw" ? { far: this.cut, text: "Saw, saw, saw" } : { far: this.hung / HANG, text: this.hung < HANG ? "Hang the ornaments" : "Put the star on top" }; }
  /** Middle of the tree, for the camera. */
  get heart() { return this.look.set(this.base.x, this.base.y + LONG * 0.45, this.base.z); } private look = new THREE.Vector3();
  /** Where this player goes next, or null when nothing is left to do. */
  goal(i: number, p: Who): Goal | null {
    const b = this.base, on = (text: string, x: number, y: number, z: number, close: number): Goal => ({ text, x, y, z, close }), room = this.floor + CORNER.y;
    if (this.step === "ask") return on("Santa's trees", this.santa.x, height(this.w, this.santa.x, this.santa.z) + 7, this.santa.z, 24);
    if (this.step === "saw") return on("Your Christmas tree", b.x, b.y + LONG + 1.5, b.z, 12); if (this.step === "down") { const m = this.mid; return on(this.from(p.sled, m) < 12 ? "Strap the tree on" : "Bring your sled here", m.x, b.y + 3, m.z, 6); }
    if (this.step === "haul") { if (this.home) { const m = this.mid; return on("Carry the tree inside", m.x, b.y + 3, m.z, 6); } return on(this.who === i ? "Take the tree home" : "Ride home with the tree", 0, this.floor + 12, 0, 20); }
    if (this.step === "done" || (this.step === "carry" && this.who !== i)) return null; if (p.indoors) return on(this.step === "carry" ? "Stand the tree up here" : "Decorate the tree", CORNER.x, room + 3, CORNER.z, 6);
    return p.y > this.floor + 3.2 ? on("In through the door", STAIRS.x, room + 2.4, STAIRS.door, 2) : on("Up the stairs", STAIRS.foot, this.floor + 4, STAIRS.z, 3);
  }
  update(dt: number, clock: number, all: Who[]) {
    if (this.step === "saw" && !this.seen && all.some(p => this.from(p) < 26)) { this.seen = true; this.tell("near", all.findIndex(p => this.from(p) < 26)); }
    const { base, tip, dir } = this, p = all[this.who], down = (x: number, z: number) => height(this.w, x, z); dir.copy(this.UP);
    if (this.step === "down") { this.fall = Math.min(1, this.fall + dt * (0.25 + this.fall * 2.4)); const a = (this.fall * Math.PI) / 2, x = base.x + Math.cos(this.away) * LONG, z = base.z + Math.sin(this.away) * LONG, lie = Math.atan2(down(x, z) + 0.5 - base.y, LONG), up = Math.PI / 2 - a * (1 - lie / (Math.PI / 2)); dir.set(Math.cos(this.away) * Math.cos(up), Math.sin(up), Math.sin(this.away) * Math.cos(up)); tip.copy(base).addScaledVector(dir, LONG); }
    if (this.step === "haul" && p) {
      // The trunk rests on the back of the sled and the top drags along behind.
      const s = p.sled; if (s.lost) return this.spill(this.who); const fx = Math.sin(s.yaw), fz = -Math.cos(s.yaw); base.set(s.x - fx * 0.7, s.y + 1.25, s.z - fz * 0.7); let dx = tip.x - base.x, dz = tip.z - base.z, d = Math.hypot(dx, dz); if (d > LONG * 3 || d < 0.1) { dx = -fx; dz = -fz; d = 1; } const flat = LONG * 0.94; tip.x = base.x + (dx / d) * flat; tip.z = base.z + (dz / d) * flat; tip.y = Math.max(down(tip.x, tip.z) + 0.5, base.y - LONG * 0.5); dir.copy(tip).sub(base).normalize();
      if (this.home && !this.near) { this.near = true; this.tell("home", this.who); }
    }
    if (this.step === "carry" && p) { const fx = Math.sin(p.yaw), fz = -Math.cos(p.yaw); dir.set(fx, 0.16, fz).normalize(); base.set(p.x - fx * LONG * 0.42 - fz * 0.9, p.y + 3 * STANDING, p.z - fz * LONG * 0.42 + fx * 0.9); tip.copy(base).addScaledVector(dir, LONG); }
    if (this.step === "trim" || this.step === "done") base.set(CORNER.x, this.floor + CORNER.y, CORNER.z);
    this.tags.forEach((m,k) => { m.visible = this.step === "ask" || (this.step === "saw" && !this.cut && k !== this.kind); m.rotation.y = clock * 1.5; });
    this.trees.forEach((t, k) => { t.visible = !!this.w.level.route || k === this.kind; if (k !== this.kind) return; const net = this.step === "haul" || this.step === "carry" ? NET : 1, T = TREES[k]; t.scale.set(T.wide * SIZE * net, T.high * SIZE, T.wide * SIZE * net); t.position.copy(base); t.quaternion.setFromUnitVectors(this.UP, dir); if (this.step === "saw" && this.cut) t.rotation.z += Math.sin(clock * 40) * 0.006; const b = this.balls[k], all = b.geometry.index?.count ?? 0; b.geometry.setDrawRange(0, (all / HANG) * this.hung); b.visible = this.hung > 0; });
    const T = TREES[this.kind], done = this.step === "done"; this.star.visible = done; this.star.position.set(base.x, base.y + 12.5 * SIZE * T.high, base.z); this.star.rotation.y = clock * 0.8; this.bulbs.forEach((b, k) => { b.visible = done && Math.sin(clock * 2.6 + k * 2.1) > -0.6; b.position.copy(base); b.scale.set(T.wide * SIZE, T.high * SIZE, T.wide * SIZE); });
    const by = all.find(q => q.free && this.from(q) < SAW); this.saw.visible = this.step === "saw" && !!by; if (by) { const a = Math.atan2(by.z - base.z, by.x - base.x), out = 1.7 + Math.sin(this.cut * PULLS * Math.PI) * 0.25; this.slide += (out - this.slide) * damp(18, dt); this.saw.position.set(base.x + Math.cos(a) * this.slide, base.y + 0.3, base.z + Math.sin(a) * this.slide); this.saw.rotation.y = Math.PI - a; }
    this.ray.visible = this.step === "saw" || this.step === "down"; this.ray.position.set(base.x, base.y, base.z); this.ray.rotation.y = clock * 0.3; this.solids[this.w.level.route ? this.kind : 0].r = this.step === "saw" || (this.w.level.route && this.step === "ask") ? 1.6 : -9;
  }
  private slide = 1.7;
  /** The straps give: the tree lies where the sled was, and can be strapped on again. */
  private spill(by: number) { const { base, tip } = this; this.away = Math.atan2(tip.z - base.z, tip.x - base.x); base.y = height(this.w, base.x, base.z) + 0.5; this.fall = 1; this.step = "down"; this.who = -1; this.tell("spilled", by); }
}
/** All the ornaments of one tree in one shape, so that hanging them is a matter of drawing more of it. In the tree's own size. */
function ornaments(k: number) {
  const b = new Build(), t = TREES[k], list: [number, number, number][] = []; RINGS.forEach((n, i) => { const u = i / 6, r = 2.75 * (1 - u * 0.83) * 0.97; for (let j = 0; j < n; j++) { const a = (j / n) * Math.PI * 2 + i * 1.1; list.push([Math.cos(a) * r, 1.25 + u * 9.2, Math.sin(a) * r]); } });
  // Every second one first, so the tree fills up all round and not from the bottom.
  for (const [j, [x, y, z]] of [...list.entries()].sort((a, c) => (a[0] % 5) - (c[0] % 5))) b.round(x, y - 0.35, z, 0.42 / t.wide, 0.42 / t.wide, 0.7, 8, COLORS[j % 5]); const m = new THREE.Mesh(b.geometry(), plastic({ roughness: 0.25 }, 0)); m.frustumCulled = false; return m;
}
/** A five-pointed star, 0.7 across, thick in the middle. */
export function starShape() { const p: [number, number, number][] = [[0, 0, 0.1], [0, 0, -0.1]], f: number[][] = []; for (let i = 0; i < 10; i++) { const a = Math.PI / 2 + (i * Math.PI) / 5, r = i % 2 ? 0.16 : 0.38; p.push([Math.cos(a) * r, Math.sin(a) * r, 0]); const j = 2 + ((i + 1) % 10); f.push([0, 2 + i, j], [1, j, 2 + i]); } return new Build().put(p, f, 0xffffff).geometry(); }
