import * as THREE from "three";
import type { Spot } from "./extras";
import { nearest } from "./track";
import { clamp } from "./util";
import { edge, fromLine, height, key, kindAt, openings, SNOW, FOREST, type World } from "./world";

export interface Zone extends Spot { r: number }
/** What to look for: how far from `near`, how much room, and which way it should lie. `climb` is what a metre higher is worth. */
export interface Want { near: Spot; min: number; max: number; r: number; toward?: Spot; climb?: number }
/** The best open, level place that keeps clear of the trail, roads, ice, houses, jumps, herds and `taken`. There is always one. */
export function openSpot(w: World, { near, min, max, r, toward, climb = 0 }: Want, taken: Zone[]): Spot {
  const t = w.track, busy = openings(w.level, t), docks = (w.level.docks ?? []).map(([x, n]): Zone => ({ x, z: -n, r: 34 })), home = height(w, near.x, near.z), aim = toward && Math.atan2(toward.z - near.z, toward.x - near.x); let best = { x: near.x, z: near.z }, low = Infinity;
  for (let d = min; d <= max; d += Math.max(4, (max - min) / 6)) for (let k = 0; k < 32; k++) {
    const a = (k / 32) * Math.PI * 2 + d, x = near.x + Math.cos(a) * d, z = near.z + Math.sin(a) * d, y = height(w, x, z); let cost = aim === undefined ? 0 : (1 - Math.cos(a - aim)) * 12, hi = y, lo = y; cost -= (y - home) * climb;
    if (edge(w, x, z).past > -60) cost += 1e4; for (let e = 0; e < 8; e++) { const px = x + Math.cos(e * 0.785) * r, pz = z + Math.sin(e * 0.785) * r, q = height(w, px, pz), on = kindAt(w, px, pz); hi = Math.max(hi, q); lo = Math.min(lo, q); if (on !== SNOW && on !== FOREST) cost += 60; } cost += (hi - lo) * 8;
    if (cost >= low) continue; const i = nearest(t, x, z); if (Math.hypot(t.x[i] - x, t.z[i] - z) < t.half[i] + 12 + r) cost += 400; if (w.houses.some(h => Math.hypot(h.x - x, h.z - z) < 13 + r)) cost += 400; if (busy.some(l => fromLine(l, x, z) < l.r + r)) cost += 300; if ([...taken, ...docks].some(c => Math.hypot(c.x - x, c.z - z) < c.r + r + 3)) cost += 500;
    for (const j of around(w, x, z, r + 1)) if (w.trees.size[j] > 0) cost += 3; if (cost < low) { low = cost; best = { x, z }; }
  }
  return best;
}
/** The trees within `r` metres. */
export function around(w: World, x: number, z: number, r: number) { const out: number[] = [], { x: tx, z: tz } = w.trees; for (let a = x - r; a < x + r + 8; a += 8) for (let b = z - r; b < z + r + 8; b += 8) for (const k of w.grid.get(key(a, b)) ?? []) if (Math.hypot(tx[k] - x, tz[k] - z) < r) out.push(k); return out; }
/** Fell the trees in a yard for good. Before the picture and the physics are built, so neither has to know. */
export function clearTrees(w: World, { x, z, r }: Zone) { for (const k of around(w, x, z, r)) { w.trees.size[k] = 0; const c = key(w.trees.x[k], w.trees.z[k]), l = w.grid.get(c); if (l) w.grid.set(c, l.filter(j => j !== k)); } }

