import { BLOCK, Build } from "./build";
import type { PrizeSled } from "./rider";

type P3 = [number, number, number];
export type Fit = { seat: number; lift: number; lamp: P3; tail: number; wing: { y: number; z: number; span: number } };
export const PRIZE_FIT: Record<PrizeSled, Fit> = {
  Badger: { seat: 0.35, lift: 0, lamp: [1.2, 1.17, -1.98], tail: 2.3, wing: { y: 0.66, z: 0.65, span: 1.5 } },
  Otter: { seat: 0.75, lift: -0.1, lamp: [0.56, 0.74, -2.88], tail: 2.95, wing: { y: 0.58, z: 1.05, span: 1.55 } },
  Kestrel: { seat: 0.3, lift: 0.15, lamp: [0.94, 1, -2], tail: 3, wing: { y: 0.74, z: 0.6, span: 1.8 } },
};
const BLACK = 0x15181d, TREAD = 0x3a4048, SEAT = 0x23262c, STEEL = 0x8b929b, GLASS = 0x3c5a72;

interface Edge { y: number; front: number; rear: number }
const fin = (b: Build, x: number, w: number, low: Edge, high: Edge, color: number) => {
  const l = x - w / 2, r = x + w / 2; return b.put([[l, low.y, low.front], [r, low.y, low.front], [r, low.y, low.rear], [l, low.y, low.rear], [l, high.y, high.front], [r, high.y, high.front], [r, high.y, high.rear], [l, high.y, high.rear]], BLOCK, color);
};
/** A rounded shell along z. Each ring is z, half width and half height. */
function shell(b: Build, x: number, y: number, rings: P3[], n: number, color: number) {
  const pts: P3[] = [], faces: number[][] = [], front: number[] = [], back: number[] = [], last = (rings.length - 1) * n;
  for (const [z, w, h] of rings) for (let i = 0; i < n; i++) { const a = ((i + 0.5) / n) * Math.PI * 2; pts.push([x + Math.cos(a) * w, y + Math.sin(a) * h, z]); }
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; front.unshift(i); back.push(last + i); for (let k = 0; k < last; k += n) faces.push([k + i, k + j, k + n + j, k + n + i]); }
  return b.put(pts, [...faces, front, back], color);
}
/** A plate bent along a path of height, z and half width. */
function ribbon(b: Build, path: P3[], thick: number, color: number, tip: number) {
  const edge = path.map(([y, z, w], i) => { const p = path[Math.max(0, i - 1)], q = path[Math.min(path.length - 1, i + 1)], l = Math.hypot(q[0] - p[0], q[1] - p[1]), u = ((q[1] - p[1]) / l) * thick / 2, v = ((p[0] - q[0]) / l) * thick / 2; return { w, low: [y - u, z - v], high: [y + u, z + v] }; });
  edge.slice(1).forEach((q, i) => { const p = edge[i], at = (w: number, [y, z]: number[]): P3 => [w, y, z]; b.put([at(-p.w, p.low), at(p.w, p.low), at(q.w, q.low), at(-q.w, q.low), at(-p.w, p.high), at(p.w, p.high), at(q.w, q.high), at(-q.w, q.high)], BLOCK, i === edge.length - 2 ? tip : color); });
}
function track(b: Build, w: number, from: number, to: number) {
  b.box(0, 0.02, (from + to) / 2, w, 0.6, to - from, BLACK); for (let z = from + 0.2; z < to; z += 0.42) b.box(0, 0, z, w + 0.08, 0.06, 0.16, TREAD);
}

