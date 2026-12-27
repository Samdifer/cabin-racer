import * as THREE from "three";
import { Build } from "./build";
import { LOOK, NECK, SEAT, TUCK } from "./figure";
import type { Fx } from "./fx";
import { plastic } from "./light";
import type { PowerKind } from "./power";
import type { Rig } from "./rig";
import type { Ball, Sim, Sled } from "./sim";
import { clamp, lerp } from "./util";
import { ground, type World } from "./world";

const GOLD = 0xffb01f, RED = 0xe0202c, STEEL = 0x9aa4b0, DARK = 0x14171c, SNOW = 0xf4f8ff, GRAHAM = 0xc98a45, CHOCOLATE = 0x3b1d10, TOASTED = 0xe2a55c;
const KINDS: readonly PowerKind[] = ["pin", "smore", "gold"];
export const PICKED: Record<PowerKind, string> = { pin: "Exploding snowballs", smore: "S'more · Long boost ready", gold: "Golden helmet" };
const CONFETTI: Record<PowerKind, number[]> = { pin: [SNOW, RED, STEEL], smore: [GRAHAM, CHOCOLATE, SNOW], gold: [GOLD, 0xffe08a, DARK] };

function pin() {
  const b = new Build(), at = (a: number): [number, number, number] => [0.62 + Math.cos(a) * 0.36, 1.12 + Math.sin(a) * 0.36, 0];
  for (const [y, r0, r1, h] of [[-0.95, 0.5, 0.8, 0.3], [-0.65, 0.88, 0.98, 0.45], [0.1, 0.98, 0.86, 0.4], [0.5, 0.78, 0.45, 0.32]]) b.round(0, y, 0, r0, r1, h, 12, SNOW);
  b.round(0, -0.2, 0, 1.05, 1.05, 0.3, 12, RED).round(0, 0.82, 0, 0.3, 0.3, 0.34, 8, STEEL).bar([-0.1, 1.14, 0], [-0.95, 0.75, 0], 0.26, 0.1, STEEL).bar([-0.95, 0.78, 0], [-1.14, 0.1, 0], 0.26, 0.1, STEEL);
  for (let k = 0; k < 8; k++) { b.bar(at((k * Math.PI) / 4), at(((k + 1) * Math.PI) / 4), 0.13, 0.13, RED); if (k % 2) b.stud(Math.cos((k * Math.PI) / 4) * 0.66, 0.46, Math.sin((k * Math.PI) / 4) * 0.66, SNOW, 6); }
  return b.geometry();
}
function smore() {
  return new Build().box(0, -0.7, 0, 1.9, 0.28, 1.9, GRAHAM).box(0, -0.42, 0, 1.76, 0.24, 1.76, CHOCOLATE).box(0, -0.18, 0, 2.06, 0.42, 2.06, SNOW).box(0, 0.24, 0, 2.1, 0.1, 2.1, TOASTED).box(0.98, -0.46, 0.3, 0.3, 0.4, 0.5, SNOW).box(-0.4, -0.52, -0.98, 0.5, 0.4, 0.3, SNOW).box(0, 0.34, 0, 1.9, 0.28, 1.9, GRAHAM, true).geometry();
}
/** 0 is the middle of the head and it faces -z. */
function helmet() {
  return new Build().round(0, -0.36, 0, 0.74, 0.82, 0.26, 12, GOLD).round(0, -0.1, 0, 0.82, 0.82, 0.36, 12, GOLD).round(0, 0.26, 0, 0.82, 0.64, 0.32, 12, GOLD).round(0, 0.58, 0, 0.64, 0.3, 0.22, 12, GOLD)
    .box(0, -0.12, -0.72, 1.16, 0.44, 0.34, DARK).box(0, 0.32, -0.78, 1.26, 0.12, 0.4, 0xffd45e).box(0, -0.4, -0.76, 0.8, 0.26, 0.36, GOLD).box(0, 0.62, 0.12, 0.24, 0.34, 1.1, 0xffd45e).geometry();
}
export const MODELS: Record<PowerKind, () => THREE.BufferGeometry> = { pin, smore, gold: helmet };
function hoop(r: number, n: number, w: number, h: number, d: number) { const b = new Build(); for (let k = 0; k < n; k++) { const a = (k / n) * Math.PI * 2; b.at(Math.sin(a) * r, 0, Math.cos(a) * r, a).box(0, -h / 2, 0, w, h, d, 0xffffff); } return b.geometry(); }

