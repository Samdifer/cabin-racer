/**
 * Ice-fishing camp for the frozen lake.
 *
 * Every part of the camp is a rigid "bone" of one skeleton, so a hut that can be
 * smashed, a flag that springs up and a fisher's elbow all live in the same few
 * meshes. Moving something means writing one matrix, hiding it means a zero matrix.
 *
 * Figures face +Z in their own frame. Their right hand is on -X.
 */
import * as THREE from "three";
import { Fishing, FISH as species } from "./fishing";

export interface Line { game: Fishing; cancel(): void; reel(dt: number, hook: boolean, hold: boolean): string | null; readonly caught: boolean }

export interface Mover { x: number; z: number; speed: number }
export interface Collider { x: number; z: number; r: number; kind: "hut" | "fisher" | "prop" }
export interface ParkedSled { x: number; z: number; yaw: number; hull: number; accent: number; ready(): boolean; take(): void }
type LineSound = "cast" | "bite" | "reel" | "fish" | "boot" | "gold" | "pet";
export interface IceCamp {
  onSound?: (cue: LineSound) => void;
  group: THREE.Group;
  colliders: Collider[];
  update(t: number, dt: number, sleds: Mover[], night: number): void;
  smash(i: number): number[];
  near(x: number, z: number): number | "dog" | null;
  holes: { x: number; z: number }[];
  cast(hole: number, rod: number): Line | null;
  pet(x: number, z: number): void;
  detail(distance: number): void;
  sleds: ParkedSled[];
  reset(): void;
}

// ───────────────────────── numbers and colours ─────────────────────────

const STUD = 0.8, PLATE = 0.32, BRICK = 0.96;
const LANE_HALF = 4.6;
const REBUILD_SECONDS = 12;
const FAST = 7;
const REACH = 3.4;
const APART = 3.4;
const TAU = Math.PI * 2;

const C = {
  red: 0xc91a09, darkRed: 0x7a1712, blue: 0x0055bf, navy: 0x14305a, azure: 0x2f9fe0, yellow: 0xf7ca18,
  orange: 0xf5781a, green: 0x1f8a3b, darkGreen: 0x1c4a2b, lime: 0xa5ca18, teal: 0x069d9f, magenta: 0xb8297c,
  lavender: 0x8f76c4, white: 0xf4f6f7, ice: 0xcfe8f3, light: 0xa3a8aa, dark: 0x5b6063, black: 0x1b1f24,
  brown: 0x5e3a1e, wood: 0x9a6536, tan: 0xdcc48e, water: 0x0a2348, cream: 0xf3e3c0, pink: 0xf0718c,
  olive: 0x5f6b33, gold: 0xf2b01e, warm: 0xffb545, flame: 0xff7a1a,
} as const;

type Rng = () => number;
function mulberry(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function shuffled<T>(list: readonly T[], rng: Rng): T[] {
  const a = list.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
/** Math.hypot allocates on every call in V8; the per-frame code uses this. */
const dist = (x: number, z: number): number => Math.sqrt(x * x + z * z);
const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);
const smooth = (k: number): number => { const c = clamp(k, 0, 1); return c * c * (3 - 2 * c); };
const turn = (from: number, to: number): number => {
  const d = (to - from) % TAU;
  return d > Math.PI ? d - TAU : d < -Math.PI ? d + TAU : d;
};
/** Overshooting pop used when something rebuilds itself. */
const popOut = (k: number): number => { const u = clamp(k, 0, 1) - 1; return 1 + 2.7 * u * u * u + 1.7 * u * u; };

// ───────────────────────── geometry kit ─────────────────────────

/** Shared cursor for all sinks: where the next part goes and which bone carries it. */
class Pen {
  m = new THREE.Matrix4();
  bone = 0;
  shade = 1;
  at(x: number, y: number, z: number, yaw: number, pitch: number, roll: number, draw: () => void): void {
    const saved = this.m;
    this.m = saved.clone().multiply(
      new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(pitch, yaw, roll, "YXZ")).setPosition(x, y, z));
    draw();
    this.m = saved;
  }
}

/** Collects convex plastic parts into one indexed, vertex-coloured geometry. */
class Sink {
  private pos: number[] = [];
  private nor: number[] = [];
  private col: number[] = [];
  private bone: number[] = [];
  private idx: number[] = [];
  private v = new THREE.Vector3();
  private n = new THREE.Vector3();
  private rgb = new THREE.Color();
  constructor(private pen: Pen) {}

  private vertex(x: number, y: number, z: number, nx: number, ny: number, nz: number, hex: number): number {
    this.v.set(x, y, z).applyMatrix4(this.pen.m);
    this.n.set(nx, ny, nz).transformDirection(this.pen.m);
    this.rgb.setHex(hex).multiplyScalar(this.pen.shade);
    this.pos.push(this.v.x, this.v.y, this.v.z);
    this.nor.push(this.n.x, this.n.y, this.n.z);
    this.col.push(this.rgb.r, this.rgb.g, this.rgb.b);
    this.bone.push(this.pen.bone, 0, 0, 0);
    return this.pos.length / 3 - 1;
  }

  /** Flat convex polygon, wound so that it faces away from (cx, cy, cz). */
  private face(cx: number, cy: number, cz: number, p: number[], hex: number): void {
    const ax = p[3] - p[0], ay = p[4] - p[1], az = p[5] - p[2];
    const bx = p[6] - p[0], by = p[7] - p[1], bz = p[8] - p[2];
    let nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx;
    const len = Math.hypot(nx, ny, nz) || 1;
    const out = nx * (p[0] - cx) + ny * (p[1] - cy) + nz * (p[2] - cz) >= 0;
    const s = (out ? 1 : -1) / len;
    nx *= s; ny *= s; nz *= s;
    const first = this.pos.length / 3, count = p.length / 3;
    for (let i = 0; i < count; i++) this.vertex(p[i * 3], p[i * 3 + 1], p[i * 3 + 2], nx, ny, nz, hex);
    for (let i = 1; i < count - 1; i++) {
      if (out) this.idx.push(first, first + i, first + i + 1);
      else this.idx.push(first, first + i + 1, first + i);
    }
  }

  /** Box centred on x and z, standing on y. ch > 0 softens every edge, which is what catches the light on plastic. */
  box(x: number, y: number, z: number, w: number, h: number, d: number, hex: number, ch = 0): void {
    const cy = y + h / 2, hx = w / 2, hy = h / 2, hz = d / 2;
    const p = (sx: number, sy: number, sz: number, full: number): number[] => [
      x + sx * (hx - (full === 0 ? 0 : ch)), cy + sy * (hy - (full === 1 ? 0 : ch)), z + sz * (hz - (full === 2 ? 0 : ch))];
    const S = [-1, 1];
    for (const s of S) {
      this.face(x, cy, z, [...p(s, -1, -1, 0), ...p(s, 1, -1, 0), ...p(s, 1, 1, 0), ...p(s, -1, 1, 0)], hex);
      this.face(x, cy, z, [...p(-1, s, -1, 1), ...p(1, s, -1, 1), ...p(1, s, 1, 1), ...p(-1, s, 1, 1)], hex);
      this.face(x, cy, z, [...p(-1, -1, s, 2), ...p(1, -1, s, 2), ...p(1, 1, s, 2), ...p(-1, 1, s, 2)], hex);
    }
    if (ch <= 0) return;
    for (const a of S) for (const b of S) {
      this.face(x, cy, z, [...p(a, b, -1, 0), ...p(a, b, 1, 0), ...p(a, b, 1, 1), ...p(a, b, -1, 1)], hex);
      this.face(x, cy, z, [...p(a, -1, b, 0), ...p(a, 1, b, 0), ...p(a, 1, b, 2), ...p(a, -1, b, 2)], hex);
      this.face(x, cy, z, [...p(-1, a, b, 1), ...p(1, a, b, 1), ...p(1, a, b, 2), ...p(-1, a, b, 2)], hex);
      for (const c of S) this.face(x, cy, z, [...p(a, b, c, 0), ...p(a, b, c, 1), ...p(a, b, c, 2)], hex);
    }
  }

  /** Upright cylinder or cone standing on y. under closes the bottom for parts that are seen from below. */
  cyl(x: number, y: number, z: number, r: number, h: number, hex: number, seg = 8, rTop = r, under = false): void {
    const slope = (r - rTop) / h, base = this.pos.length / 3;
    for (let i = 0; i <= seg; i++) {
      const a = (i / seg) * TAU, s = Math.sin(a), c = Math.cos(a);
      this.vertex(x + s * r, y, z + c * r, s, slope, c, hex);
      this.vertex(x + s * rTop, y + h, z + c * rTop, s, slope, c, hex);
    }
    for (let i = 0; i < seg; i++) {
      const k = base + i * 2;
      this.idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3);
    }
    if (rTop > 0.001) this.disc(x, y + h, z, rTop, hex, hex, seg);
    if (under) this.pen.at(x, y, z, 0, Math.PI, 0, () => this.disc(0, 0, 0, r, hex, hex, seg));
  }

  /** Disc facing up. The rim may have its own colour. */
  disc(x: number, y: number, z: number, r: number, hex: number, rim: number, seg = 12): void {
    const mid = this.vertex(x, y, z, 0, 1, 0, hex);
    for (let i = 0; i <= seg; i++) {
      const a = (i / seg) * TAU;
      this.vertex(x + Math.sin(a) * r, y, z + Math.cos(a) * r, 0, 1, 0, rim);
    }
    for (let i = 0; i < seg; i++) this.idx.push(mid, mid + 1 + i, mid + 2 + i);
  }

  /** Convex outline in (x, y), extruded along z from z0 to z1. */
  prism(outline: readonly (readonly [number, number])[], z0: number, z1: number, hex: number): void {
    let cx = 0, cy = 0;
    for (const [x, y] of outline) { cx += x / outline.length; cy += y / outline.length; }
    const cz = (z0 + z1) / 2;
    this.face(cx, cy, cz, outline.flatMap(([x, y]) => [x, y, z0]), hex);
    this.face(cx, cy, cz, outline.flatMap(([x, y]) => [x, y, z1]), hex);
    outline.forEach(([x, y], i) => {
      const [u, w] = outline[(i + 1) % outline.length];
      this.face(cx, cy, cz, [x, y, z0, u, w, z0, u, w, z1, x, y, z1], hex);
    });
  }

  stud(x: number, y: number, z: number, hex: number): void { this.cyl(x, y, z, 0.24, 0.16, hex, 8); }

  /** Grid of studs centred on x, z. Studs under a skipX by skipZ block in the middle are left out. */
  studs(x: number, y: number, z: number, nx: number, nz: number, hex: number, skipX = 0, skipZ = 0): void {
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
      const u = i - (nx - 1) / 2, w = j - (nz - 1) / 2;
      if (Math.abs(u) < skipX / 2 && Math.abs(w) < skipZ / 2) continue;
      this.stud(x + u * STUD, y, z + w * STUD, hex);
    }
  }

  geometry(rigged: boolean): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(this.col, 3));
    if (rigged) {
      const weight = new Uint8Array(this.bone.length);
      for (let i = 0; i < weight.length; i += 4) weight[i] = 255;
      g.setAttribute("skinIndex", new THREE.Uint16BufferAttribute(this.bone, 4));
      g.setAttribute("skinWeight", new THREE.BufferAttribute(weight, 4, true));
    }
    g.setIndex(this.idx);
    return g;
  }
}

/** The parts bin. solid casts shadows, trim is small detail that vanishes first, glow lights up, pool is lamp light on the ice. */
interface Kit { pen: Pen; solid: Sink; trim: Sink; glow: Sink; pool: Sink; far: Sink; rng: Rng }

// ───────────────────────── models ─────────────────────────

/** Trout with its mouth at the origin and its body along -Z. The tail swings on its own bone. */
const TAIL_Z = -1.12;
function troutBody({ pen, solid, trim }: Kit): void {
  pen.at(0, 0, 0, -Math.PI / 2, 0, 0, () => {
    // Outline runs along +x here, which the turn above maps to -z.
    const half = (s: number): [number, number][] =>
      [[0, 0.02 * s], [-0.14, 0.17 * s], [-0.5, 0.27 * s], [-0.88, 0.18 * s], [-1.14, 0.09 * s], [-1.14, 0], [0, 0]];
    solid.prism(half(1), -0.15, 0.15, C.olive);
    solid.prism(half(-1), -0.15, 0.15, C.cream);
    trim.box(-0.62, -0.06, 0, 0.84, 0.12, 0.34, C.pink);
    trim.prism([[-0.42, 0.24], [-0.62, 0.44], [-0.78, 0.4], [-0.76, 0.18]], -0.04, 0.04, C.olive);
    trim.prism([[-0.34, -0.2], [-0.52, -0.38], [-0.6, -0.36], [-0.5, -0.2]], -0.12, 0.12, C.orange);
    trim.box(-0.16, 0.03, 0, 0.09, 0.09, 0.34, C.black);
    for (const [x, y] of [[-0.36, 0.12], [-0.56, 0.16], [-0.74, 0.1], [-0.92, 0.08]]) trim.box(x, y, 0, 0.06, 0.06, 0.32, C.black);
  });
}
function troutTail({ pen, solid }: Kit): void {
  pen.at(0, 0, 0, -Math.PI / 2, 0, 0, () => {
    for (const s of [-1, 1]) solid.prism([[0.06, 0], [0.06, 0.09 * s], [-0.42, 0.34 * s], [-0.26, 0]], -0.05, 0.05, C.olive);
  });
}
function wholeTrout(kit: Kit): void {
  troutBody(kit);
  kit.pen.at(0, 0, TAIL_Z, 0, 0, 0, () => troutTail(kit));
}