function badger(b: Build, hull: number, trim: number, [x, y, z]: P3) {
  track(b, 1.25, 0.25, 2.3);
  for (const s of [-1, 1]) {
    b.box(s * 1.02, 0, -1.3, 0.5, 0.12, 1.6, trim).bar([s * 1.02, 0.06, -2.06], [s * 1.02, 0.24, -2.24], 0.5, 0.12, trim).bar([s * 1.02, 0.1, -1.2], [s * 0.7, 0.6, -1.1], 0.2, 0.2, STEEL).bar([s * 1.02, 0.1, -1.75], [s * 0.7, 0.6, -1.65], 0.2, 0.2, STEEL);
    [[0.27, 0, STEEL], [0.52, 0.1, trim], [0.77, 0.12, trim], [1.02, 0.02, trim]].forEach(([h, back, color]) => b.bar([0, h, back - 3], [s * 1.35, h, back - 2.2], 0.16, 0.26, color));
    for (const t of [0.3, 0.6, 0.9]) b.stud(s * 1.35 * t, 1.14, 0.8 * t - 2.98, trim); b.bar([s * 0.6, 0.62, -2.46], [s * 0.5, 0.72, -1.95], 0.2, 0.24, STEEL);
    b.box(s * 0.72, 1.06, -2, 0.16, 0.36, 0.48, hull).box(s * 0.8, 0.12, -0.3, 0.5, 0.1, 1.6, BLACK).bar([s * 1.12, 0.22, -1.1], [s * 1.12, 0.22, 0.95], 0.12, 0.18, STEEL).bar([s * 1.12, 0.22, 0.9], [s * 0.6, 0.22, 0.9], 0.12, 0.14, STEEL);
    b.bar([s * 0.6, 0.72, 1.55], [s * 1.02, 1.12, 1.55], 0.18, 0.18, BLACK).bar([s * 1.02, 1.04, 1.55], [s * 1.02, 3.2, 1.4], 0.17, 0.17, BLACK).bar([s * 1.02, 3.14, 1.42], [s * 0.78, 4, 0.5], 0.17, 0.17, BLACK).bar([s * 1.02, 2.5, 1.46], [s * 0.56, 1, 2.16], 0.13, 0.13, BLACK);
    b.box(s * 0.54, 1.42, 2.13, 0.1, 0.2, 0.32, trim).bar([s * 0.55, 0.72, 1.9], [s * 0.55, 0.72, 2.34], 0.2, 0.2, STEEL).bar([s * (x - 0.14), y, z], [s * (x + 0.16), y, z], 0.17, 0.17, BLACK);
  }
  b.bar([0, 0.14, -3.05], [0, 1.18, -2.98], 0.22, 0.2, STEEL); b.wedge(-2.1, -0.95, 0.78, 0.92, 0.42, 1.1, 1.4, hull); b.wedge(-0.95, 0.3, 0.4, 0.32, 0.3, 0.94, 0.82, hull); b.wedge(-1.4, -1.14, 0.44, 0.48, 1.25, 1.3, 2, GLASS);
  b.box(0, 1.08, -1.8, 1.36, 0.34, 0.14, BLACK).box(0, 1.1, -2.02, 0.26, 0.32, 0.4, BLACK).box(0, 1.4, -2, 1.6, 0.1, 0.56, hull, true);
  b.box(0, 0.6, 1.18, 1.3, 0.2, 2.2, hull).box(0, 0.8, 0.68, 0.9, 0.12, 1.3, SEAT).box(0, 0.8, 1.53, 1.2, 0.04, 0.38, trim, true).box(0, 0.8, 2.14, 1.18, 0.62, 0.3, trim).box(0, 1.6, 2.13, 1.18, 0.08, 0.34, hull, true).bar([-0.7, 0.45, 2.38], [0.7, 0.45, 2.38], 0.14, 0.2, STEEL);
  b.bar([-0.8, 4, 0.5], [0.8, 4, 0.5], 0.24, 0.2, trim).bar([0, 1, -1.3], [0, y, z], 0.16, 0.16, BLACK).bar([-x, y, z], [x, y, z], 0.12, 0.12, STEEL);
}
function otter(b: Build, hull: number, trim: number, [x, y, z]: P3) {
  track(b, 1.05, 0.48, 2.95);
  shell(b, 0, 0.74, [[-2.95, 0.16, 0.1], [-2.75, 0.4, 0.24], [-2.3, 0.62, 0.36], [-1.6, 0.76, 0.46], [-0.85, 0.7, 0.42], [-0.5, 0.42, 0.34]], 12, hull);
  for (const s of [-1, 1]) {
    shell(b, s * 0.98, 0.38, [[-2.85, 0.06, 0.07], [-2.6, 0.17, 0.2], [-2, 0.25, 0.29], [-1.2, 0.24, 0.28], [-0.62, 0.1, 0.12]], 10, hull);
    b.box(s * 0.98, 0, -1.75, 0.28, 0.1, 2.2, STEEL).bar([s * 0.98, 0.05, -2.82], [s * 0.98, 0.32, -3.12], 0.28, 0.1, STEEL).box(s * 0.98, 0.62, -1.6, 0.12, 0.14, 0.9, trim).bar([s * 0.95, 0.44, -1.7], [s * 0.5, 0.66, -1.6], 0.6, 0.12, trim);
    b.box(s * 0.76, 0.03, 0, 0.5, 0.09, 1.2, trim).bar([s * 0.52, 0.6, 1.8], [s * 0.55, 0.72, 2.95], 0.16, 0.16, STEEL).bar([0, y - 0.1, z - 0.3], [s * x, y, z], 0.11, 0.11, BLACK).bar([s * (x - 0.02), y, z - 0.02], [s * (x + 0.06), y, z + 0.16], 0.16, 0.16, BLACK);
  }
  b.box(0, 1.14, -1.7, 0.5, 0.1, 0.8, trim, true).box(0, 0.12, -0.2, 0.84, 0.5, 1.4, hull).bar([0, 1, -1], [0, y - 0.06, z - 0.28], 0.14, 0.14, BLACK); b.wedge(-0.75, 0.5, 0.4, 0.32, 0.6, 0.86, 0.74, hull); b.wedge(-1.28, -0.88, 0.4, 0.48, 1.08, 1.16, 1.6, GLASS);
  b.box(0, 0.6, 1.4, 1.12, 0.13, 1.8, hull).box(0, 0.72, 1.05, 0.8, 0.1, 1.3, SEAT);
  ribbon(b, [[0.6, 2.1, 0.52], [0.66, 2.48, 0.5], [0.95, 2.68, 0.48], [1.5, 2.66, 0.47], [2.05, 2.68, 0.45], [2.55, 2.58, 0.42], [2.88, 2.34, 0.37], [2.92, 2.04, 0.3], [2.72, 1.88, 0.22]], 0.26, hull, trim);
}
function kestrel(b: Build, hull: number, trim: number, [x, y, z]: P3) {
  const hub = 1.5, r = 0.86, n = 12, at = (k: number): P3 => [Math.cos((k / n) * Math.PI * 2) * r, hub + Math.sin((k / n) * Math.PI * 2) * r, 2.55];
  track(b, 0.96, 0.15, 3);
  b.box(0, 0, -2.1, 0.62, 0.12, 2, trim).bar([0, 0.06, -3.05], [0, 0.5, -3.5], 0.62, 0.12, trim).box(0, 0.1, -1.9, 0.14, 0.14, 1.2, BLACK);
  b.wedge(-2.7, -1.5, 0.16, 0.55, 0.78, 1, 1.42, hull); b.wedge(-1.5, -0.95, 0.55, 0.48, 0.7, 1.42, 1.5, hull); b.wedge(-2.98, -2.66, 0.05, 0.17, 0.72, 0.84, 1.03, trim); b.wedge(-1.72, -1.36, 0.28, 0.36, 1.32, 1.4, 2.12, GLASS); b.wedge(-0.96, 0.3, 0.4, 0.32, 0.75, 1.08, 0.98, hull);
  for (const s of [-1, 1]) {
    b.bar([s * 0.18, 0.12, -2.05], [s * 0.24, 0.95, -1.8], 0.13, 0.15, STEEL).bar([s * 0.18, 0.12, -1.6], [s * 0.28, 0.8, -1.25], 0.13, 0.15, STEEL).box(s * 0.76, 0.27, -0.42, 0.54, 0.1, 1.05, BLACK).bar([s * 0.38, 0.42, -0.95], [s * 0.76, 0.32, -0.88], 0.12, 0.1, STEEL);
    fin(b, s * 1.02, 0.14, { y: 0.72, front: 2.2, rear: 3 }, { y: 2.8, front: 2.68, rear: 3.14 }, hull); fin(b, s * 1.02, 0.18, { y: 2.8, front: 2.66, rear: 3.16 }, { y: 3.02, front: 2.73, rear: 3.18 }, trim); fin(b, s * 1.02, 0.08, { y: 0.95, front: 3.02, rear: 3.24 }, { y: 2.7, front: 3.13, rear: 3.36 }, trim); b.bar([s * 0.44, 0.7, 2.5], [s * 1.02, 0.84, 2.56], 0.5, 0.1, STEEL);
    b.bar([s * (x - 0.14), y, z], [s * (x + 0.16), y, z], 0.17, 0.17, BLACK);
  }
  b.box(0, 0.26, -0.4, 0.8, 0.52, 1.3, hull).box(0, 0.62, 1.3, 1.04, 0.2, 2.2, hull).box(0, 0.82, 0.65, 0.76, 0.22, 1.4, SEAT).box(0, 0.82, 1.63, 0.8, 0.05, 0.52, trim, true).bar([0, 1.4, -1.28], [0, y, z], 0.14, 0.14, BLACK).bar([-x, y, z], [x, y, z], 0.12, 0.12, STEEL);
  b.box(0, 0.82, 2.15, 0.6, 0.78, 0.38, BLACK).box(0, 1.6, 2.15, 0.36, 0.12, 0.3, trim); for (const h of [0.95, 1.12, 1.29]) b.box(0, h, 2.15, 0.74, 0.06, 0.42, STEEL);
  b.bar([0, hub, 2.3], [0, hub, 2.7], 0.24, 0.24, STEEL); for (let k = 0; k < 4; k++) { const a = (k + 0.5) * Math.PI / 2; b.bar([0, hub, 2.53], [Math.cos(a) * 0.78, hub + Math.sin(a) * 0.78, 2.53], 0.06, 0.24, trim); }
  for (let k = 0; k < n; k++) b.bar(at(k), at(k + 1), 0.26, 0.1, BLACK); b.box(0, 1.4, 2.74, 1.96, 0.2, 0.1, BLACK);
}
const DRAW: Record<PrizeSled, typeof badger> = { Badger: badger, Otter: otter, Kestrel: kestrel };
/** An earned sled without its rider, nose at -z and runners at 0. `hand` is where the rider's right hand holds the bar. */
export function prizeShape(id: PrizeSled, hull: number, trim: number, hand: P3) { const b = new Build(); DRAW[id](b, hull, trim, hand); return b.geometry(); }