const V = new THREE.Vector3();
export interface Mark { x: number; y: number; side: number; far: number }
/** Where a place is in the picture: x and y from -1 to 1, held inside the frame. `side` is -1 or 1 when it is out of view that way. */
export function mark(x: number, y: number, z: number, from: Spot, cam: THREE.PerspectiveCamera): Mark {
  const far = Math.hypot(x - from.x, z - from.z), v = V.set(x, y, z).applyMatrix4(cam.matrixWorldInverse), behind = v.z > -1, sx = Math.sign(v.x) || 1; v.applyMatrix4(cam.projectionMatrix);
  const side = behind || Math.abs(v.x) > 0.84 ? sx : 0; return { x: side ? side * 0.84 : v.x, y: behind ? 0.2 : Math.max(-0.1, Math.min(0.62, v.y)), side, far };
}
export interface Box { l: number; t: number; r: number; b: number }
export interface FoeView { w: number; h: number; taken: Box[]; scoped: boolean }
export interface Foe { x: number; y: number; angleFromDown: number; off: boolean; far: number }
const LOCK = 26, TIE_PX = 0.5;
export function foeMark({ at, r }: { at: THREE.Vector3Like; r: number }, from: THREE.Vector3Like, cam: THREE.PerspectiveCamera, { w, h, taken, scoped }: FoeView): Foe {
  const v = V.copy(at).applyMatrix4(cam.matrixWorldInverse), scale = cam.projectionMatrix.elements[5] * h / 2, m = scale / Math.max(0.1, -v.z), px = w / 2 + v.x * m, py = h / 2 - v.y * m, small = Math.min(w, h);
  const compact = w <= 520 || h <= 270, halfWidth = compact ? 63 : 84, halfHeight = compact ? 32 : 40;
  const off = v.z > -0.1 || (scoped ? Math.hypot(px - w / 2, py - h / 2) > small * 0.45 : px < 0 || px > w || py < 0 || py > h);
  const reachX = Math.max(0, Math.min(w / 2 - halfWidth, scoped ? small / 2 : Infinity)), reachY = Math.max(0, h / 2 - halfHeight);
  const behind = Math.max(0, v.z), dx = v.x, dy = behind - v.y || (dx ? 0 : 1);
  const out = Math.min(dx ? reachX / Math.abs(dx) : Infinity, dy ? reachY / Math.abs(dy) : Infinity);
  const half = Math.max(LOCK, r * m), body = { l: px - half, r: px + half, t: py - Math.max(LOCK, 2 * m), b: py + Math.max(LOCK, 1.3 * m) };
  const want = off ? { x: w / 2 + dx * out, y: h / 2 + dy * out } : { x: clamp(px, w / 2 - reachX, w / 2 + reachX), y: clamp(body.t - halfHeight, h / 2 - reachY, h / 2 + reachY) };
  const free = (boxes: Box[]) => {
    const inX = (x: number) => Math.abs(x - w / 2) <= reachX, inY = (y: number) => Math.abs(y - h / 2) <= reachY; let best: { x: number; y: number } | null = null, low = Infinity;
    const xs = [want.x, ...boxes.flatMap(b => [b.r + halfWidth, b.l - halfWidth]).filter(inX)];
    const ys = [want.y, ...boxes.flatMap(b => [b.t - halfHeight, b.b + halfHeight]).filter(inY)];
    for (const x of xs) for (const y of ys) {
      const d = Math.hypot(x - want.x, y - want.y);
      if (d < low - TIE_PX && !boxes.some(b => x > b.l - halfWidth && x < b.r + halfWidth && y > b.t - halfHeight && y < b.b + halfHeight)) { low = d; best = { x, y }; }
    }
    return best;
  };
  const { x, y } = (off ? null : free([body, ...taken])) ?? free(taken) ?? want;
  return { x, y, angleFromDown: off ? Math.atan2(-dx, dy) : Math.atan2(x - px, py - y), off, far: Math.hypot(at.x - from.x, at.y - from.y, at.z - from.z) };
}
/** A tall shaft of gold light, for a place to find. */
export function shaft() {
  const ray = new THREE.CylinderGeometry(0.9, 0.5, 90, 12, 1, true), at = ray.getAttribute("position"), col = new Float32Array(at.count * 3); for (let i = 0; i < at.count; i++) if (at.getY(i) < 0) col.set([0.75, 0.5, 0.1], i * 3); ray.setAttribute("color", new THREE.BufferAttribute(col, 3)); ray.translate(0, 45, 0);
  return new THREE.Mesh(ray, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
}