/** Bright enough to show through a blizzard, which only hides colors below about 1.3. */
const LIT: Record<PowerKind, THREE.Color> = { pin: new THREE.Color(0.4, 2.6, 5), smore: new THREE.Color(5, 1.3, 0.2), gold: new THREE.Color(4.6, 3, 0.35) };
const SIZE: Record<PowerKind, number> = { pin: 0.95, smore: 0.95, gold: 1.3 };
export const ROOM = 40, FAR = 900;
const WORN = 12, FLUNG = 48;

/** The head of a rider upright (0) or tucked low at speed (1), and the size that covers a cowboy hat. */
export function headAt(low: number, m: THREE.Matrix4) { const a = 0.55, c = Math.cos(LOOK), s = Math.sin(LOOK), back = NECK - SEAT; return m.makeRotationX(-LOOK * low).setPosition(0, lerp(NECK + a, SEAT + back * Math.cos(TUCK) + a * c, low), lerp(0, -back * Math.sin(TUCK) - a * s, low)).scale(S.setScalar(1.16)); }
export const glow = (left: number) => (left <= 0 ? 0 : left >= 1.5 ? 1 : (left / 1.5) * (0.65 + 0.35 * Math.cos(left * Math.PI * 4)));

const M = new THREE.Matrix4(), H = new THREE.Matrix4(), P = new THREE.Vector3(), Q = new THREE.Quaternion(), E = new THREE.Euler(), S = new THREE.Vector3(), C = new THREE.Color(), F = new THREE.Vector3(), PALE = new THREE.Color(0.45, 0.42, 0.4), WHITE = new THREE.Color(1, 1, 1);
type Wearer = Pick<Rig, "s" | "group" | "rider">;