type HutStyle = "gable" | "stepped" | "flat" | "open";
interface HutPaint { wall: number; roof: number; trim: number; door: number }

const HUT_W = 6, HUT_D = 7;
/** Hut with its door towards +Z. Returns where the smoke leaves the pipe. */
function hut(kit: Kit, style: HutStyle, paint: HutPaint): [number, number, number] {
  const { pen, solid, trim, glow, pool, rng } = kit;
  const w = HUT_W * STUD, d = HUT_D * STUD, open = style === "open";
  const y0 = open ? 0.06 : 0.62, courses = 5, top = y0 + courses * BRICK;

  if (!open) {
    for (const s of [-1, 1]) solid.box(s * 1.6, 0, 0, 0.5, 0.3, d + 0.9, C.brown, 0.05);
    solid.box(0, 0.3, 0, w + 0.3, PLATE, d + 0.3, C.dark, 0.04);
    solid.box(0, 0, d / 2 + 0.75, 2.4, 0.32, 1, C.wood, 0.04);
    trim.studs(0, 0.32, d / 2 + 0.75, 3, 1, C.wood);
  }

  // Brick courses. Each opening is [first stud, last stud, first course, last course).
  for (let side = 0; side < 4; side++) {
    const n = side % 2 ? HUT_D : HUT_W, dist = (side % 2 ? w : d) / 2;
    const gap: [number, number, number, number] | null =
      side === 0 ? (open ? [1, 5, 0, 4] : [2, 4, 0, 4]) : side === 2 ? null : [2, 5, 2, 4];
    pen.at(0, 0, 0, side * Math.PI / 2, 0, 0, () => {
      for (let c = 0; c < courses; c++) {
        const inset = (c + side) % 2;
        let s = inset, first = true;
        while (s < n - inset) {
          const inGap = gap !== null && c >= gap[2] && c < gap[3];
          if (inGap && s >= gap[0] && s < gap[1]) { s = gap[1]; continue; }
          const stop = inGap && s < gap[0] ? gap[0] : n - inset;
          let len = Math.min(first && c % 2 ? 2 : 3, stop - s);
          if (stop - s - len === 1 && len > 1) len--;
          first = false;
          pen.shade = 0.9 + rng() * 0.14;
          solid.box((s + len / 2 - n / 2) * STUD, y0 + c * BRICK, dist - STUD / 2, len * STUD - 0.01, BRICK - 0.01, STUD, paint.wall, 0.045);
          s += len;
        }
      }
      pen.shade = 1;
      if (side % 2) {
        const wy = y0 + 2 * BRICK, ww = 3 * STUD, wh = 2 * BRICK;
        glow.box(0, wy, dist - 0.45, ww, wh, 0.14, C.warm);
        for (const x of [-ww / 2 + 0.08, 0, ww / 2 - 0.08]) trim.box(x, wy, dist - 0.32, 0.16, wh, 0.18, paint.trim);
        for (const y of [wy, wy + wh / 2 - 0.08, wy + wh - 0.16]) trim.box(0, y, dist - 0.32, ww, 0.16, 0.18, paint.trim);
        solid.box(0, wy - 0.2, dist + 0.12, ww + 0.4, 0.2, 0.44, paint.trim, 0.04);
        trim.box(0, wy, dist + 0.14, ww + 0.2, 0.12, 0.34, C.white, 0.04);
        pool.disc(0, 0.05, dist + 1.5, 2.6, 0x8a5a1c, 0, 18);
      }
    });
  }

  if (open) {
    // Peek inside: bench, shelf, lamp, warm back wall.
    trim.box(0, 1.1, -1.55, 3, 0.2, 0.8, C.wood, 0.04);
    trim.box(-1, 2.9, -1.75, 1.1, 0.16, 0.5, C.wood);
    trim.cyl(-1.2, 3.06, -1.75, 0.16, 0.36, C.red);
    trim.cyl(-0.8, 3.06, -1.75, 0.16, 0.3, C.teal);
    glow.box(0.9, 3.5, -1.2, 0.42, 0.55, 0.42, C.warm, 0.06);
    trim.box(0.9, 4.05, -1.2, 0.54, 0.12, 0.54, C.black);
    trim.box(0.9, 4.15, -1.2, 0.06, 0.8, 0.06, C.black);
    pool.disc(0, 0.05, 1.6, 4, 0x7a4c16, 0, 20);
    for (const s of [-1, 1]) solid.box(s * 1.72, y0, d / 2 + 0.03, 0.2, 4 * BRICK, 0.14, paint.trim, 0.03);
    solid.box(0, y0 + 4 * BRICK - 0.1, d / 2 + 0.03, 3.64, 0.22, 0.14, paint.trim, 0.03);
  } else {
    const dz = d / 2 - 0.3, dh = 4 * BRICK;
    solid.box(0, y0, dz, 1.56, dh, 0.24, paint.door, 0.04);
    for (const y of [0.3, 1.5]) trim.box(0, y0 + y, dz + 0.12, 1.1, 0.95, 0.08, paint.trim, 0.03);
    glow.box(0, y0 + 2.75, dz + 0.1, 0.8, 0.7, 0.1, C.warm);
    trim.box(0, y0 + 3.02, dz + 0.15, 0.8, 0.09, 0.08, paint.trim);
    trim.box(0, y0 + 2.75, dz + 0.15, 0.09, 0.7, 0.08, paint.trim);
    trim.cyl(0.56, y0 + 1.7, dz + 0.2, 0.1, 0.2, C.gold);
    for (const s of [-1, 1]) solid.box(s * 0.9, y0, d / 2 + 0.03, 0.2, dh, 0.14, paint.trim, 0.03);
    solid.box(0, y0 + dh - 0.05, d / 2 + 0.06, 2, 0.24, 0.2, paint.trim, 0.03);
    pool.disc(0, 0.05, d / 2 + 1.8, 2.4, 0x7a4c16, 0, 18);
  }

  // Roof.
  const rz = d / 2 + 0.4;
  let pipeBase = top + 0.3;
  if (style === "gable") {
    const half = w / 2 + 0.45, rise = 2;
    const slab = (z0: number, z1: number, a: number, b: number, side: number, lift: number, hex: number): void => {
      const px = (k: number): number => side * (half + (0.4 - half) * k), py = (k: number): number => top + 0.2 + (rise - 0.2) * k;
      solid.prism([[px(a), py(a)], [px(b), py(b)], [px(b), py(b) + lift], [px(a), py(a) + lift]], z0, z1, hex);
    };
    for (let i = 0; i < 4; i++) {
      const z0 = -rz + (i * rz) / 2 + 0.015, z1 = z0 + rz / 2 - 0.03;
      pen.shade = i % 2 ? 1 : 0.92;
      solid.prism([[-half, top], [half, top], [half, top + 0.2], [0.4, top + rise], [-0.4, top + rise], [-half, top + 0.2]], z0, z1, paint.roof);
      pen.shade = 1;
      for (const s of [-1, 1]) slab(z0 + 0.03, z1 - 0.03, 0.3 + rng() * 0.35, 0.97, s, 0.17, C.white);
    }
    for (const s of [-1, 1]) solid.prism([[-half + 0.7, top], [half - 0.7, top], [0, top + rise - 0.45]], s * rz - 0.08, s * rz + 0.08, paint.wall);
    trim.studs(0, top + rise, 0, 1, 8, paint.roof);
    pipeBase = top + 0.6;
  } else if (style === "stepped") {
    const layer: [number, number, number][] = [[7, 8, paint.roof], [5, 6, paint.trim], [3, 4, paint.roof]];
    layer.forEach(([nx, nz, hex], i) => {
      solid.box(0, top + i * 0.5, 0, nx * STUD, 0.5, nz * STUD, hex, 0.05);
      trim.studs(0, top + i * 0.5 + 0.5, 0, nx, nz, i === 2 ? C.white : hex, i === 2 ? 0 : nx - 2, i === 2 ? 0 : nz - 2);
    });
    solid.box(0, top + 1.5, 0, 2.3, 0.18, 3.1, C.white, 0.05);
    pipeBase = top + 0.4;
  } else if (style === "flat") {
    solid.box(0, top, 0, 7 * STUD, PLATE, 8 * STUD, paint.roof, 0.04);
    solid.box(-0.4, top + PLATE, 0.4, 5 * STUD, PLATE, 6 * STUD, C.white, 0.05);
    trim.studs(0, top + PLATE, 0, 7, 8, paint.roof, 5, 6);
    trim.studs(-0.4, top + 2 * PLATE, 0.4, 5, 6, C.white);
    pipeBase = top + 0.3;
  } else {
    pen.at(0, 0, 0, -Math.PI / 2, 0, 0, () => {
      // Outline x runs back to front.
      for (let i = 0; i < 3; i++) {
        const z0 = (i - 1.5) * 1.88, z1 = z0 + 1.85;
        pen.shade = i % 2 ? 0.92 : 1;
        solid.prism([[-rz, top], [rz, top], [rz, top + 1.5], [rz - 0.8, top + 1.5], [-rz, top + 0.3]], z0, z1, paint.roof);
        pen.shade = 1;
        const a = 0.25 + rng() * 0.25, y = (k: number): number => top + 0.3 + 1.2 * k, x = (k: number): number => -rz + (2 * rz - 0.8) * k;
        solid.prism([[x(0.03), y(0.03)], [x(1 - a), y(1 - a)], [x(1 - a), y(1 - a) + 0.18], [x(0.03), y(0.03) + 0.18]], z0 + 0.03, z1 - 0.03, C.white);
      }
    });
    trim.studs(0, top + 1.5, rz - 0.4, 7, 1, paint.roof);
    // Shop sign: a brick trout over the opening.
    solid.box(0, top + 0.15, rz + 0.06, 2.9, 1.15, 0.12, C.white, 0.04);
    pen.at(0.72, top + 0.74, rz + 0.22, Math.PI / 2, 0, 0, () => wholeTrout(kit));
    pipeBase = top + 0.2;
  }

  // Coloured bulbs along the front eave.
  const bulbs = [C.red, C.yellow, C.green, C.azure];
  for (let i = 0; i < 7; i++) glow.box((i - 3) * 0.78, top - 0.16 - (i % 2) * 0.08, rz + 0.1, 0.2, 0.24, 0.2, bulbs[i % 4], 0.05);

  // Stovepipe at the back corner.
  const px = w / 2 - 0.9, pz = -d / 2 + 1.1, tip = top + 3;
  solid.cyl(px, pipeBase, pz, 0.27, tip - pipeBase, C.dark, 10);
  for (const y of [tip - 1.1, tip - 0.3]) trim.cyl(px, y, pz, 0.34, 0.12, C.light, 10);
  solid.cyl(px, tip + 0.22, pz, 0.48, 0.28, C.black, 10, 0.1, true);
  trim.cyl(px, tip, pz, 0.1, 0.25, C.black, 6);
  return [px, tip + 0.45, pz];
}

/** Small parked snowmobile, nose to +Z. */
function parkedSled({ solid, trim, glow, pen }: Kit, hex: number, accent: number): void {
  for (const s of [-1, 1]) {
    solid.box(s * 0.72, 0.02, 1.7, 0.34, 0.12, 1.9, C.black, 0.03);
    pen.at(s * 0.72, 0.06, 2.6, 0, -0.6, 0, () => solid.box(0, 0, 0.2, 0.34, 0.12, 0.5, C.black, 0.03));
    solid.box(s * 0.6, 0.12, 1.7, 0.16, 0.6, 0.3, C.dark);
    solid.box(s * 0.72, 0.55, -0.4, 0.4, 0.14, 2.6, accent, 0.03);
  }
  solid.box(0, 0.05, -1, 1, 0.62, 3.2, C.black, 0.12);
  for (let i = 0; i < 6; i++) trim.box(0, 0.02, -2.4 + i * 0.56, 1.06, 0.68, 0.12, C.dark);
  solid.box(0, 0.6, 0.1, 1.5, 0.62, 3.1, hex, 0.06);
  pen.at(0, 0, 0, -Math.PI / 2, 0, 0, () => {
    solid.prism([[1.6, 0.5], [2.9, 0.55], [2.9, 0.75], [1.9, 1.35], [0.8, 1.6], [0.8, 0.6]], -0.7, 0.7, hex);
    solid.prism([[0.75, 1.55], [1.25, 1.45], [0.85, 2.15], [0.75, 2.15]], -0.55, 0.55, C.ice);
  });
  trim.box(0, 1.2, 1.55, 0.36, 0.36, 1.2, accent, 0.05);
  solid.box(0, 1.2, -0.85, 0.85, 0.36, 2.3, C.black, 0.08);
  solid.box(0, 1.5, -1.8, 0.85, 0.4, 0.3, C.black, 0.06);
  trim.box(0, 1.9, 0.6, 1.5, 0.12, 0.12, C.black);
  solid.box(0, 0.62, -1.95, 1.2, 0.36, 1.2, hex, 0.05);
  trim.stud(0, 0.98, -2.28, hex);
  for (const s of [-1, 1]) glow.box(s * 0.42, 0.95, 2.45, 0.34, 0.2, 0.16, C.cream);
  glow.box(0, 0.72, -2.57, 0.8, 0.18, 0.1, C.red);
}

