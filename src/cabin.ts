import * as THREE from "three";
import { MeshBVH } from "three-mesh-bvh";
import { Build } from "./build";
import { WALKOUT_STUDS, garage, LANE } from "./garage";
import { type Kit, merge, MM, PAINT, toYard } from "./kit";
import { plastic } from "./light";
import { glowMat } from "./props";
import { clamp, damp, smooth } from "./util";
import type { Sled } from "./sim";

const TREE = 0x1f6b3f, GOLD = 0xffb52e, BULBS = [0xff3b2f, 0xffc21a, 0x2fd0ff, 0x52e05a, 0xff7ad0];
/** Parts of the printed kit that are too tight to walk through, in cabin metres: the side stairs with their landing, the railing along the front, and the narrow door. The game has a wide entrance there instead. */
const TIGHT = [[-4.1, 4.78, -8.9, -1.55, 9, -6.35], [-11.3, 1.3, -10.5, -1.55, 9, -7.15], [-11.3, -1, -10.5, -8.75, 9, -7.15], [-10.45, 5.1, -8.1, 4.9, 9, -6.35], [-4.85, 4.78, -4.05, -1.55, 8.85, -2.35], WALKOUT_STUDS].map(b => new THREE.Box3(new THREE.Vector3(b[0], b[1], b[2]), new THREE.Vector3(b[3], b[4], b[5])));
/** The same shape without the triangles that lie wholly in one of these boxes. */
function without(g: THREE.BufferGeometry, boxes: THREE.Box3[]) {
  const p = g.attributes.position, f = g.index, keep: number[] = [], v = new THREE.Vector3(); if (!f) return g;
  for (let i = 0; i < f.count; i += 3) { const t = [f.getX(i), f.getX(i + 1), f.getX(i + 2)]; if (!boxes.some(b => t.every(k => b.containsPoint(v.fromBufferAttribute(p, k))))) keep.push(...t); }
  /* A few planks run on from the deck under the old landing: they end at the deck now. */ for (let i = 0; i < p.count; i++) if (p.getZ(i) < -7.15 && p.getX(i) > -4.1 && p.getX(i) < -1.55 && p.getY(i) > 4.4) p.setZ(i, -7.15);
  return g.setIndex(keep);
}
/** One wide flight along the front, from the corner up to a landing at the door, where the kit has its narrow one. Railings, and a frame round a doorway you can walk through two at a time. */
function entrance() {
  const b = new Build(), { x, z: mid, wide, foot, top, end, deck } = Cabin.STAIRS, n = 12, run = (top - foot) / n, rise = deck / n, out = mid - wide / 2 + 0.1, WOOD = 0x97805f, DARK = 0x4a3524, z = -6.8;
  for (let i = -2; i < n; i++) b.box(foot + (i + 0.5) * run, -2.4, mid, run, 2.4 + (i + 1) * rise, wide, i % 2 ? WOOD : 0x8a7455);
  b.box((top + end) / 2, deck - 0.4, mid, end - top, 0.4, wide, WOOD); for (const px of [(top + end) / 2, end - 0.3]) b.box(px, -2.4, out + 0.3, 0.5, deck + 2, 0.5, 0x8a7455);
  const rail = (a: [number, number, number], c: [number, number, number]) => { b.bar(a, c, 0.2, 0.2, DARK); const k = Math.max(1, Math.round(Math.hypot(c[0] - a[0], c[2] - a[2]) / 1.5)); for (let i = 0; i <= k; i++) { const at = (j: number) => a[j] + ((c[j] - a[j]) * i) / k; b.box(at(0), at(1) - 1.5, at(2), 0.16, 1.5, 0.16, DARK); } b.bar([a[0], a[1] - 0.6, a[2]], [c[0], c[1] - 0.6, c[2]], 0.1, 0.14, DARK); };
  const h = deck + 1.4; for (const s of [out, z - 0.5]) rail([foot + 0.2, 1.7, s], [top, h, s]); rail([top, h, out], [end - 0.1, h, out]); rail([end - 0.1, h, out], [end - 0.1, h, z]); rail([-10.3, h, z], [top, h, z]); rail([end - 0.1, h, z], [4.7, h, z]);
  b.box(x, 4.8, -3.2, 3.2, 0.28, 1.6, WOOD).box(x, 8.5, -3.2, 3.3, 0.32, 1.1, 0x23262c); for (const s of [-1, 1]) b.box(x + s * 1.6, 5, -3.2, 0.14, 3.5, 1.1, 0x23262c); return b.geometry();
}
/** Half of the glass door. */
function pane() { const b = new Build(), c = 0x23262c; b.box(0, 0, 0, 1.62, 0.2, 0.12, c).box(0, 3.24, 0, 1.62, 0.18, 0.12, c); for (const s of [-1, 1]) b.box(s * 0.74, 0, 0, 0.14, 3.4, 0.12, c).box(s * 0.6, 1.4, -0.12, 0.05, 0.6, 0.08, 0xd9a93a); return b.geometry(); }
/** Something a walker goes round, in cabin metres. `r` is how close you get and `y` the floor it stands on. */
export interface Fixture { x: number; z: number; r: number; y: number }
/** Bob's cabin. The light shell stands in the open world; the 391 real bricks take its place while it is being built or pulled apart. */
export class Cabin {
  readonly group = new THREE.Group(); readonly bvh: MeshBVH; readonly steps: number; readonly chapters: [number, string][];
  /** The Christmas tree, once it stands: x, z and how close you get. */ tree: [x: number, z: number, r: number] | null = null; fixtures: readonly Fixture[] | null = null; open = 0; wantOpen = 0; lit = true; stove = true; step: number; apart = 0; private wantApart = 0; private shown = -1; private shownApart = -1;
  private leaves: THREE.Group[]; private solid = new THREE.Group(); private bricks = new THREE.Group(); private lamp = new THREE.PointLight(0xffd2a0, 0, 34, 1.2); private bay = new THREE.PointLight(0xffe6c4, 0, 13, 1.2); private glows: THREE.MeshStandardMaterial[] = []; private tubes = glowMat(0xfff1d8, 0); private neon = glowMat(GOLD, 0); private bulbs: THREE.MeshBasicMaterial[] = [];
  private parts: { mesh: THREE.InstancedMesh; at: number; m: THREE.Matrix4; step: number; mid: THREE.Vector3; turn: number }[] = [];
  constructor(kit: Kit, readonly y: number) {
    const { head } = kit, whole = (...g: THREE.BufferGeometry[]) => merge(g.map(g => ({ g, m: new THREE.Matrix4(), color: null }))), shell = whole(without(kit.shell(), TIGHT), entrance()), shop = garage(kit); this.steps = head.steps.length; this.step = this.steps + 1; this.chapters = head.chapters; this.group.position.y = y; this.bvh = new MeshBVH(whole(shell, shop.hull));
    const body = new THREE.Mesh(shell, plastic({}, 0)); const fit = new THREE.Mesh(shop.look, body.material); for (const m of [body, fit]) m.castShadow = m.receiveShadow = true; this.solid.add(body, fit, new THREE.Mesh(shop.tubes, this.tubes), new THREE.Mesh(shop.neon, this.neon));
    // The spruce is the same filament as the base plate in the kit; here the plate is snow, so the tree gets its own green coat and lights.
    const tree = kit.shape("Tree-Spruce").applyMatrix4(new THREE.Matrix4().makeTranslation(192, 200, 0)); tree.translate(-200, -208, 0).scale(1.02, 1.02, 1.01).translate(200, 208, 0); tree.applyMatrix4(toYard); const green = new THREE.Mesh(tree, plastic({ vertexColors: false, color: TREE }, 0.35)); green.castShadow = true; this.solid.add(green);
    const p = tree.attributes.position, sets = BULBS.map(() => new Build()); for (let i = 0, last = new THREE.Vector3(1e9), v = new THREE.Vector3(), k = 0; i < p.count; i += 7) { v.fromBufferAttribute(p, i); const r = Math.hypot(v.x - 8.8, v.z + 9.6); if (r < 0.45 || v.y < 1.4 || v.distanceTo(last) < 1.1) continue; last.copy(v); sets[k++ % 5].round(v.x + (v.x - 8.8) * 0.08, v.y, v.z + (v.z + 9.6) * 0.08, 0.13, 0.1, 0.2, 6, 0xffffff); }
    sets.forEach((b, i) => { const m = new THREE.MeshBasicMaterial({ color: BULBS[i] }); this.bulbs.push(m); this.solid.add(new THREE.Mesh(b.geometry(), m)); });
    const top = new Build().put([[0, 1.15, 0], [0, -1.15, 0], [0.32, 0.36, 0], [-0.32, 0.36, 0], [1.05, 0.36, 0], [-1.05, 0.36, 0], [0.45, -0.18, 0], [-0.45, -0.18, 0], [0.7, -1, 0], [-0.7, -1, 0], [0, -0.45, 0], [0, 0, 0.2], [0, 0, -0.2]], [[0, 11, 2], [2, 11, 4], [4, 11, 6], [6, 11, 8], [8, 11, 10], [10, 11, 9], [9, 11, 7], [7, 11, 5], [5, 11, 3], [3, 11, 0], [2, 12, 0], [4, 12, 2], [6, 12, 4], [8, 12, 6], [10, 12, 8], [9, 12, 10], [7, 12, 9], [5, 12, 7], [3, 12, 5], [0, 12, 3]], 0xffffff), star = new THREE.Mesh(top.geometry(), glowMat(0xffc640, 2.4)); star.position.set(8.8, 11.5, -9.6); this.solid.add(star);
    const frame = pane(), glass = new THREE.MeshStandardMaterial({ color: 0xcfe6f5, transparent: true, opacity: 0.22, roughness: 0.08 }); this.leaves = [-1, 1].map(() => { const g = new THREE.Group(), m = new THREE.Mesh(frame, plastic()), pan = new THREE.Mesh(new THREE.PlaneGeometry(1.36, 3.06), glass); glass.side = THREE.DoubleSide; m.castShadow = true; pan.position.y = 1.72; g.add(m, pan); this.solid.add(g); return g; });
    const px = 2.8, pz = 2, iron = new Build().box(px, 5.1, pz, 1.7, 1.7, 1.5, 0x24272d, true).box(px, 6.9, pz, 0.6, 0.3, 0.6, 0x24272d).round(px, 7.1, pz, 0.26, 0.26, 5.4, 10, 0x3b4048).box(px, 5.08, pz, 2.6, 0.1, 2.4, 0x7b3b26), fire = new Build().box(px, 5.45, pz - 0.78, 0.95, 0.8, 0.08, 0xffffff), ember = glowMat(0xff7a20, 3); this.glows.push(ember); this.solid.add(new THREE.Mesh(iron.geometry(), plastic()), new THREE.Mesh(fire.geometry(), ember)); this.lamp.position.set(0.5, 8.2, -0.5); this.bay.position.set(1.8, 3.7, 1.4); this.solid.add(this.lamp, this.bay);
    // The kit leaves the upper level as open beams. To walk around in there the game lays a plank floor, a rug and a bench.
    const wood = new Build(), F = Cabin.FLOOR; for (let z = F.z0, k = 0; z < F.z1 - 0.1; z += 0.84, k++) wood.box((F.x0 + F.x1) / 2, F.y - 0.16, z + 0.42, F.x1 - F.x0, 0.16, 0.81, [0x6b563f, 0x624e39, 0x745e46][k % 3]);
    wood.box(3, F.y, -0.9, 4.2, 0.06, 2.2, 0xa3322b).box(3, F.y + 0.06, -0.9, 3.4, 0.03, 1.5, 0xb5a684).box(8.6, F.y + 0.7, 2, 1.1, 0.22, 4, 0x5e3921); for (const z of [0.5, 3.5]) wood.box(8.6, F.y, z, 0.8, 0.7, 0.3, 0x4a2d1a); wood.box(8.6, F.y + 0.92, 1.1, 0.8, 0.2, 1.2, 0x2c7a3f).box(8.6, F.y + 0.92, 2.9, 0.8, 0.2, 1.2, 0xa3322b); const planks = new THREE.Mesh(wood.geometry(), plastic()); planks.receiveShadow = true; this.solid.add(planks);
    const byShape = new Map<string, Kit["head"]["items"]>(); for (const i of head.items) { const k = i[0] + i[2]; byShape.set(k, [...(byShape.get(k) ?? []), i]); }
    for (const list of byShape.values()) { const [name, , color, , part] = list[0], g = kit.shape(name); g.computeBoundingBox(); const mid = g.boundingBox?.getCenter(new THREE.Vector3()) ?? new THREE.Vector3(), mesh = new THREE.InstancedMesh(g, plastic({ vertexColors: false, color: part === "spruce" ? TREE : PAINT[color] ?? 0xffffff }), list.length); mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false; this.bricks.add(mesh); list.forEach((i, at) => { const m = new THREE.Matrix4().fromArray(i[1]); this.parts.push({ mesh, at, m, step: i[3], mid: mid.clone().applyMatrix4(m), turn: Math.sin(i[1][12] * 12.9 + i[1][13] * 78.2 + i[1][14]) }); }); }
    this.bricks.visible = false; this.group.add(this.solid, this.bricks);
  }
  static readonly FLOOR = { x0: -5.6, x1: 10.35, z0: -2.85, z1: 8.7, y: 5.12 };
  /** The way in. The stairs run east along `z`, `wide` across, from x = `foot` to `top`, and the landing goes on to `end`; the door is at `x`, `door`. */
  static readonly STAIRS = { z: -8.9, wide: 3.4, foot: -12.8, top: -5.4, end: -0.8, deck: 5, x: -3.2, door: -3.2 };
  /** In the cabin, on the deck or on the stairs. */
  static near(x: number, z: number) { return x > -16 && x < 14 && Math.abs(z) < 14; }
  /** Somebody who walks up to the door gets it opened. Says so when that changes. */
  greet(who: { x: number; y: number; z: number }[]) { const { x, door } = Cabin.STAIRS, near = who.some(p => Math.abs(p.x - x) < 3 && Math.abs(p.z - door) < 3.6 && Math.abs(p.y - this.y - 5) < 2) ? 1 : 0; if (near === this.wantOpen) return false; this.wantOpen = near; return true; }
  get building() { return this.bricks.visible; }
  explode(a: number) { this.wantApart = a; }
  get exploding() { return this.wantApart; }
  update(dt: number, clock: number, night: number) {
    this.open += (this.wantOpen - this.open) * damp(5, dt); this.leaves.forEach((g, i) => g.position.set(Cabin.STAIRS.x + (i ? 1 : -1) * (0.8 + this.open * 1.55), 5.08, -3.9));
    this.lamp.intensity = this.lit ? (night > 0.5 ? 60 : 30) * (0.94 + 0.06 * Math.sin(clock * 13) * Math.sin(clock * 5.3)) : 0; this.bay.intensity = this.lit ? 26 : 0; this.tubes.emissiveIntensity = this.lit ? 2.2 : 0.05; this.neon.emissiveIntensity = this.lit ? 2 : 0.15; for (const g of this.glows) g.emissiveIntensity = this.stove ? 2.6 + Math.sin(clock * 11) * 0.6 : 0;
    this.bulbs.forEach((m, i) => m.color.set(BULBS[i]).multiplyScalar(this.lit ? 1.4 + 1.6 * Math.max(0, Math.sin(clock * 2.4 + i * 1.26)) : 0.12));
    this.apart += (this.wantApart - this.apart) * damp(3.2, dt); if (Math.abs(this.apart - this.wantApart) < 0.001) this.apart = this.wantApart;
    const whole = this.apart === 0 && this.step >= this.steps + 1; this.bricks.visible = !whole; this.solid.visible = whole;
    if (whole || (this.shown === this.step && this.shownApart === this.apart)) return; this.shown = this.step; this.shownApart = this.apart;
    const m = new THREE.Matrix4(), r = new THREE.Matrix4(), off = new THREE.Matrix4(), e = this.apart;
    for (const p of this.parts) {
      const t = clamp(this.step - p.step + 1, 0, 1), fall = (1 - smooth(0, 1, t)) ** 2 * 70; if (t <= 0) { p.mesh.setMatrixAt(p.at, m.makeScale(0, 0, 0)); continue; }
      const x = (p.mid.x - 104) * e * 0.85, z = p.mid.z * e * 1.25 + fall, y = (p.mid.y - 112) * e * 0.85; r.makeRotationZ(p.turn * e * 0.5 + (1 - t) * 0.5); off.makeTranslation(p.mid.x + x, p.mid.y + y, p.mid.z + z); m.makeTranslation(-p.mid.x, -p.mid.y, -p.mid.z).multiply(p.m).premultiply(r).premultiply(off).premultiply(toYard); p.mesh.setMatrixAt(p.at, m);
    }
    this.bricks.children.forEach(c => { if (c instanceof THREE.InstancedMesh) c.instanceMatrix.needsUpdate = true; });
  }
  /** The stovepipe's mouth, in world metres. */
  readonly pipe = new THREE.Vector3(2.8, 15.6, 2);
  /** Sleds may drive under the deck, in between the posts and through the garage to the stalls. Everything else is wall. */
  block(s: Sled) {
    if (s.y > this.y + 13) return; const S = Cabin.STAIRS, w = S.foot - 0.9, n = S.z - S.wide / 2 - 0.9, past = s.x < -11.2; if (s.x > w && s.x < S.end + 0.9 && s.z > n && s.z < (past ? -6.3 : -9.4)) { const [a, b, c] = [s.x - w, s.z - n, past ? -6.3 - s.z : 99]; if (a < b && a < c) { s.x = w; s.vx *= -0.4; } else { s.z = b < c ? n : -6.3; s.vz *= -0.4; } return; } const mx = s.x / MM + 112, my = 112 - s.z / MM, x0 = 0, x1 = 234, y0 = 14, y1 = 206; if (mx <= x0 || mx >= x1 || my <= y0 || my >= y1) return;
    if (Math.abs(s.z - LANE.z) < LANE.mouth && s.x < LANE.deep + 1) { const lane = clamp(s.z, LANE.z - LANE.half, LANE.z + LANE.half); if (lane !== s.z) { s.z = lane; s.vz *= -0.3; } if (s.x > LANE.deep) { s.x = LANE.deep; s.vx *= -0.35; } return; }
    const gap = [mx - x0, x1 - mx, my - y0, y1 - my], k = gap.indexOf(Math.min(...gap)); if (k < 2) { s.x = ((k ? x1 : x0) - 112) * MM; s.vx *= -0.4; s.vz *= 0.9; } else { s.z = (112 - (k === 3 ? y1 : y0)) * MM; s.vz *= -0.4; s.vx *= 0.9; }
  }
}