export class Powerups {
  readonly group = new THREE.Group(); private items: Record<PowerKind, THREE.InstancedMesh>; private bases: THREE.InstancedMesh; private worn: THREE.InstancedMesh; private halo: THREE.InstancedMesh; private flung: THREE.InstancedMesh;
  constructor(private w: World) {
    const skin = plastic({ roughness: 0.28, emissive: 0xffffff, emissiveIntensity: 0.07 }), light = new THREE.MeshBasicMaterial();
    const many = (g: THREE.BufferGeometry, m: THREE.Material, n: number) => { const o = new THREE.InstancedMesh(g, m, n); o.frustumCulled = false; o.count = 0; o.visible = false; o.instanceMatrix.setUsage(THREE.DynamicDrawUsage); /* All tinted, so nothing compiles in the middle of a race. */ o.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3).fill(1), 3).setUsage(THREE.DynamicDrawUsage); this.group.add(o); return o; };
    const shapes = { pin: pin(), smore: smore(), gold: helmet() };
    this.items = { pin: many(shapes.pin, skin, ROOM), smore: many(shapes.smore, skin, ROOM), gold: many(shapes.gold, skin, ROOM) };
    this.bases = many(hoop(1.2, 8, 0.62, 0.16, 0.24), light, ROOM * 3); this.worn = many(shapes.gold, skin, WORN); this.halo = many(hoop(1.55, 9, 0.6, 0.16, 0.14), light, WORN); this.flung = many(shapes.pin, skin, FLUNG);
  }
  /** Fill in what one rider can still take, for that rider's picture only; null shows nothing. */
  show(sim: Pick<Sim, "pickups" | "available">, s: Sled | null, cam: THREE.Camera, clock: number) {
    for (const k of KINDS) this.items[k].count = 0; this.bases.count = 0;
    if (s) {
      cam.getWorldDirection(F); const e = cam.matrixWorld.elements;
      for (const p of sim.pickups) {
        const dx = p.x - e[12], dy = p.y - e[13], dz = p.z - e[14], far2 = dx * dx + dy * dy + dz * dz, mesh = this.items[p.kind];
        if (far2 > FAR * FAR || dx * F.x + dy * F.y + dz * F.z < 2 || mesh.count === ROOM || !sim.available(s, p)) continue;
        const floor = ground(this.w, p.x, p.z, p.y), air = p.y - floor > 8, size = (air ? 2 : 1) * (1 + 0.9 * clamp((Math.sqrt(far2) - 70) / 350, 0, 1)), turn = clock * 1.2 + p.x, i = this.bases.count++;
        mesh.setMatrixAt(mesh.count++, M.compose(P.set(p.x, p.y + Math.sin(clock * 2.2 + p.x) * 0.12, p.z), Q.setFromEuler(E.set(p.kind === "smore" ? 0.38 : 0, turn, 0, "XYZ")), S.setScalar(SIZE[p.kind] * size)));
        this.bases.setMatrixAt(i, M.compose(P.set(p.x, air ? p.y - 1.8 * size : Math.max(floor + 0.16, p.y - 2.4), p.z), Q.setFromEuler(E.set(0, -turn * 0.5, 0)), S.setScalar(size))); this.bases.setColorAt(i, LIT[p.kind]);
      }
    }
    for (const k of KINDS) this.send(this.items[k]); this.send(this.bases);
  }
  /** Helmets, trails and pinned balls, once a frame after the riders have moved. No riders and no balls puts everything away. */
  update(riders: readonly Wearer[], balls: readonly Ball[], dt: number, clock: number, fx: Fx) {
    let n = 0, f = 0;
    for (const { s, group, rider } of riders) {
      if (s.done || s.dead > 0 || !rider.visible || !group.visible) continue;
      const k = glow(s.power.gold);
      if (k > 0 && n < WORN) {
        rider.updateWorldMatrix(true, false); const low = rider instanceof THREE.Mesh ? rider.morphTargetInfluences?.[0] ?? 0 : 0;
        this.worn.setMatrixAt(n, M.multiplyMatrices(rider.matrixWorld, headAt(low, H))); this.worn.setColorAt(n, C.copy(PALE).lerp(WHITE, k));
        this.halo.setMatrixAt(n, M.multiplyMatrices(rider.matrixWorld, H.makeRotationY(clock * 3).scale(S.setScalar(0.7 + 0.3 * k)).setPosition(0, 1.3, -0.3))); this.halo.setColorAt(n++, C.copy(LIT.gold).multiplyScalar(k));
        this.trail(s, group, dt * 85 * k, dt, fx, 3.13, 0.5, 0.75, k);
      }
      if (s.power.extended) this.trail(s, group, dt * 48, dt, fx, 2, 0.17, 0.5, 0.9);
    }
    for (const b of balls) if (b.pinned && f < FLUNG) this.flung.setMatrixAt(f++, M.compose(P.set(b.x, b.y, b.z), Q.setFromEuler(E.set(clock * 7 + f, clock * 4, 0)), S.setScalar(0.52)));
    this.worn.count = this.halo.count = n; this.flung.count = f; this.send(this.worn); this.send(this.halo); this.send(this.flung);
  }
  burst(kind: PowerKind, at: { x: number; y: number; z: number }, s: Sled, fx: Fx) {
    fx.bricks(at.x, at.y, at.z, s.vx * 0.85, 4, s.vz * 0.85, 12, CONFETTI[kind], 6);
    for (let k = 0; k < 14; k++) { const a = (k / 14) * Math.PI * 2; fx.puff(at.x, at.y + 0.6, at.z, s.vx * 0.9 + Math.cos(a) * 7, 2 + (k % 3) * 2, s.vz * 0.9 + Math.sin(a) * 7, 0.55, 0.6, kind === "pin" ? 0 : kind === "smore" ? 2 : 3.13, 0.85); }
  }
  /** Spread along the way just covered, so it stays a line at any speed. */
  private trail(s: Sled, group: THREE.Object3D, n: number, dt: number, fx: Fx, tint: number, size: number, life: number, alpha: number) {
    const { x, y, z } = group.position, a = -group.rotation.y;
    for (let k = Math.floor(n + Math.random()); k > 0; k--) { const back = Math.random() * dt, side = (Math.random() - 0.5) * 1.6; fx.puff(x - Math.sin(a) * 2.2 + Math.cos(a) * side - s.vx * back, y + 0.5 + Math.random() * 1.2, z + Math.cos(a) * 2.2 + Math.sin(a) * side - s.vz * back, s.vx * 0.25, 0.8 + Math.random(), s.vz * 0.25, size, life, tint, alpha); }
  }
  private send(o: THREE.InstancedMesh) { o.visible = o.count > 0; if (!o.visible) return; o.instanceMatrix.needsUpdate = true; if (o.instanceColor) o.instanceColor.needsUpdate = true; }
}