export function campSled(hex: number, accent: number): THREE.BufferGeometry {
  const pen = new Pen(), all = new Sink(pen);
  pen.at(0, 0, 0, Math.PI, 0, 0, () => parkedSled({ pen, solid: all, trim: all, glow: all, pool: all, far: all, rng: Math.random }, hex, accent));
  return all.geometry(false);
}

function lantern({ solid, trim, glow, pool }: Kit): void {
  solid.box(0, 0, 0, 0.6, 0.16, 0.6, C.black, 0.03);
  glow.box(0, 0.16, 0, 0.42, 0.6, 0.42, C.warm, 0.06);
  for (const a of [-1, 1]) for (const b of [-1, 1]) trim.box(a * 0.24, 0.16, b * 0.24, 0.07, 0.6, 0.07, C.black);
  solid.box(0, 0.76, 0, 0.6, 0.14, 0.6, C.black, 0.03);
  trim.cyl(0, 0.9, 0, 0.14, 0.16, C.black, 6);
  pool.disc(0, 0.055, 0, 2.7, 0x7d4e18, 0, 20);
}

function bucket({ pen, solid, trim }: Kit, hex: number, fish: boolean): void {
  solid.cyl(0, 0, 0, 0.36, 0.75, hex, 12, 0.46);
  trim.cyl(0, 0.72, 0, 0.5, 0.09, C.white, 12);
  trim.disc(0, 0.82, 0, 0.42, fish ? C.water : C.ice, fish ? C.water : C.ice, 12);
  if (fish) for (const s of [-1, 1]) pen.at(s * 0.14, 0.62, 0, s * 0.8, 0.25 * s, 0.3 * s, () => {
    for (const k of [-1, 1]) trim.prism([[0, 0], [0.07 * k, 0], [0.26 * k, 0.55], [0, 0.42]], -0.04, 0.04, C.olive);
  });
}

function cooler({ solid, trim }: Kit, hex: number): void {
  solid.box(0, 0, 0, 1.6, 0.8, 0.95, hex, 0.06);
  solid.box(0, 0.8, 0, 1.66, 0.24, 1.0, C.white, 0.06);
  trim.studs(0, 1.04, 0, 2, 1, C.white);
  trim.box(0, 0.5, 0.5, 0.5, 0.14, 0.1, C.white);
}

/** Folding stool with crossed legs. */
function stool({ pen, solid }: Kit, hex: number): void {
  const full = pen.m;
  pen.m = full.clone().scale(new THREE.Vector3(FISHER, FISHER * (HIP_SIT - 0.18) / 0.94, FISHER));
  for (const s of [-1, 1]) for (const lean of [-0.72, 0.72])
    pen.at(s * 0.38, 0.42, 0, 0, lean, 0, () => solid.box(0, -0.52, 0, 0.09, 1.04, 0.09, C.light));
  solid.box(0, 0.8, 0, 0.98, 0.14, 0.86, hex, 0.04);
  pen.m = full;
}

function auger({ pen, solid, trim }: Kit): void {
  trim.cyl(0, 0, 0, 0.62, 0.1, C.white, 10);
  solid.cyl(0, 0, 0, 0.07, 2.2, C.light, 6);
  for (let i = 0; i < 9; i++) pen.at(0, 0.12 + i * 0.17, 0, i * 0.7, 0, 0.16, () => solid.box(0, 0, 0, 0.72, 0.06, 0.3, C.red));
  solid.box(0, 2.15, 0, 0.7, 0.55, 0.55, C.orange, 0.06);
  trim.stud(0, 2.7, 0, C.orange);
  solid.box(0, 2.3, 0, 1.7, 0.13, 0.13, C.black);
  for (const s of [-1, 1]) solid.box(s * 0.85, 2.1, 0, 0.14, 0.5, 0.14, C.black);
}

function fishRack(kit: Kit): void {
  const { pen, solid, trim } = kit;
  for (const s of [-1, 1]) for (const r of [-0.3, 0.3])
    pen.at(s * 1.35, 0, r * 1.6, 0, -r, 0, () => solid.box(0, 0, 0, 0.16, 2.35, 0.16, C.brown));
  solid.box(0, 2.2, 0, 3.1, 0.16, 0.16, C.wood);
  for (let i = 0; i < 3; i++) {
    trim.box((i - 1) * 0.85, 1.95, 0, 0.04, 0.3, 0.04, C.white);
    pen.at((i - 1) * 0.85, 1.95, 0, Math.PI / 2, -Math.PI / 2, 0, () => wholeTrout(kit));
  }
}

function fireBarrel({ pen, solid, trim, glow, pool }: Kit): void {
  solid.cyl(0, 0.12, 0, 0.75, 1.5, C.dark, 14);
  for (const y of [0.12, 0.82, 1.5]) trim.cyl(0, y, 0, 0.81, 0.14, C.darkRed, 14);
  glow.disc(0, 1.65, 0, 0.66, C.flame, C.red, 12);
  for (let i = 0; i < 6; i++) pen.at(0, 0.42, 0, (i * TAU) / 6, 0, 0, () => glow.box(0, 0, 0.74, 0.22, 0.22, 0.06, C.flame));
  for (let i = 0; i < 3; i++) pen.at(0, 1.45, 0, i * 1.1, 0.35, 0.3, () => trim.cyl(0, 0, 0, 0.12, 0.75, C.brown, 6));
  pool.disc(0, 0.055, 0, 5.2, 0x8a4712, 0, 24);
}

function hole({ pen, trim, solid, rng }: Kit): void {
  trim.disc(0, 0.075, 0, 0.66, C.water, 0x123a6b, 14); // Above the lamp pools, so water stays dark.
  const n = 11;
  for (let i = 0; i < n; i++) pen.at(0, 0, 0, ((i + rng() * 0.4) * TAU) / n, 0, 0, () => {
    const h = 0.1 + rng() * 0.14, wide = 0.4 + rng() * 0.16;
    solid.box(0, 0, 0.76 + rng() * 0.08, wide, h, 0.36, rng() < 0.4 ? C.ice : C.white, 0.05);
    if (i % 3 === 0) trim.cyl(0, 0, 1.12 + rng() * 0.2, 0.17, 0.13, C.ice);
  });
}

/** Wooden cross over the hole with a reel. The flag itself is a separate bone at (0.5, 0.42). */
function tipUp({ solid, trim }: Kit): void {
  solid.box(0, 0.2, 0, 2.1, 0.12, 0.24, C.wood, 0.03);
  solid.box(0, 0.14, 0, 0.24, 0.12, 1.9, C.wood, 0.03);
  solid.box(0, 0.3, 0, 0.18, 0.5, 0.18, C.wood);
  trim.cyl(0, 0.62, 0, 0.24, 0.14, C.red, 10);
}
function tipFlag({ solid, trim }: Kit, hex: number): void {
  trim.box(0, 0, 0, 0.07, 1.9, 0.07, C.black);
  solid.box(0.42, 1.25, 0, 0.8, 0.6, 0.07, hex, 0.02);
}

interface Outfit { jacket: number; accent: number; pants: number; hat: number; scarf: number; cut: "puffer" | "plaid" | "parka" | "bib"; hatKind: "beanie" | "trapper" | "hood" | "brim" | "band" }
const OUTFITS: readonly Outfit[] = [
  { jacket: C.red, accent: C.black, pants: C.navy, hat: C.brown, scarf: C.cream, cut: "plaid", hatKind: "trapper" },
  { jacket: C.yellow, accent: C.dark, pants: C.black, hat: C.azure, scarf: C.azure, cut: "puffer", hatKind: "beanie" },
  { jacket: C.teal, accent: C.navy, pants: C.navy, hat: C.teal, scarf: C.yellow, cut: "parka", hatKind: "hood" },
  { jacket: C.orange, accent: C.black, pants: C.brown, hat: C.tan, scarf: C.red, cut: "bib", hatKind: "brim" },
  { jacket: C.lavender, accent: C.white, pants: C.dark, hat: C.magenta, scarf: C.white, cut: "puffer", hatKind: "beanie" },
  { jacket: C.darkGreen, accent: C.yellow, pants: C.tan, hat: C.dark, scarf: C.orange, cut: "plaid", hatKind: "trapper" },
  { jacket: C.blue, accent: C.white, pants: C.dark, hat: C.white, scarf: C.red, cut: "parka", hatKind: "band" },
  { jacket: C.magenta, accent: C.navy, pants: C.black, hat: C.magenta, scarf: C.lime, cut: "parka", hatKind: "hood" },
  { jacket: C.lime, accent: C.darkGreen, pants: C.brown, hat: C.red, scarf: C.red, cut: "bib", hatKind: "beanie" },
];
const SKINS = [0xf2c79b, 0xd9a06c, 0xa86f42, 0x744726, 0xe8b48a] as const;
const HAIR = [0x3a2415, 0x8a4b1f, 0xc9a24a, 0x9b9b98, 0x1d1a1a] as const;

const FISHER = 0.47, FISHER_RADIUS = 0.52;
const HIP_STAND = 1.32, HIP_SIT = 0.8, THIGH = 0.6, SHOULDER_X = 0.79, SHOULDER_Y = 1.02, HEAD_Y = 1.2, HAND = 0.92, ROD = 1.9;

interface FisherBones { torso: number; head: number; thighR: number; thighL: number; shinR: number; shinL: number; armR: number; armL: number; rod: number; line: number }

function fisherParts(kit: Kit, o: Outfit, skin: number, hair: number, beard: boolean, goggles: boolean, mug: boolean, b: FisherBones): void {
  const { pen, solid, trim } = kit;

  pen.bone = b.torso;
  if (o.cut === "puffer") {
    for (let i = 0; i < 3; i++) solid.box(0, -0.06 + i * 0.41, 0, 1.36 - i * 0.03, 0.41, 0.92 - i * 0.03, o.jacket, 0.1);
    trim.box(0, 0, 0.46, 0.07, 1.1, 0.04, o.accent);
  } else {
    solid.box(0, 0.02, 0, 1.3, 1.16, 0.82, o.jacket, 0.07);
  }
  if (o.cut === "plaid") {
    for (const x of [-0.44, 0, 0.44]) trim.box(x, 0.06, 0, 0.13, 1.06, 0.85, o.accent);
    for (const y of [0.2, 0.55, 0.9]) trim.box(0, y, 0, 1.33, 0.1, 0.845, o.accent);
  } else if (o.cut === "parka") {
    solid.box(0, -0.24, 0, 1.38, 0.34, 0.9, o.jacket, 0.06);
    trim.box(0, -0.2, 0.44, 0.1, 1.3, 0.06, o.accent);
    for (const s of [-1, 1]) trim.box(s * 0.38, 0.12, 0.42, 0.38, 0.34, 0.08, o.accent, 0.03);
  } else if (o.cut === "bib") {
    solid.box(0, 0, 0.03, 1.02, 0.72, 0.86, o.pants, 0.05);
    for (const s of [-1, 1]) {
      trim.box(s * 0.36, 0.68, 0, 0.16, 0.5, 0.87, o.pants);
      trim.box(s * 0.36, 0.6, 0.45, 0.12, 0.12, 0.06, C.gold);
    }
  }
  trim.box(0, -0.1, 0, 1.33, 0.14, 0.86, C.black);
  solid.box(0, 1.02, 0, 0.96, 0.26, 0.88, o.scarf, 0.07);
  trim.box(0.3, 0.45, 0.46, 0.26, 0.65, 0.1, o.scarf, 0.03);

  pen.bone = b.head;
  const y = 0.02;
  solid.box(0, y, 0, 0.94, 0.88, 0.88, skin, 0.13);
  for (const s of [-1, 1]) {
    trim.box(s * 0.21, y + 0.42, 0.44, 0.12, 0.17, 0.03, C.black);
    trim.box(s * 0.185, y + 0.52, 0.452, 0.045, 0.05, 0.03, C.white);
    trim.box(s * 0.21, y + 0.65, 0.44, 0.2, 0.05, 0.04, hair);
  }
  if (beard) {
    solid.box(0, y - 0.1, 0.1, 0.98, 0.34, 0.78, hair, 0.06);
    trim.box(0, y + 0.24, 0.42, 0.56, 0.1, 0.12, hair, 0.02);
  } else {
    trim.box(0, y + 0.2, 0.44, 0.28, 0.06, 0.03, C.darkRed);
    for (const s of [-1, 1]) trim.box(s * 0.16, y + 0.23, 0.44, 0.06, 0.07, 0.03, C.darkRed);
  }
  trim.box(0, y + 0.3, 0.46, 0.13, 0.13, 0.12, skin, 0.03);
  const hy = y + 0.7;
  if (o.hatKind === "beanie") {
    solid.box(0, hy, 0, 1.04, 0.26, 0.98, C.white, 0.07);
    solid.box(0, hy + 0.24, 0, 0.92, 0.32, 0.88, o.hat, 0.12);
    solid.cyl(0, hy + 0.55, 0, 0.22, 0.24, C.white, 10, 0.16);
  } else if (o.hatKind === "trapper") {
    solid.box(0, hy + 0.02, 0, 1.02, 0.46, 0.96, o.hat, 0.1);
    solid.box(0, hy + 0.02, 0.44, 0.96, 0.36, 0.2, C.tan, 0.06);
    for (const s of [-1, 1]) solid.box(s * 0.54, hy - 0.58, -0.04, 0.18, 0.7, 0.5, C.tan, 0.05);
    trim.stud(0, hy + 0.48, 0, o.hat);
  } else if (o.hatKind === "hood") {
    solid.box(0, hy, -0.08, 1.16, 0.38, 1.02, o.hat, 0.1);
    solid.box(0, y - 0.08, -0.38, 1.16, 0.9, 0.42, o.hat, 0.08);
    for (const s of [-1, 1]) {
      solid.box(s * 0.53, y - 0.06, -0.02, 0.14, 0.9, 0.74, o.hat, 0.04);
      solid.box(s * 0.53, y - 0.04, 0.4, 0.2, 0.86, 0.18, C.cream, 0.06);
    }
    solid.box(0, hy, 0.44, 1.2, 0.24, 0.2, C.cream, 0.07);
  } else if (o.hatKind === "brim") {
    solid.box(0, hy, 0, 1.5, 0.12, 1.6, o.hat, 0.04);
    for (const s of [-1, 1]) solid.box(s * 0.72, hy + 0.05, 0, 0.12, 0.2, 1.3, o.hat, 0.04);
    solid.box(0, hy + 0.1, 0, 0.86, 0.44, 0.9, o.hat, 0.1);
    trim.box(0, hy + 0.12, 0, 0.9, 0.12, 0.94, C.darkRed);
  } else {
    solid.box(0, hy - 0.02, -0.02, 1, 0.3, 0.94, hair, 0.1);
    solid.box(0, y + 0.1, -0.36, 0.98, 0.7, 0.26, hair, 0.08);
    trim.box(0, hy - 0.06, 0, 1.03, 0.2, 0.97, o.hat, 0.04);
    trim.stud(0, hy + 0.26, 0, hair);
  }
  if (goggles) {
    trim.box(0, y + 0.38, 0.46, 0.74, 0.28, 0.1, C.black, 0.04);
    trim.box(0, y + 0.42, 0.5, 0.62, 0.2, 0.08, C.orange, 0.03);
  }

  for (const s of [-1, 1]) {
    pen.bone = s < 0 ? b.thighR : b.thighL;
    solid.box(0, -THIGH - 0.08, 0, 0.56, THIGH + 0.18, 0.64, o.pants, 0.07);
    pen.bone = s < 0 ? b.shinR : b.shinL;
    solid.box(0, -0.42, 0, 0.52, 0.48, 0.58, o.pants, 0.05);
    solid.box(0, -0.72, 0.08, 0.6, 0.42, 0.84, C.black, 0.07);
    trim.box(0, -0.36, 0, 0.62, 0.12, 0.68, C.cream, 0.04);

    // Bent arm: upper sleeve, forearm, mitten around the grip point (0, -HAND, 0.1).
    pen.bone = s < 0 ? b.armR : b.armL;
    solid.box(0, -0.42, 0, 0.42, 0.56, 0.5, o.jacket, 0.08);
    pen.at(0, -0.36, 0, 0, -0.22, 0, () => {
      solid.box(0, -0.42, 0, 0.4, 0.46, 0.46, o.jacket, 0.07);
      trim.box(0, -0.46, 0, 0.46, 0.12, 0.52, o.accent, 0.03);
      solid.box(0, -0.76, 0.02, 0.4, 0.34, 0.44, o.scarf, 0.09);
      if (mug && s > 0) {
        solid.cyl(0, -0.72, 0.42, 0.17, 0.34, C.white, 10, 0.17, true);
        trim.disc(0, -0.375, 0.42, 0.14, C.brown, C.brown, 10);
      }
    });
  }

  pen.bone = b.rod;
  pen.at(0, 0, 0, 0, Math.PI / 2, 0, () => {
    trim.cyl(0, -0.25, 0, 0.08, 0.6, C.wood, 6);
    trim.cyl(0, 0.35, 0, 0.045, ROD - 0.35, o.accent === C.black ? C.orange : o.accent, 5, 0.025);
  });
  trim.box(0, -0.26, 0.2, 0.12, 0.24, 0.24, C.light, 0.03);
  pen.bone = b.line;
  trim.box(0, 0, 0, 0.022, 1, 0.022, C.white);
}

interface DogBones { body: number; head: number; tail: number; legs: number[] }
function dogParts({ pen, solid, trim }: Kit, coat: number, b: DogBones): void {
  pen.bone = b.body;
  solid.box(0, -0.3, 0, 0.72, 0.62, 1.5, coat, 0.1);
  solid.box(0, -0.34, 0.3, 0.66, 0.4, 0.8, C.white, 0.08);
  trim.stud(0, 0.32, -0.3, coat);
  solid.box(0, 0.02, 0.74, 0.62, 0.36, 0.2, C.red, 0.06);
  trim.cyl(0, -0.1, 0.84, 0.09, 0.12, C.gold, 8);
  pen.bone = b.head;
  solid.box(0, 0, 0.1, 0.74, 0.62, 0.66, coat, 0.1);
  solid.box(0, 0, 0.5, 0.42, 0.34, 0.5, C.tan, 0.06);
  trim.box(0, 0.2, 0.74, 0.2, 0.16, 0.1, C.black, 0.02);
  trim.box(0.06, -0.12, 0.6, 0.16, 0.14, 0.2, C.pink, 0.02);
  for (const s of [-1, 1]) {
    trim.box(s * 0.2, 0.34, 0.42, 0.1, 0.13, 0.04, C.black);
    solid.prism([[s * 0.36, 0.58], [s * 0.12, 0.58], [s * 0.3, 0.92]], 0, 0.14, C.black);
  }
  pen.bone = b.tail;
  pen.at(0, 0, 0, 0, -0.7, 0, () => solid.box(0, 0, 0, 0.22, 0.75, 0.24, coat, 0.07));
  b.legs.forEach((bone) => {
    pen.bone = bone;
    solid.box(0, -0.62, 0, 0.24, 0.7, 0.28, coat, 0.05);
    trim.box(0, -0.64, 0.03, 0.27, 0.16, 0.34, C.white, 0.04);
  });
}

export function campPortrait(fish: number | "cooler" | "rack") {
  const pen = new Pen(), parts = new Sink(pen);
  const kit = { pen, solid: parts, trim: parts, glow: parts, pool: parts, far: parts, rng: mulberry(0) };
  if (fish === "cooler" || fish === "rack") {
    if (fish === "cooler") cooler(kit, C.red);
    else fishRack(kit);
    return parts.geometry(false).rotateY(2.65);
  }
  if (fish >= 0) {
    wholeTrout(kit);
    const g = parts.geometry(false), colors = g.attributes.color;
    const palette = [[0x498c77, C.pink], [0xb09143, 0xe45024], [0x405e45, 0xffb92e], [0x305372, 0x92d7df]][fish];
    const c = new THREE.Color();
    for (let k = 0; k < colors.count; k++) {
      const hex = c.fromBufferAttribute(colors, k).getHex();
      if (hex !== C.olive && hex !== C.pink) continue;
      c.setHex(palette[hex === C.olive ? 0 : 1]); colors.setXYZ(k, c.r, c.g, c.b);
    }
    return g.rotateY(Math.PI);
  }
  dogParts(kit, C.gold, { body: 0, head: 1, tail: 2, legs: [3,4,5,6] });
  const g = parts.geometry(true), p = g.attributes.position, bones = g.attributes.skinIndex;
  const offsets = [[0,0,0], [0,.22,.78], [0,.16,-.72], [-.24,-.22,.52], [.24,-.22,.52], [-.24,-.22,-.54], [.24,-.22,-.54]];
  for (let k = 0; k < p.count; k++) {
    const [x,y,z] = offsets[bones.getX(k)]; p.setXYZ(k,p.getX(k)+x,p.getY(k)+y,p.getZ(k)+z);
  }
  return g.rotateY(Math.PI);
}

// ───────────────────────── live records ─────────────────────────

/** Anything a sled can knock apart. gone counts down to the rebuild, size grows back to 1. */
interface Item { bone: number; x: number; z: number; yaw: number; colors: number[]; hits: number[]; gone: number; size: number }

interface TipUp { item: Item; flag: number; fish: number; tail: number; fisher: Fisher; standX: number; standZ: number; up: number; vel: number; raised: boolean }

/** What a fisher is doing. The catch runs GO, PULL, SHOW, DROP, BACK. */
const FISH = 0, GO = 1, PULL = 2, SHOW = 3, DROP = 4, BACK = 5, LEAP = 6, CLEAR = 7;

// Slots of a fisher's pose.
const HIP = 0, LEAN = 1, TWIST = 2, HYAW = 3, HPIT = 4, ARX = 5, ARZ = 6, ALX = 7, ALZ = 8, TR = 9, TL = 10, SR = 11, SL = 12, RODP = 13, SLOTS = 14;

interface Fisher {
  b: FisherBones; item: Item; collider: number;
  holeX: number; holeZ: number; homeX: number; homeZ: number; homeYaw: number;
  seated: boolean; mug: boolean; phase: number;
  x: number; z: number; hop: number; roll: number; yaw: number; pose: Float32Array;
  state: number; clock: number; tip: TipUp | null; catchSize: number;
  leapFromX: number; leapFromZ: number; leapToX: number; leapToZ: number;
  wave: number; bored: number; cheer: number;
}

/** A player's try at a hole. */
interface Cast { game: Fishing | null; dx: number; dz: number; hole: number; phase: 0 | 1 | 2 | 3; clock: number; kind: 0 | 1 | 2; size: number; bobber: number; fish: number; tail: number; boot: number; gold: number }

interface Dog { b: DogBones; x: number; z: number; yaw: number; sit: number; toX: number; toZ: number; clock: number; pet: number; hop: number; stride: number }

interface Puff { bone: number; item: Item; x: number; y: number; z: number; phase: number; size: number }

/** Matrices live in camp space and are written straight into the bone texture. */
class RigidSkeleton extends THREE.Skeleton {
  constructor(count: number) {
    const bone = new THREE.Bone(), unit = new THREE.Matrix4();
    super(new Array<THREE.Bone>(count).fill(bone), new Array<THREE.Matrix4>(count).fill(unit));
    this.computeBoneTexture();
  }
  /** The camp writes the matrices itself, so the renderer has nothing to collect. */
  override update(): void {}
}

// ───────────────────────── the camp ─────────────────────────

export function iceCamp(seed: number, size: "small" | "large"): IceCamp {
  const rng = mulberry(seed * 7919 + (size === "large" ? 17 : 5));
  const large = size === "large";
  const radius = large ? 34 : 14, laneHalf = large ? LANE_HALF : 0;

  const pen = new Pen();
  const kit: Kit = { pen, solid: new Sink(pen), trim: new Sink(pen), glow: new Sink(pen), pool: new Sink(pen), far: new Sink(pen), rng };
  let bones = 0;
  const newBone = (): number => bones++;

  const colliders: Collider[] = [];
  const owner: Item[] = [];
  const reach: number[] = [];
  const items: Item[] = [];
  const holes: { x: number; z: number }[] = [];
  const fishers: Fisher[] = [];
  const tips: TipUp[] = [];
  const puffs: Puff[] = [];
  const parked: { sled: ParkedSled; far: Sink; mesh?: THREE.Mesh }[] = [];

  const addCollider = (item: Item, x: number, z: number, r: number, kind: Collider["kind"]): number => {
    colliders.push({ x, z, r, kind });
    owner.push(item);
    reach.push(r);
    item.hits.push(colliders.length - 1);
    return colliders.length - 1;
  };
  const addItem = (x: number, z: number, yaw: number, colors: number[], draw: () => void): Item => {
    const item: Item = { bone: newBone(), x, z, yaw, colors, hits: [], gone: 0, size: 1 };
    items.push(item);
    pen.bone = item.bone;
    draw();
    return item;
  };
  const addProp = (x: number, z: number, r: number, yaw: number, colors: number[], draw: () => void): Item => {
    const item = addItem(x, z, yaw, colors, draw);
    addCollider(item, x, z, r, "prop");
    return item;
  };
  const farBox = (x: number, z: number, yaw: number, y: number, w: number, h: number, d: number, hex: number): void =>
    pen.at(x, 0, z, yaw, 0, 0, () => kit.far.box(0, y, 0, w, h, d, hex));

  /** Room for something of radius r, off the lane, inside the camp, clear of holes and colliders. */
  const free = (x: number, z: number, r: number, skip = -1): boolean => {
    if (Math.abs(z) < laneHalf + r && laneHalf > 0) return false;
    if (Math.hypot(x, z) + r > radius) return false;
    for (let i = 0; i < colliders.length; i++) {
      const c = colliders[i];
      if (i !== skip && Math.hypot(c.x - x, c.z - z) < reach[i] + r + 0.1) return false;
    }
    for (let i = 0; i < holes.length; i++) if (Math.hypot(holes[i].x - x, holes[i].z - z) < r + 0.85) return false;
    return true;
  };
  const near = (x: number, z: number, from: number, r: number): { x: number; z: number } | null => {
    const start = rng() * TAU;
    for (let ring = 0; ring < 5; ring++) for (let i = 0; i < 14; i++) {
      const a = start + (i * TAU) / 14, d = from + ring * 0.7;
      const px = x + Math.sin(a) * d, pz = z + Math.cos(a) * d;
      if (free(px, pz, r)) return { x: px, z: pz };
    }
    return null;
  };

  // ── layout ──
  const flipX = rng() < 0.5 ? -1 : 1, flipZ = rng() < 0.5 ? -1 : 1;
  const jit = (a: number): number => (rng() - 0.5) * a;
  const paints = shuffled<HutPaint>([
    { wall: C.red, roof: C.dark, trim: C.white, door: C.darkGreen },
    { wall: C.azure, roof: C.navy, trim: C.white, door: C.yellow },
    { wall: C.yellow, roof: C.red, trim: C.white, door: C.blue },
    { wall: C.green, roof: C.brown, trim: C.cream, door: C.red },
    { wall: C.orange, roof: C.navy, trim: C.white, door: C.teal },
    { wall: C.lavender, roof: C.dark, trim: C.yellow, door: C.magenta },
  ], rng);

  const placeHut = (x: number, z: number, yaw: number, style: HutStyle, paint: HutPaint): Item => {
    let pipe: [number, number, number] = [0, 0, 0];
    const item = addItem(x, z, yaw, [paint.wall, paint.wall, paint.roof, paint.trim, paint.door, C.white], () => { pipe = hut(kit, style, paint); });
    addCollider(item, x, z, 3.3, "hut");
    farBox(x, z, yaw, 0, 4.8, 5.4, 5.6, paint.wall);
    farBox(x, z, yaw, 5.4, 5.6, 0.7, 6.4, paint.roof);
    farBox(x, z, yaw, 6.1, 3.4, 0.6, 5, C.white);
    farBox(x + Math.sin(yaw) * 2.8, z + Math.cos(yaw) * 2.8, yaw, 0.6, 1.6, 3.8, 0.2, style === "open" ? C.black : paint.door);
    const c = Math.cos(yaw), s = Math.sin(yaw);
    for (let i = 0; i < 4; i++) {
      const bone = newBone();
      pen.bone = bone;
      const tone = i % 2 ? C.white : C.light;
      kit.solid.cyl(0, -0.12, 0, 0.42, 0.24, tone, 10, 0.42, true);
      kit.trim.stud(0, 0.12, 0, tone);
      puffs.push({ bone, item, x: x + pipe[0] * c + pipe[2] * s, y: pipe[1], z: z - pipe[0] * s + pipe[2] * c, phase: i / 4 + rng() * 0.08, size: 1 });
    }
    return item;
  };

  const outfits = shuffled(OUTFITS, rng);
  const placeHole = (x: number, z: number): number => {
    pen.bone = ground;
    pen.at(x, 0, z, rng() * TAU, 0, 0, () => hole(kit));
    return holes.push({ x, z }) - 1;
  };
  const placeFisher = (hx: number, hz: number, x: number, z: number, seated: boolean): void => {
    const o = outfits[fishers.length % outfits.length];
    const yaw = Math.atan2(hx - x, hz - z);
    const item = addItem(x, z, yaw, [o.jacket, o.jacket, o.pants, o.hat, o.scarf, C.black], () => {
      if (seated) stool(kit, o.accent === C.black ? C.green : o.accent);
    });
    const b: FisherBones = {
      torso: newBone(), head: newBone(), thighR: newBone(), thighL: newBone(), shinR: newBone(), shinL: newBone(),
      armR: newBone(), armL: newBone(), rod: newBone(), line: newBone(),
    };
    const mug = rng() < 0.35, beard = rng() < 0.4, goggles = !beard && o.hatKind !== "brim" && rng() < 0.4;
    fisherParts(kit, o, SKINS[Math.floor(rng() * SKINS.length)], HAIR[Math.floor(rng() * HAIR.length)], beard, goggles, mug, b);
    const pose = new Float32Array(SLOTS);
    pose[HIP] = seated ? HIP_SIT : HIP_STAND;
    fishers.push({
      b, item, collider: addCollider(item, x, z, FISHER_RADIUS, "fisher"),
      holeX: hx, holeZ: hz, homeX: x, homeZ: z, homeYaw: yaw, seated, mug, phase: rng() * 50,
      x, z, hop: 0, roll: 0, yaw, pose, state: FISH, clock: 0, tip: null, catchSize: 1,
      leapFromX: x, leapFromZ: z, leapToX: x, leapToZ: z, wave: 0, bored: 0, cheer: 0,
    });
    for (const [y, w, h, d, hex] of [[0, 1.1, 1.3, 0.7, o.pants], [1.3, 1.9, 1.2, 0.9, o.jacket], [2.5, 1, 1, 1, o.hat]])
      farBox(x, z, yaw, y * FISHER, w * FISHER, h * FISHER, d * FISHER, hex);
  };

  const ground = newBone();
  const at = (x: number, z: number): { x: number; z: number } => ({ x: x * flipX + jit(1), z: z * flipZ + jit(0.8) });

  const styles: HutStyle[] = large ? shuffled<HutStyle>(["gable", "stepped", "flat"], rng) : [rng() < 0.5 ? "gable" : "stepped"];
  const hutSpots = large ? [at(-18, 11.7), at(9.5, 13.2), at(21, -12)] : [at(-1, -8.6)];
  hutSpots.forEach((p, i) => placeHut(p.x, p.z, (p.z > 0 ? Math.PI : 0) + jit(0.3), styles[i], paints[i]));
  if (large) {
    // Open hut with a fisher at a hole inside.
    const p = at(-2.4, -12.6), yaw = p.z > 0 ? Math.PI : 0, f = p.z > 0 ? -1 : 1;
    placeHut(p.x, p.z, yaw, "open", paints[3]);
    placeHole(p.x, p.z + 1.5 * f);
    placeFisher(p.x, p.z + 1.5 * f, p.x, p.z - 0.75 * f, true);
  }

  if (large) {
    // Lantern string zigzags over the lane, well above a rider's head.
    const posts: [number, number][] = ([[-12.5, 6.2], [-6, -6.2], [0.5, 6.2], [7, -6.2]] as [number, number][]).map(([x, z]) => [x * flipX, z * flipZ]);
    const high = 7.4;
    const string = addItem(0, 0, 0, [C.brown, C.brown, C.black, C.yellow, C.orange], () => {
      const lamps = [C.warm, C.red, C.lime, C.warm, C.azure, C.yellow];
      let k = 0;
      posts.forEach(([x, z], i) => {
        kit.solid.box(x, 0, z, 0.8, 0.5, 0.8, C.white, 0.06);
        for (let j = 0; j < 7; j++) kit.solid.box(x, 0.5 + j * BRICK, z, 0.36, BRICK - 0.02, 0.36, j % 2 ? C.white : C.red, 0.04);
        kit.trim.stud(x, 0.5 + 7 * BRICK, z, C.red);
        const next = posts[i + 1];
        if (!next) return;
        const steps = 9, dx = next[0] - x, dz = next[1] - z, yaw = Math.atan2(dx, dz), run = Math.hypot(dx, dz) / steps;
        const sag = (u: number): number => high - 0.1 - 4.4 * u * (1 - u);
        for (let j = 0; j < steps; j++) {
          const u = j / steps, v = (j + 1) / steps, drop = sag(u) - sag(v);
          pen.at(x + dx * u, sag(u), z + dz * u, yaw, Math.atan2(drop, run), 0, () => kit.trim.box(0, -0.03, Math.hypot(run, drop) / 2, 0.06, 0.06, Math.hypot(run, drop), C.black));
          if (j === 0) continue;
          const hex = lamps[k++ % lamps.length];
          kit.trim.box(x + dx * u, sag(u) - 0.2, z + dz * u, 0.26, 0.14, 0.26, C.black);
          kit.glow.box(x + dx * u, sag(u) - 0.66, z + dz * u, 0.42, 0.46, 0.42, hex, 0.09);
          kit.pool.disc(x + dx * u, 0.05, z + dz * u, 1.7, 0x4a3010, 0, 12);
        }
      });
    });
    for (const [x, z] of posts) addCollider(string, x, z, 0.5, "prop");
  }

  // Holes with their fishers. The figure stands on the far side from the lane so racers see its face.
  const spots: [number, number, boolean][] = large
    ? [[-8.5, 7.2, false], [3, -7.6, false], [-14.5, -7.4, true], [16.8, 7.3, false], [12.5, -7.6, true], [-25.5, -8.4, false], [2.8, 8.6, true], [26, 7.8, false]]
    : [[-5.6, 1.6, true], [4.6, 2.4, false], [0.4, 6.4, false]];
  const count = large ? 6 + Math.floor(rng() * 3) : 3;
  for (const [sx, sz, seated] of spots.slice(0, count)) {
    const p = at(sx, sz);
    const a = (large ? (p.z > 0 ? 0 : Math.PI) : Math.atan2(p.x, p.z)) + jit(0.7);
    placeHole(p.x, p.z);
    placeFisher(p.x, p.z, p.x + Math.sin(a) * 2.1, p.z + Math.cos(a) * 2.1, seated);
  }

  // A tip-up near most fishers, with a place to stand beside it.
  const flagColors = [C.orange, C.red, C.lime, C.yellow, C.magenta];
  for (const f of fishers.slice(large ? 1 : 0)) {
    if (tips.length >= (large ? 6 : 2)) break;
    for (let tries = 0; tries < 24; tries++) {
      const p = near(f.homeX, f.homeZ, 3.1, 1.05);
      if (!p) break;
      if (holes.some((h) => Math.hypot(h.x - p.x, h.z - p.z) < 2.7)) continue; // Slush rims must not touch.
      const away = Math.hypot(p.x - f.homeX, p.z - f.homeZ), k = 1 - 1.75 / away;
      const sx = f.homeX + (p.x - f.homeX) * k, sz = f.homeZ + (p.z - f.homeZ) * k;
      if (!free(sx, sz, 0.9, f.collider)) continue;
      placeHole(p.x, p.z);
      const hex = flagColors[tips.length % flagColors.length], yaw = rng() * TAU;
      const item = addProp(p.x, p.z, 0.6, yaw, [C.wood, C.wood, hex, C.red], () => tipUp(kit));
      const flag = newBone(), fish = newBone(), tail = newBone();
      pen.bone = flag; tipFlag(kit, hex);
      pen.bone = fish; troutBody(kit);
      pen.bone = tail; troutTail(kit);
      const tip: TipUp = { item, flag, fish, tail, fisher: f, standX: sx, standZ: sz, up: 0, vel: 0, raised: false };
      tips.push(tip);
      break;
    }
  }

  // Props. Each finds its own free place, so nothing blocks the lane or another prop.
  const fireAt = near((large ? 12 : 2.5) * flipX, large ? 18 * flipZ : -0.6, 0, 1);
  const flames: { bone: number; x: number; z: number; item: Item }[] = [];
  if (fireAt) {
    const item = addProp(fireAt.x, fireAt.z, 0.95, 0, [C.dark, C.dark, C.darkRed, C.orange, C.yellow], () => fireBarrel(kit));
    for (const [r, h, hex] of [[0.42, 1.3, C.flame], [0.24, 0.95, C.yellow]] as const) {
      const bone = newBone();
      pen.bone = bone;
      for (let i = 0; i < 3; i++) pen.at(0, 0, 0, (i * TAU) / 3, 0, 0, () => kit.glow.cyl(0, 0, r * 0.62, r * 0.55, h * (0.75 + i * 0.13), hex, 6, 0));
      flames.push({ bone, x: fireAt.x, z: fireAt.z, item });
    }
    for (let i = 0; i < 3; i++) {
      const bone = newBone();
      pen.bone = bone;
      kit.solid.cyl(0, 0, 0, 0.3, 0.18, i % 2 ? C.light : C.dark, 8, 0.3, true);
      puffs.push({ bone, item, x: fireAt.x, y: 2.8, z: fireAt.z, phase: i / 3, size: 0.7 });
    }
    for (let i = 0; i < 2; i++) {
      const p = near(fireAt.x, fireAt.z, 2.6, 0.6);
      if (p) addProp(p.x, p.z, 0.6, Math.atan2(fireAt.x - p.x, fireAt.z - p.z), [C.green, C.light], () => stool(kit, i ? C.blue : C.green));
    }
  }
  const sledSpots: [number, number][] = large ? [[-24, 17], [13, -17]] : [[8, -6]];
  sledSpots.forEach(([x, z], i) => {
    const p = near(x * flipX, z * flipZ, 0, 2);
    const [hex, accent] = i ? [C.lime, C.black] : [C.blue, C.orange];
    if (!p) return;
    const yaw = rng() * TAU;
    const item = addProp(p.x, p.z, 2, yaw, [hex, hex, accent, C.black, C.dark], () => parkedSled(kit, hex, accent));
    const own = { far: new Sink(pen), mesh: undefined as THREE.Mesh | undefined, sled: { x: p.x, z: p.z, yaw, hull: hex, accent, ready: () => item.gone <= 0, take() { smash(item.hits[0]); item.gone = Infinity; if (own.mesh) own.mesh.visible = false; } } };
    pen.at(p.x, 0, p.z, yaw, 0, 0, () => own.far.box(0, 0, 0, 1.5, 1.3, 5, hex));
    parked.push(own);
  });
  const bucketColors = [C.white, C.orange, C.azure, C.lime, C.red];
  fishers.forEach((f, i) => {
    const p = near(f.homeX, f.homeZ, 1.7, 0.5);
    const hex = bucketColors[i % bucketColors.length];
    if (p) addProp(p.x, p.z, 0.5, rng() * TAU, [hex, hex, C.white], () => bucket(kit, hex, i % 2 === 0));
    if (i % 2 === 1) {
      const q = near(f.homeX, f.homeZ, 2.2, 0.85), box = [C.red, C.blue, C.teal][i % 3];
      if (q) addProp(q.x, q.z, 0.85, f.homeYaw + jit(1), [box, box, C.white], () => cooler(kit, box));
    } else if (i > 0 || !large) {
      const q = near(f.homeX, f.homeZ, 2, 0.4);
      if (q) addProp(q.x, q.z, 0.4, rng() * TAU, [C.black, C.yellow], () => lantern(kit));
    }
  });
  const loose: [number, number, number, number[], () => void][] = [
    [6 * flipX, (large ? -11 : 6) * flipZ, 0.6, [C.red, C.orange, C.light], () => auger(kit)],
    ...(large ? [[17 * flipX, 14 * flipZ, 1.6, [C.brown, C.wood, C.olive, C.pink], () => fishRack(kit)] as [number, number, number, number[], () => void]] : []),
  ];
  for (const [x, z, r, colors, draw] of loose) {
    const p = near(x, z, 0, r);
    if (p) addProp(p.x, p.z, r, (p.z > 0 ? Math.PI : 0) + jit(0.6), colors, draw);
  }
  // Holes nobody is using, for the player, each with a stool and a lantern.
  for (const [x, z] of large ? [[-1.5, 11.5], [18, -7]] : [[-7.5, 6]]) {
    const p = near(x * flipX, z * flipZ, 0, 1.9);
    if (!p) continue;
    placeHole(p.x, p.z);
    const q = near(p.x, p.z, 2, 0.6);
    if (q) addProp(q.x, q.z, 0.6, Math.atan2(p.x - q.x, p.z - q.z), [C.red, C.light], () => stool(kit, C.red));
    const l = near(p.x, p.z, 1.6, 0.4);
    if (l) addProp(l.x, l.z, 0.4, rng() * TAU, [C.black, C.yellow], () => lantern(kit));
  }

  // Four players at most can have a line in the water at once.
  const casts: Cast[] = [];
  for (let i = 0; i < 4; i++) {
    const c: Cast = { game: null, dx: i & 1 ? 0.22 : -0.22, dz: i & 2 ? 0.22 : -0.22, hole: -1, phase: 0, clock: 0, kind: 0, size: 1, bobber: newBone(), fish: newBone(), tail: newBone(), boot: newBone(), gold: newBone() };
    pen.bone = c.bobber; kit.trim.cyl(0, -0.1, 0, 0.2, 0.16, C.white, 8); kit.trim.cyl(0, 0.06, 0, 0.2, 0.16, C.red, 8, 0.1); kit.trim.box(0, 0.2, 0, 0.05, 0.28, 0.05, C.red);
    pen.bone = c.fish; troutBody(kit);
    pen.bone = c.tail; troutTail(kit);
    pen.bone = c.boot;
    kit.solid.box(0, -0.9, 0, 0.52, 0.9, 0.56, C.brown, 0.07);
    kit.solid.box(0, -1.2, 0.2, 0.56, 0.44, 0.98, C.brown, 0.08);
    kit.trim.box(0, -1.26, 0.2, 0.6, 0.12, 1.02, C.black);
    for (const y of [-0.3, -0.52, -0.74]) kit.trim.box(0, y, 0.29, 0.34, 0.07, 0.05, C.tan);
    pen.bone = c.gold;
    kit.solid.box(0, -0.8, 0, 1.6, 0.8, 0.8, C.gold, 0.06);
    kit.trim.studs(0, 0, 0, 2, 1, C.gold);
    casts.push(c);
  }

  // The dog trots between clear spots around the fire. No collider: it always gets out of the way.
  let dog: Dog | null = null;
  const dogSpots: { x: number; z: number }[] = [];
  if (large && fireAt) {
    for (let i = 0; i < 6; i++) { const p = near(fireAt.x, fireAt.z, 2.6 + i * 0.9, 0.9); if (p) dogSpots.push(p); }
    const home = dogSpots[0];
    if (home) {
      const b: DogBones = { body: newBone(), head: newBone(), tail: newBone(), legs: [newBone(), newBone(), newBone(), newBone()] };
      dogParts(kit, [C.gold, C.dark, C.wood][Math.floor(rng() * 3)], b);
      dog = { b, x: home.x, z: home.z, yaw: 0, sit: 1, toX: home.x, toZ: home.z, clock: 4, pet: 0, hop: 0, stride: 0 };
    }
  }

  // ── meshes ──
  const skeleton = new RigidSkeleton(bones);
  const bonesOut = skeleton.boneMatrices as Float32Array;
  const texture = skeleton.boneTexture as THREE.DataTexture;
  const group = new THREE.Group();
  group.name = `ice-camp-${size}`;
  const plastic = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35, metalness: 0 });
  const lit = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35, metalness: 0, emissive: 0xffffff, emissiveIntensity: 0.2 });
  lit.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\n\ttotalEmissiveRadiance *= vColor;");
  };
  const lamp = new THREE.MeshBasicMaterial({ vertexColors: true, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false });
  const bounds = new THREE.Sphere(new THREE.Vector3(0, 4, 0), radius + 8);
  const box = new THREE.Box3(new THREE.Vector3(-radius, 0, -radius), new THREE.Vector3(radius, 14, radius));
  const rig = (sink: Sink, material: THREE.Material, name: string): THREE.SkinnedMesh => {
    const mesh = new THREE.SkinnedMesh(sink.geometry(true), material);
    mesh.name = name;
    mesh.bindMode = THREE.DetachedBindMode;
    mesh.bind(skeleton, new THREE.Matrix4());
    // Fixed bounds: three would otherwise skin every vertex on the CPU to find them.
    mesh.boundingSphere = bounds;
    mesh.boundingBox = box;
    mesh.raycast = () => {};
    group.add(mesh);
    return mesh;
  };
  const solid = rig(kit.solid, plastic, "solid");
  const trim = rig(kit.trim, plastic, "trim");
  const glow = rig(kit.glow, lit, "glow");
  const pool = rig(kit.pool, lamp, "pool");
  solid.castShadow = solid.receiveShadow = trim.receiveShadow = true;
  pool.renderOrder = 1;
  pool.visible = false;
  const far = new THREE.Mesh(kit.far.geometry(false), plastic);
  far.name = "far";
  far.visible = false;
  for (const p of parked) far.add(p.mesh = new THREE.Mesh(p.far.geometry(false), plastic));
  group.add(far);

  // ── animation scratch: nothing below allocates per frame ──
  const life = mulberry(seed * 104729 + 3);
  const e = new THREE.Euler(0, 0, 0, "YXZ");
  const mRoot = new THREE.Matrix4(), mTorso = new THREE.Matrix4(), mPart = new THREE.Matrix4(), mChild = new THREE.Matrix4();
  const hand = new THREE.Vector3(), tipEnd = new THREE.Vector3();
  const slim = new THREE.Vector3(FISHER, FISHER, 1);
  const want = new Float32Array(SLOTS);
  const lastX = new Float32Array(16).fill(NaN), lastZ = new Float32Array(16).fill(NaN), dirX = new Float32Array(16), dirZ = new Float32Array(16);
  let level: 0 | 1 | 2 = 0;
  // Split screen asks for a near and a far view in one frame, so the camp rests only if no view since the last update was close.
  let seen = true, asleep = false, glowing = false;
  let nextFlag = 4 + life() * 5;

  const local = (out: THREE.Matrix4, x: number, y: number, z: number, rx: number, ry: number, rz: number): THREE.Matrix4 => {
    e.set(rx, ry, rz);
    return out.makeRotationFromEuler(e).setPosition(x, y, z);
  };
  const scale = (m: THREE.Matrix4, s: number): THREE.Matrix4 => {
    const a = m.elements;
    for (let i = 0; i < 11; i++) a[i] *= s;
    return m;
  };
  const put = (bone: number, m: THREE.Matrix4): void => { m.toArray(bonesOut, bone * 16); };
  const hide = (bone: number): void => { bonesOut.fill(0, bone * 16, bone * 16 + 16); };
  const putItem = (item: Item): void => {
    if (item.gone > 0) hide(item.bone);
    else put(item.bone, scale(local(mPart, item.x, 0, item.z, 0, item.yaw, 0), popOut(item.size)));
  };
  /** Trout hanging from its mouth. wriggle 0..1. */
  const putTrout = (body: number, tail: number, x: number, y: number, z: number, yaw: number, s: number, wriggle: number, t: number): void => {
    const w = Math.sin(t * 19) * wriggle;
    local(mPart, x, y, z, -Math.PI / 2 + Math.sin(t * 7) * 0.1 * wriggle, yaw + Math.PI / 2, w * 0.28);
    scale(mPart, s);
    put(body, mPart);
    put(tail, mChild.copy(mPart).multiply(local(mTorso, 0, 0, TAIL_Z, 0, -Math.sin(t * 19 - 0.9) * 0.75 * wriggle, 0)));
  };
  /** Thin thread between two points: a sheared unit post. */
  const putLine = (bone: number, ax: number, ay: number, az: number, bx: number, by: number, bz: number): void => {
    mPart.set(1, bx - ax, 0, ax, 0, by - ay, 0, ay, 0, bz - az, 1, az, 0, 0, 0, 1);
    put(bone, mPart);
  };

  // ── fishers ──
  const enter = (f: Fisher, state: number): void => { f.state = state; f.clock = 0; };
  const dropCatch = (f: Fisher): void => {
    if (f.tip) f.tip.raised = false;
    f.tip = null;
  };
  const walk = (f: Fisher, x: number, z: number, dt: number): boolean => {
    const dx = x - f.x, dz = z - f.z, d = dist(dx, dz), step = 2.3 * dt;
    if (d <= step) { f.x = x; f.z = z; return true; }
    f.x += (dx / d) * step;
    f.z += (dz / d) * step;
    f.yaw += turn(f.yaw, Math.atan2(dx, dz)) * Math.min(1, dt * 9);
    return false;
  };
  /** Jump to the free spot furthest from the sled's path (or from the sled, when its heading is unknown). False when boxed in. */
  const leap = (f: Fisher, sled: Mover, hx: number, hz: number): boolean => {
    const known = hx !== 0 || hz !== 0;
    let best = 0;
    for (let i = 0; i < 16; i++) for (let d = 2.6; d < 4.3; d += 0.8) {
      const a = (i * TAU) / 16, x = f.x + Math.sin(a) * d, z = f.z + Math.cos(a) * d;
      const rx = x - sled.x, rz = z - sled.z;
      const clear = (known ? Math.abs(rx * hz - rz * hx) : dist(rx, rz)) - d * 0.3;
      if (clear <= best || !free(x, z, 0.95, f.collider)) continue;
      best = clear; f.leapToX = x; f.leapToZ = z;
    }
    if (best === 0) return false;
    f.leapFromX = f.x; f.leapFromZ = f.z;
    dropCatch(f);
    enter(f, LEAP);
    return true;
  };

  const liveFisher = (f: Fisher, t: number, dt: number, sleds: Mover[]): void => {
    const { b, item, pose } = f;
    f.clock += dt;
    if (item.gone > 0) {
      f.x = f.homeX; f.z = f.homeZ; f.yaw = f.homeYaw; f.hop = f.roll = f.wave = f.cheer = 0;
      if (f.state !== FISH) { dropCatch(f); enter(f, FISH); }
      if (!asleep) { hide(b.torso); hide(b.head); hide(b.thighR); hide(b.thighL); hide(b.shinR); hide(b.shinL); hide(b.armR); hide(b.armL); hide(b.rod); hide(b.line); }
      return;
    }

    // Look at the sleds first.
    let fast = -1, fastD = 1e9, slow = -1, slowD = 1e9;
    for (let i = 0; i < sleds.length; i++) {
      const s = sleds[i], d = dist(s.x - f.x, s.z - f.z);
      if (Math.abs(s.speed) > FAST) { if (d < fastD) { fastD = d; fast = i; } }
      else if (d < slowD) { slowD = d; slow = i; }
    }
    let alarm = 0;
    if (fast >= 0 && f.state !== LEAP) {
      const s = sleds[fast], rx = f.x - s.x, rz = f.z - s.z, k = Math.min(fast, 15);
      const ahead = rx * dirX[k] + rz * dirZ[k], side = rx * dirZ[k] - rz * dirX[k];
      const known = dirX[k] !== 0 || dirZ[k] !== 0;
      if (fastD < 4 || (known && ahead > 0 && ahead < Math.max(6, Math.abs(s.speed) * 0.65) && Math.abs(side) < 2.7)) {
        leap(f, s, dirX[k], dirZ[k]);
        alarm = 1;
      } else if (fastD < 13) alarm = 1;
    }
    const watch = fast >= 0 && fastD < 24 ? fast : slow >= 0 && slowD < 13 ? slow : -1;
    if (slow >= 0 && slowD < 13 && f.state === FISH && fastD > 24) {
      if (f.wave <= 0 && f.bored <= 0) { f.wave = 3; f.bored = 9; }
    }
    if (slowD > 16) f.bored = 0;
    f.wave = Math.max(0, f.wave - dt);
    f.bored = Math.max(0, f.bored - dt);
    f.cheer = Math.max(0, f.cheer - dt);

    // Move through the catch, or out of the way.
    let faceYaw = f.homeYaw, walking = false, turnRate = 5;
    f.hop = 0; f.roll = 0;
    const tip = f.tip;
    if (f.state === GO && tip) {
      walking = !walk(f, tip.standX, tip.standZ, dt);
      if (!walking) enter(f, PULL);
      faceYaw = f.yaw;
    } else if ((f.state === PULL || f.state === SHOW || f.state === DROP) && tip) {
      faceYaw = Math.atan2(tip.item.x - f.x, tip.item.z - f.z);
      if (f.state === SHOW) { // Turn to the camp to show it off.
        faceYaw = laneHalf > 0 ? (f.z > 0 ? Math.PI : 0) : Math.atan2(-f.x, -f.z);
        f.hop = Math.abs(Math.sin(f.clock * 7)) * 0.22 * (f.clock < 1.4 ? 1 : 0);
      }
      if (f.state === PULL && f.clock > 2.4) enter(f, SHOW);
      else if (f.state === SHOW && f.clock > 4.2) enter(f, DROP);
      else if (f.state === DROP && f.clock > 0.9) { dropCatch(f); enter(f, BACK); }
    } else if (f.state === LEAP) {
      const k = Math.min(1, f.clock / 0.55);
      f.x = f.leapFromX + (f.leapToX - f.leapFromX) * k;
      f.z = f.leapFromZ + (f.leapToZ - f.leapFromZ) * k;
      f.hop = Math.sin(k * Math.PI) * 1.5;
      const sx = f.leapToX - f.leapFromX, sz = f.leapToZ - f.leapFromZ;
      f.roll = -Math.sin(k * Math.PI) * 0.6 * Math.sign(sx * Math.cos(f.yaw) - sz * Math.sin(f.yaw));
      if (k >= 1) enter(f, CLEAR);
    } else if (f.state === CLEAR) {
      if (fast >= 0 && fastD < 18) f.clock = 0;
      if (f.clock > 1.4) enter(f, BACK);
    } else if (f.state === BACK) {
      walking = !walk(f, f.homeX, f.homeZ, dt);
      if (!walking) enter(f, FISH);
      faceYaw = f.yaw;
    } else if (f.state !== FISH) enter(f, BACK);

    const c = colliders[f.collider];
    c.x = f.x; c.z = f.z;
    if (asleep) return;

    const sitting = f.seated && f.state === FISH && !alarm;
    // Someone who jumps up from a stool steps clear of it.
    const step = f.seated && f.state === FISH ? (pose[HIP] - HIP_SIT) / (HIP_STAND - HIP_SIT) * 0.75 * FISHER : 0;

    // Body and head follow what is going on.
    let look = 0;
    if (watch >= 0 && !walking) {
      const s = sleds[watch], to = Math.atan2(s.x - f.x, s.z - f.z);
      if (f.state === CLEAR || (alarm && !f.seated && f.state === FISH)) { faceYaw = to; turnRate = 9; }
      if (f.state !== SHOW && f.state !== PULL) look = clamp(turn(f.yaw, to), -1.9, 1.9);
    } else if (f.state === FISH) look = Math.sin(t * 0.41 + f.phase) * Math.sin(t * 0.23 + f.phase * 2) * 0.9;
    if (f.state !== LEAP) f.yaw += turn(f.yaw, faceYaw) * Math.min(1, dt * turnRate);

    // Target pose.
    want.fill(0);
    want[HIP] = sitting ? HIP_SIT : HIP_STAND;
    want[TWIST] = look * 0.35;
    want[HYAW] = look * 0.6;
    want[HPIT] = f.state === FISH && watch < 0 ? 0.16 : 0;
    want[ARX] = -1.05; want[ARZ] = -0.06; want[RODP] = 0.12;
    want[ALX] = f.mug ? -1.25 : -0.75; want[ALZ] = f.mug ? 0 : -0.25;
    if (sitting) { want[TR] = want[TL] = -1.45; want[SR] = want[SL] = 1.42; want[LEAN] = 0.12; }
    let rate = 9;
    const jig = Math.max(0, Math.sin(t * 0.7 + f.phase)) * Math.sin(t * 6.5 + f.phase);
    if (f.state === FISH) { want[ARX] += jig * 0.13; want[RODP] += jig * 0.16; }

    if (walking) {
      const swing = Math.sin(t * 9 + f.phase) * 0.62;
      want[TR] = swing; want[TL] = -swing;
      want[SR] = Math.max(0, -swing) * 0.9 + 0.1; want[SL] = Math.max(0, swing) * 0.9 + 0.1;
      want[ALX] = swing * 0.8; want[ALZ] = 0.1; want[ARX] = -0.7;
      rate = 20;
    } else if (f.state === FISH && !sitting && !alarm && f.wave <= 0 && (t + f.phase) % 10 < 2) {
      // Stamp the cold out of the boots.
      const k = Math.sin(t * 11);
      want[TR] = Math.min(0, k) * 0.8; want[SR] = -want[TR] * 1.6;
      want[TL] = -Math.max(0, k) * 0.8; want[SL] = -want[TL] * 1.6;
      rate = 22;
    }
    if (f.state === PULL) {
      const k = Math.sin(t * 10);
      want[LEAN] = 0.42 - 0.12 * k; want[HPIT] = 0.25;
      want[ARX] = -1.2 - 0.55 * k; want[ALX] = -1.2 + 0.55 * k; want[ARZ] = 0.2; want[ALZ] = -0.2;
      rate = 24;
    } else if (f.state === SHOW) {
      want[ARX] = -2.55; want[ARZ] = -0.55; want[ALX] = -2.7 + Math.sin(t * 9) * 0.25; want[ALZ] = 0.35; want[LEAN] = -0.08; want[HYAW] = -0.2;
    } else if (f.state === DROP) {
      want[ARX] = -1.1; want[LEAN] = 0.3;
    }
    if (f.state === LEAP) {
      want[ARX] = -2.7; want[ARZ] = -0.7; want[ALX] = -2.7; want[ALZ] = 0.7; want[LEAN] = 0.1;
      want[TR] = -0.7; want[TL] = 0.35; want[SR] = 1; want[SL] = 0.8;
      rate = 20;
    } else if (alarm || f.cheer > 0) {
      const k = Math.sin(t * 17 + f.phase) * 0.22;
      want[ARX] = -2.75 + k; want[ALX] = -2.75 - k; want[ARZ] = -0.45; want[ALZ] = 0.45; want[LEAN] = -0.1; want[RODP] = 0.9;
      rate = 16;
    } else if (f.wave > 0 && f.state === FISH) {
      want[ALX] = -2.75; want[ALZ] = 0.35 + Math.sin(t * 11) * 0.4;
      rate = 14;
    }
    const mix = 1 - Math.exp(-rate * dt);
    for (let i = 0; i < SLOTS; i++) pose[i] += (want[i] - pose[i]) * mix;

    // Write the bones.
    const grow = popOut(item.size), sin = Math.sin(f.yaw), cos = Math.cos(f.yaw);
    scale(local(mRoot, f.x + sin * step, f.hop * FISHER, f.z + cos * step, 0, f.yaw, f.roll), grow * FISHER);
    for (let s = -1; s <= 1; s += 2) {
      const thigh = s < 0 ? pose[TR] : pose[TL], shin = s < 0 ? pose[SR] : pose[SL];
      mPart.copy(mRoot).multiply(local(mChild, s * 0.32, pose[HIP], 0, thigh, 0, 0));
      put(s < 0 ? b.thighR : b.thighL, mPart);
      put(s < 0 ? b.shinR : b.shinL, mPart.multiply(local(mChild, 0, -THIGH, 0, shin, 0, 0)));
    }
    mTorso.copy(mRoot).multiply(local(mChild, 0, pose[HIP] - 0.02, 0, pose[LEAN], pose[TWIST], 0));
    put(b.torso, mTorso);
    put(b.head, mPart.copy(mTorso).multiply(local(mChild, 0, HEAD_Y, 0, pose[HPIT], pose[HYAW], 0)));
    put(b.armL, mPart.copy(mTorso).multiply(local(mChild, SHOULDER_X, SHOULDER_Y, 0, pose[ALX], 0, pose[ALZ] + 0.08)));
    put(b.armR, mPart.copy(mTorso).multiply(local(mChild, -SHOULDER_X, SHOULDER_Y, 0, pose[ARX], 0, pose[ARZ] - 0.08)));
    hand.set(0, -HAND, 0.16).applyMatrix4(mPart);

    // Rod in the right hand, unless that hand has a fish to pull.
    const busy = f.state === PULL || f.state === SHOW || f.state === DROP;
    if (busy) { hide(b.rod); }
    else {
      local(mPart, hand.x, hand.y, hand.z, -pose[RODP], f.yaw + pose[TWIST] * 0.5 + (f.state === FISH ? 0.36 : 0), 0);
      put(b.rod, scale(mPart.scale(slim), grow));
      tipEnd.set(0, 0, ROD).applyMatrix4(mPart);
    }
    if (busy && tip) {
      const s = f.catchSize * FISHER;
      const up = f.state === PULL ? smooth((f.clock - 0.9) / 1.4) : f.state === SHOW ? 1 : 1 - smooth(f.clock / 0.8);
      const fx = tip.item.x + (hand.x - tip.item.x) * up, fz = tip.item.z + (hand.z - tip.item.z) * up, fy = -0.1 + (hand.y + 0.1) * up;
      if (up > 0) putTrout(tip.fish, tip.tail, fx, fy, fz, f.yaw, s * smooth(up * 4), 1, t);
      if (f.state === PULL) putLine(b.line, hand.x, hand.y, hand.z, fx, Math.max(0.06, fy), fz); else hide(b.line);
    } else if (f.state === FISH && !alarm && f.cheer <= 0) putLine(b.line, tipEnd.x, tipEnd.y, tipEnd.z, f.holeX, 0.06, f.holeZ);
    else hide(b.line);
  };

  const liveTip = (tip: TipUp, dt: number): void => {
    const { item } = tip;
    if (item.gone > 0) {
      if (tip.fisher.tip === tip) { dropCatch(tip.fisher); enter(tip.fisher, BACK); }
      tip.up = tip.vel = 0;
      if (!asleep) { hide(tip.flag); hide(tip.fish); hide(tip.tail); }
      return;
    }
    // The flag is a bent spring: it overshoots and shivers when it lets go.
    tip.vel += ((tip.raised ? 1 : 0) - tip.up) * 220 * dt;
    tip.vel *= Math.exp(-7 * dt);
    tip.up += tip.vel * dt;
    if (asleep) return;
    mPart.copy(local(mRoot, item.x, 0, item.z, 0, item.yaw, 0)).multiply(local(mChild, 0.62, 0.36, 0, 0, 0, 1.42 * (1 - tip.up)));
    mPart.multiply(local(mChild, 0, 0, 0, 0, (Math.PI / 2) * (1 - tip.up), 0)); // Lies flat until it springs.
    put(tip.flag, scale(mPart, popOut(item.size)));
    const st = tip.fisher.state;
    if (tip.fisher.tip !== tip || st === GO || (st === PULL && tip.fisher.clock <= 0.9)) { hide(tip.fish); hide(tip.tail); }
  };

  // ── player's line ──
  const lift = (k: number): number => popOut(k / 0.45) * (1 - smooth((k - 2.5) / 0.5));
  const liveCast = (c: Cast, t: number, dt: number): void => {
    if (c.phase !== 0) {
      c.clock += dt;
      if (c.phase === 3 && c.clock > 3) c.phase = 0;
    }
    if (asleep) return;
    hide(c.bobber); hide(c.fish); hide(c.tail); hide(c.boot); hide(c.gold);
    if (c.phase === 0) return;
    let spread = 1;
    if (c.phase === 3) for (let i = 0; i < casts.length; i++) {
      const o = casts[i];
      if (o !== c && o.phase === 3 && o.hole === c.hole) spread = Math.max(spread, 1 + APART * lift(c.clock) * lift(o.clock));
    }
    const x = holes[c.hole].x + c.dx * spread, z = holes[c.hole].z + c.dz * spread;
    if (c.phase < 3) {
      const dip = c.phase === 2 ? -0.16 + Math.sin(t * 24) * 0.2 : Math.sin(t * 2.4) * 0.03;
      put(c.bobber, local(mPart, x, 0.12 + dip, z, Math.sin(t * 2) * 0.12, 0, c.phase === 2 ? Math.sin(t * 19) * 0.5 : 0));
      return;
    }
    const k = c.clock, y = 2.9 * lift(k), s = c.size * Math.min(1, k * 5) * (k > 2.9 ? 0 : 1);
    if (c.kind === 0) putTrout(c.fish, c.tail, x, y + 0.3, z, k * 2.4, s, 1, t);
    else put(c.kind === 1 ? c.boot : c.gold, scale(local(mPart, x, y, z, 0.25, k * 3, 0), s));
  };

  // ── dog ──
  const liveDog = (d: Dog, t: number, dt: number, sleds: Mover[]): void => {
    d.clock -= dt;
    d.pet = Math.max(0, d.pet - dt);
    let threat = -1, td = 9;
    for (let i = 0; i < sleds.length; i++) {
      const s = sleds[i], r = dist(s.x - d.x, s.z - d.z);
      if (Math.abs(s.speed) > 2 && r < td) { td = r; threat = i; }
    }
    if (threat >= 0 && td < 7) {
      // Run to the spot furthest from the sled.
      const s = sleds[threat];
      let best = -1;
      for (let i = 0; i < dogSpots.length; i++) {
        const p = dogSpots[i], r = dist(p.x - s.x, p.z - s.z);
        if (r > best) { best = r; d.toX = p.x; d.toZ = p.z; }
      }
    } else if (d.clock <= 0 && d.pet <= 0) {
      const p = dogSpots[Math.floor(life() * dogSpots.length)];
      d.toX = p.x; d.toZ = p.z; d.clock = 5 + life() * 8;
    }
    const dx = d.toX - d.x, dz = d.toZ - d.z, far2 = dist(dx, dz), run = threat >= 0 ? 8 : 2.6;
    const moving = far2 > 0.05 && d.pet <= 0;
    if (moving) {
      const step = Math.min(far2, run * dt);
      d.x += (dx / far2) * step; d.z += (dz / far2) * step;
      d.stride += step * 4.2;
      d.yaw += turn(d.yaw, Math.atan2(dx, dz)) * Math.min(1, dt * 10);
    }
    d.sit += ((moving || d.pet > 0 ? 0 : 1) - d.sit) * Math.min(1, dt * 6);
    if (asleep) return;
    const hop = d.pet > 0 ? Math.abs(Math.sin(t * 9)) * 0.35 : moving ? Math.abs(Math.sin(d.stride)) * 0.1 : 0;
    const pitch = -0.55 * d.sit;
    mTorso.copy(local(mRoot, d.x, hop, d.z, 0, d.yaw, 0)).multiply(local(mChild, 0, 0.92 - 0.16 * d.sit, 0, pitch, 0, 0));
    put(d.b.body, mTorso);
    const look = threat >= 0 ? clamp(turn(d.yaw, Math.atan2(sleds[threat].x - d.x, sleds[threat].z - d.z)), -1.2, 1.2) : Math.sin(t * 0.6) * 0.5;
    put(d.b.head, mPart.copy(mTorso).multiply(local(mChild, 0, 0.22, 0.78, -pitch, look * (1 - 0.6 * (moving ? 1 : 0)), d.pet > 0 ? Math.sin(t * 5) * 0.25 : 0)));
    put(d.b.tail, mPart.copy(mTorso).multiply(local(mChild, 0, 0.16, -0.72, 0, 0, Math.sin(t * (d.pet > 0 ? 22 : 8)) * 0.6)));
    for (let i = 0; i < 4; i++) {
      const front = i < 2, s = i % 2 ? 1 : -1, swing = moving ? Math.sin(d.stride + (front === s > 0 ? 0 : Math.PI)) * 0.7 : 0;
      const sit = front ? -pitch : -pitch - 1.35 * d.sit;
      put(d.b.legs[i], mPart.copy(mTorso).multiply(local(mChild, s * 0.24, -0.22, front ? 0.52 : -0.54, swing + sit, 0, 0)));
    }
  };

  const springFlag = (): boolean => {
    const start = Math.floor(life() * tips.length);
    for (let i = 0; i < tips.length; i++) {
      const tip = tips[(start + i) % tips.length], f = tip.fisher;
      if (tip.item.gone > 0 || f.item.gone > 0 || f.state !== FISH || f.wave > 0) continue;
      tip.raised = true;
      f.tip = tip;
      f.catchSize = 0.9 + life() * 0.55;
      enter(f, GO);
      return true;
    }
    return false;
  };

  const update = (t: number, frame: number, sleds: Mover[], night: number): void => {
    const dt = clamp(frame, 0, 0.1);
    asleep = !seen;
    seen = level < 2;
    for (let i = 0; i < sleds.length && i < 16; i++) {
      const s = sleds[i], dx = s.x - lastX[i], dz = s.z - lastZ[i], d = dist(dx, dz);
      if (d > 0.01 && d < 12) { dirX[i] = dx / d; dirZ[i] = dz / d; }
      else if (!(d <= 0.01)) dirX[i] = dirZ[i] = 0; // First sight of this sled, or it was moved by a reset.
      lastX[i] = s.x; lastZ[i] = s.z;
    }

    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      if (item.gone > 0) {
        item.gone -= frame;
        if (item.gone <= 0) {
          // Never rebuild on top of somebody.
          for (let h = 0; h < item.hits.length && item.gone <= 0; h++) {
            const c = colliders[item.hits[h]], r = reach[item.hits[h]] + 3;
            for (let k = 0; k < sleds.length; k++) if (dist(sleds[k].x - c.x, sleds[k].z - c.z) < r) { item.gone = 0.5; break; }
          }
          if (item.gone <= 0) {
            item.gone = 0; item.size = 0;
            for (let h = 0; h < item.hits.length; h++) colliders[item.hits[h]].r = reach[item.hits[h]];
          }
        }
        if (!asleep) putItem(item);
      } else if (item.size < 1) {
        item.size = Math.min(1, item.size + dt / 0.6);
        if (!asleep) putItem(item);
      }
    }

    nextFlag -= dt;
    if (nextFlag <= 0) nextFlag = tips.length > 0 && springFlag() ? (large ? 6 : 11) + life() * 8 : 1;
    for (let i = 0; i < fishers.length; i++) liveFisher(fishers[i], t, dt, sleds);
    for (let i = 0; i < tips.length; i++) liveTip(tips[i], dt);
    for (let i = 0; i < casts.length; i++) liveCast(casts[i], t, dt);
    if (dog) liveDog(dog, t, dt, sleds);

    const dark = clamp(night, 0, 1);
    lit.emissiveIntensity = 0.25 + dark * 1.5;
    lamp.color.setScalar(dark * (0.94 + Math.sin(t * 11) * Math.sin(t * 7.3) * 0.06));
    glowing = dark > 0.02;
    pool.visible = level < 2 && glowing;
    if (asleep) return;

    for (let i = 0; i < puffs.length; i++) {
      const p = puffs[i];
      if (p.item.gone > 0) { hide(p.bone); continue; }
      const k = (t * 0.17 + p.phase) % 1;
      const s = p.size * (0.45 + k * 1.1) * Math.min(1, k * 8) * smooth((1 - k) * 4);
      put(p.bone, scale(local(mPart, p.x + k * k * 2.2, p.y + k * 4.6, p.z + Math.sin(k * 6 + p.phase * 9) * 0.3, 0, k * 3, 0), s));
    }
    for (let i = 0; i < flames.length; i++) {
      const f = flames[i];
      if (f.item.gone > 0) { hide(f.bone); continue; }
      const m = scale(local(mPart, f.x, 1.6, f.z, 0, t * (i ? -2.1 : 1.3), 0), f.item.size);
      const a = m.elements, h = 1 + Math.sin(t * 13 + i * 2) * 0.18 + Math.sin(t * 21 + i) * 0.12;
      a[5] *= h;
      put(f.bone, m);
    }
    texture.needsUpdate = true;
  };

  const smash = (i: number): number[] => {
    const item = owner[i];
    if (!item || item.gone > 0) return [];
    item.gone = REBUILD_SECONDS;
    for (const h of item.hits) colliders[h].r = 0;
    putItem(item);
    return item.colors.slice();
  };

  const reset = (): void => {
    for (const item of items) { item.gone = 0; item.size = 1; for (const h of item.hits) colliders[h].r = reach[h]; putItem(item); }
    for (const f of fishers) {
      dropCatch(f); enter(f, FISH);
      f.x = f.homeX; f.z = f.homeZ; f.yaw = f.homeYaw; f.hop = f.roll = f.wave = f.cheer = 0;
      colliders[f.collider].x = f.x; colliders[f.collider].z = f.z;
    }
    for (const c of casts) c.phase = 0;
    for (const p of parked) if (p.mesh) p.mesh.visible = true;
    seen = true;
  };

  const land = (c: Cast, game: Fishing): string => {
    c.phase = 3; c.clock = 0;
    camp.onSound?.("reel");
    const roll = life();
    // The nearest fisher is happy for you.
    let best: Fisher | null = null, bd = 12;
    for (const f of fishers) { const d = Math.hypot(f.x - holes[c.hole].x, f.z - holes[c.hole].z); if (d < bd) { bd = d; best = f; } }
    if (best) best.cheer = 2.2;
    if (roll < 0.06) { c.kind = 2; c.size = 1; camp.onSound?.("gold"); return "A golden brick! Straight from the bottom of the lake."; }
    if (roll < 0.22) { c.kind = 1; c.size = 1; camp.onSound?.("boot"); return "An old boot. Size 11, one careful owner."; }
    c.kind = 0; camp.onSound?.("fish");
    const inches = game.inches;
    c.size = 0.65 + inches * 0.045;
    const breed = species[game.species].toLowerCase();
    if (inches < 11) return `A little ${breed}, ${inches} inches. Back you go.`;
    if (inches < 18) return `A ${breed}, ${inches} inches. Nice one!`;
    return `A monster ${breed}, ${inches} inches!`;
  };

  const activity = (x: number, z: number) => {
    let hit = -1, hd = REACH;
    for (let i = 0; i < holes.length; i++) {
      const d = Math.hypot(holes[i].x - x, holes[i].z - z);
      if (d < hd) { hd = d; hit = i; }
    }
    if (dog && Math.hypot(dog.x - x, dog.z - z) < Math.min(3, hd)) return "dog";
    return hit < 0 ? null : hit;
  };

  const cast = (hole: number, rod: number): Line | null => {
    if (!holes[hole]) return null;
    const c = casts.find(k => k.phase === 0);
    if (!c) return null;
    const game = new Fishing(rod, life);
    let caught = false;
    c.game = game; c.phase = 1; c.clock = 0; c.hole = hole;
    camp.onSound?.("cast");
    return {
      game,
      cancel() { if (c.game === game) c.phase = 0; },
      reel(dt, hook, hold) {
        if (c.game !== game || c.phase === 0 || c.phase === 3) return null;
        const before = game.phase;
        game.step(dt, hook, hold);
        if (before === "wait" && game.phase === "bite") { c.phase = 2; camp.onSound?.("bite"); }
        if (game.phase === "lost") { c.phase = 0; return "It got away!"; }
        if (game.phase !== "landed") return null;
        const told = land(c, game);
        caught = c.kind === 0;
        return told;
      },
      get caught() { return caught; },
    };
  };

  const pet = (x: number, z: number) => {
    if (!dog || activity(x, z) !== "dog") return;
    dog.pet = 2.5; camp.onSound?.("pet");
    dog.yaw = Math.atan2(x - dog.x, z - dog.z);
  };

  const detail = (distance: number): void => {
    // A little slack both ways so a camera on the edge does not flicker.
    const next = distance > (level === 2 ? 240 : 255) ? 2 : distance > (level === 0 ? 125 : 115) ? 1 : 0;
    if (next < 2) seen = true;
    if (next === level) return;
    const wasFar = level === 2;
    level = next;
    solid.visible = glow.visible = level < 2;
    trim.visible = level === 0;
    far.visible = level === 2;
    pool.visible = level < 2 && glowing;
    if (wasFar && asleep) for (const item of items) putItem(item);
  };

  local(mPart, 0, 0, 0, 0, 0, 0);
  put(ground, mPart);
  for (const item of items) putItem(item);
  const camp: IceCamp = { group, colliders, update, smash, near: activity, cast, pet, holes, detail, sleds: parked.map(p => p.sled), reset };
  update(0, 0, [], 0);
  return camp;
}
