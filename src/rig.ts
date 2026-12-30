import * as THREE from "three";
import { Build } from "./build";
import { shelter } from "./canyon";
import { crouch, FIT, person, sledFlap, sledShape, sledWing } from "./figure";
import { type Fx, Tracks } from "./fx";
import type { Flight } from "./flight";
import { AHEAD, tilt, toHouse } from "./gaze";
import { underCover } from "./garage";
import { campSled } from "./icefishers";
import type { Kit } from "./kit";
import { plastic } from "./light";
import { type Look, type SledId, STANDING } from "./rider";
import { Rainbow, Steed } from "./steed";
import { Shockwave } from "./sonic";
import { airspeed, type Craft, SONIC, speedOf, type Sled } from "./sim";
import { clamp, damp, lerp, rng, smooth, wrapAngle } from "./util";
import { ground, height, indoors, onRoof, type World } from "./world";

const shapes = new Map<string, THREE.BufferGeometry>(), shiny = plastic({ roughness: 0.24 });
/** Shapes are shared between everybody who looks the same. Trying on a hundred hats must not fill the graphics card, so when the shelf is full the one nobody asked for longest goes. */
export function shape(k: string, make: () => THREE.BufferGeometry) { const g = shapes.get(k) ?? make(); shapes.delete(k); shapes.set(k, g); if (shapes.size > 60) for (const [old, o] of shapes) { o.dispose(); shapes.delete(old); break; } return g; }
/** What is left behind on the snow, or above it. */
interface Trail { mesh: THREE.Mesh; add(x: number, y: number, z: number, rx: number, rz: number, clock: number, down: boolean, power?: number): void; dispose(): void }
const STEEL = 0x8b929b, DARK = 0x1b1f24;
function iceboat(hull: number, trim: number) {
  const b = new Build(), wood = 0xa8713f;
  b.box(0, 0.42, 0.2, 2.6, 0.14, 6, wood).box(0, 0.42, 3.2, 2.9, 0.85, 0.2, hull).put([[-0.4, 0.42, -3.9], [0.4, 0.42, -3.9], [1.45, 0.42, -2.7], [-1.45, 0.42, -2.7], [-0.4, 0.56, -3.9], [0.4, 0.56, -3.9], [1.45, 0.56, -2.7], [-1.45, 0.56, -2.7]], [[0, 1, 2, 3], [4, 7, 6, 5], [0, 4, 5, 1], [1, 5, 6, 2], [2, 6, 7, 3], [3, 7, 4, 0]], hull);
  for (let z = -2.4; z < 3; z += 0.6) b.box(0, 0.56, z, 2.5, 0.02, 0.06, 0x6f4a28);
  for (const s of [-1, 1]) {
    b.box(s * 1.35, 0.42, 0.25, 0.2, 0.85, 5.9, hull).bar([s * 1.35, 0.845, -2.65], [s * 0.36, 0.845, -3.85], 0.2, 0.85, hull).box(s * 1.35, 1.27, 0.25, 0.34, 0.1, 6, trim).bar([s * 1.35, 1.32, -2.65], [s * 0.36, 1.32, -3.85], 0.34, 0.1, trim).box(s * 1.47, 0.8, 0.25, 0.06, 0.18, 5.9, trim);
    b.box(s * 2.1, 0.02, 1.7, 0.1, 0.34, 1.7, STEEL).bar([s * 2.1, 0.12, 0.9], [s * 2.1, 0.36, 0.5], 0.1, 0.16, STEEL).box(s * 2.1, 0.34, 1.7, 0.3, 0.2, 0.7, DARK).bar([s * 1.4, 1.1, 1.7], [s * 2.05, 0.5, 1.7], 0.12, 0.12, STEEL);
    b.bar([s * 0.55, 0.75, 2.6], [s * 0.55, 0.75, 3.55], 0.24, 0.24, STEEL).round(s * 0.72, 1.82, -0.7, 0.1, 0.1, 0.14, 8, DARK);
  }
  b.box(0, 0.32, 1.7, 4.4, 0.14, 0.6, wood).box(0, 0.02, -3.2, 0.1, 0.4, 1.3, STEEL).bar([0, 0.12, -3.8], [0, 0.42, -4.2], 0.1, 0.16, STEEL).box(0, 0.42, -3.85, 0.9, 0.9, 0.2, hull).box(0, 1.22, -3.3, 1.5, 0.08, 0.9, trim, true);
  b.box(0, 0.56, 0.95, 1.1, 0.5, 1.7, hull).box(0, 1.06, 0.95, 1.0, 0.24, 1.8, DARK).box(0, 1.3, 1.8, 1.0, 0.45, 0.16, DARK).bar([0, 0.5, -1.2], [0, 1.84, -0.7], 0.16, 0.16, DARK).bar([-0.86, 1.84, -0.7], [0.86, 1.84, -0.7], 0.12, 0.12, DARK).box(0, 1.27, -1.9, 2.5, 0.12, 0.14, trim).box(0, 1.39, -1.9, 1.7, 0.5, 0.07, 0x3c5a72);
  const y = 2.12, r = 0.82, at = (a: number): [number, number, number] => [Math.cos(a) * r, y + Math.sin(a) * r, 3.1];
  b.box(0, 0.56, 2.65, 0.9, 0.95, 0.8, DARK).box(0, 1.51, 2.65, 0.7, 0.3, 0.6, trim).bar([0, 1.6, 2.7], [0, y, 2.95], 0.2, 0.2, STEEL).bar([-0.6, y - 0.42, 3.05], [0.6, y + 0.42, 3.05], 0.16, 0.06, wood); b.bar([0, y, 2.85], [0, y, 3.2], 0.24, 0.24, DARK);
  for (let k = 0; k < 10; k++) b.bar(at(k * Math.PI / 5), at((k + 1) * Math.PI / 5), 0.07, 0.07, STEEL);
  return b.geometry();
}
const CRAFTS: Record<Craft, (typeof FIT)[SledId] & { back: number; gauge: number; draw(hull: number, trim: number): THREE.BufferGeometry }> = {
  snowmobile: { ...FIT.Drifter, seat: 0.7, lift: 0.38, lamp: [1.18, 0.95, -2.5], tail: 2.7, back: 0.72, gauge: 0.72, draw: campSled },
  iceboat: { ...FIT.Drifter, lamp: [0.7, 0.98, -3.9], back: 1.05, gauge: 2.1, draw: iceboat },
};
const fit = (s: Pick<Sled, "model" | "craft">) => s.craft ? CRAFTS[s.craft] : FIT[s.model];
/** A sled or a horse with somebody on it, nose at -z and runners or hooves at 0. */
export function mount(kit: Kit, id: SledId, hull: number, trim: number, look: Look, horse = false, craft?: Craft): { all: THREE.Object3D[]; rider: THREE.Object3D; steed?: Steed } {
  if (horse) { const steed = new Steed(hull, trim, look); return { all: [steed.group], rider: steed.rider, steed }; }
  const own = craft && CRAFTS[craft], { seat, lift, lamp, tail } = own ?? FIT[id], key = craft ?? id, sled = new THREE.Mesh(shape(`${key} ${hull} ${trim}`, () => own ? own.draw(hull, trim) : sledShape(id, kit, hull, trim)), shiny), rider = new THREE.Mesh(shape(`ride ${JSON.stringify(look)}`, () => person(look, "ride")), shiny); rider.position.set(0, lift, seat);

  const beam = new THREE.Mesh(shape(`lamp ${key}`, () => new Build().box(0, lamp[1], lamp[2], lamp[0], 0.22, 0.2, 0xffffff).geometry()), BEAM); const back = new THREE.Mesh(shape(`tail ${key}`, () => new Build().box(0, own?.back ?? 1.42, tail - 0.25, 0.9, 0.16, 0.2, 0xffffff).geometry()), TAIL); sled.castShadow = rider.castShadow = true; return { all: [sled, rider, beam, back], rider };
}
const WHEELIE = 0.54;
const BEAM = new THREE.MeshBasicMaterial(), TAIL = new THREE.MeshBasicMaterial();
/** Every sled's lamps, from daylight (0) to a night or a storm (1). */
export function shine(dark: number) { BEAM.color.setRGB(5, 4.4, 3).multiplyScalar(1 + dark); TAIL.color.setRGB(1.1 + 4.5 * dark, 0.05 + 0.18 * dark, 0.03 + 0.12 * dark); }
shine(0);
function flameGeo() { const g = new THREE.ConeGeometry(0.3, 1, 6, 1); g.rotateX(Math.PI / 2); g.translate(0, 0, 0.5); return g; }
const FLAME = flameGeo();
/** The snow a buried sled lies in: white bricks up to the rider's boots, deepest over the nose. */
function heap() { const b = new Build(), r = rng(5); for (let k = 0; k < 46; k++) { const a = r() * 6.3, d = 0.7 + r() * 1.7, x = Math.cos(a) * d, z = Math.sin(a) * d * 1.5 - 0.5; b.at(x, -0.7, z, r() * 0.5 - 0.25).box(0, 0, 0, 0.8 + r() * 0.8, 1 + r() * 0.7 + (z < -1 ? 0.75 : 0), 0.8 + r() * 0.8, k % 3 ? 0xf4f8ff : 0xdce7f7, k % 4 === 0); } return b.geometry(); }
export function unload(o: THREE.Object3D) { o.traverse(m => { if (m instanceof THREE.InstancedMesh) m.dispose(); }); }
/** What you see of a sled: the printed snowmobile, its rider, flames, grooves and spray. */
export class Rig {
  readonly size: number;
  private wings: {side: number; panel: THREE.Mesh; flap: THREE.Mesh}[] = [];
  private spread = 0;
  readonly group = new THREE.Group(); private body = new THREE.Group(); private fire: THREE.Mesh[] = []; private hot = new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }); readonly tracks: Trail; private steed?: Steed; private prev = [0, 0, 0, 0, 0, 0, 0]; readonly at = new THREE.Vector3(); yaw = 0; private burn = 0; private grow = 1; private spray = 0; private sink = 0; private heap: THREE.Mesh; readonly rider: THREE.Object3D; private low = 0; readonly shock: Shockwave | null = null;
  constructor(readonly s: Sled, kit: Kit, private w: World, look: Look, trim: number, readonly horse = false, depth?: THREE.Texture) {
    this.size = w.level.route && !horse ? STANDING : 1;
    const { all, rider, steed } = mount(kit, s.model, s.color, trim, look, horse, s.craft); this.rider = rider; this.steed = steed;
    if (depth && !horse && !s.craft && s.human >= 0 && rider instanceof THREE.Mesh) { this.shock = new Shockwave(depth); rider.geometry = shape(`dash ${JSON.stringify(look)}`, () => crouch(person(look, "ride"))); rider.updateMorphTargets(); }
    for (const o of all) { o.position.y -= 1.3; this.body.add(o); }
    if (!horse) for (const k of [-0.55, 0.55]) { const f = new THREE.Mesh(FLAME, this.hot); f.position.set(k, -0.55, fit(s).tail); f.frustumCulled = false; this.fire.push(f); this.body.add(f); }
    if (!horse) for (const side of [-1, 1]) {
      const {y,z,span} = fit(s).wing;
      const panel = new THREE.Mesh(shape(`wing ${span} ${s.color} ${trim}`, () => sledWing(span,s.color,trim)),shiny);
      const flap = new THREE.Mesh(shape(`flap ${span} ${trim}`, () => sledFlap(span,trim)),shiny);
      panel.name = "wing"; flap.name = "aileron";
      panel.position.set(side*.8,y-1.3,z); panel.visible = false;
      flap.position.set(0,.065,.29);
      panel.add(flap); this.body.add(panel); this.wings.push({side,panel,flap});
    }
    this.body.position.y = 1.3; this.group.add(this.body); this.heap = new THREE.Mesh(shape("heap", heap), shiny); this.heap.receiveShadow = true; this.group.add(this.heap); this.tracks = horse ? new Rainbow(w) : new Tracks(w, undefined, (s.craft ? CRAFTS[s.craft].gauge : 0.72) * this.size); this.keep(); this.sync(1, 0, 0);
  }
  /** Remember where the sled was before the next physics step, so drawing can sit between two steps. */
  keep() { const s = this.s; this.prev[0] = s.x; this.prev[1] = s.y; this.prev[2] = s.z; this.prev[3] = s.yaw; this.prev[4] = s.pitch + s.flip; this.prev[5] = s.roll + s.lean + s.spin; this.prev[6] = s.nose; }
  /** Everything only this rig uses. The shapes themselves are shared. */
  dispose() { this.tracks.dispose(); this.hot.dispose(); this.shock?.dispose(); unload(this.group); }
  private rear(up: number) {
    const { position: p, rotation: r } = this.body, y = -1.3 * Math.cos(r.z), z = fit(this.s).tail, a = r.x, b = a + up;
    p.y += y * (Math.cos(a) - Math.cos(b)) - z * (Math.sin(a) - Math.sin(b)); p.z = y * (Math.sin(a) - Math.sin(b)) + z * (Math.cos(a) - Math.cos(b)); r.x = b;
  }
  sync(a: number, dt: number, clock: number, fx?: Fx) {
    const s = this.s, [px, py, pz, pyaw, ppitch, proll, pnose] = this.prev, far = Math.hypot(s.x - px, s.z - pz) > 6; if (far) a = 1; this.at.set(lerp(px, s.x, a), lerp(py, s.y, a), lerp(pz, s.z, a)); this.yaw = pyaw + wrapAngle(s.yaw - pyaw) * a;
    this.grow = s.dead > 0 ? 0 : Math.min(1, this.grow + dt * 3.4); this.group.visible = s.dead <= 0; this.group.scale.setScalar(this.size * Math.max(0.01, smooth(0, 1, this.grow))); this.group.position.copy(this.at); this.group.rotation.y = -this.yaw; const v = speedOf(s), hum = s.grounded && !s.parked ? Math.sin(clock * 71 + s.id) * 0.012 * clamp(v / 30, 0.2, 1) * (1 - 0.85 * swift(v)) : 0;
    this.sink += ((s.buried ? 1 - s.dug * 0.75 : 0) - this.sink) * (dt > 0 ? damp(8, dt) : 0); this.body.position.y = 1.3 + hum * 3 - this.sink * 0.9; /* The short way round: a finished loop starts again at nought. */ this.body.rotation.set(ppitch + wrapAngle(s.pitch + s.flip - ppitch) * a + hum - this.sink * 0.5, 0, -(proll + wrapAngle(s.roll + s.lean + s.spin - proll) * a)); this.rear(smooth(0, 1, lerp(pnose, s.nose, a)) * WHEELIE); this.heap.visible = this.sink > 0.04; this.heap.scale.set(1, Math.max(0.01, this.sink), 1); this.steed?.sync(s, this.at, this.yaw, dt, clock, this.w, fx); if (dt <= 0) return;
    if (this.shock) { this.shock.sync(s, this.at, this.yaw, this.body.rotation.x, dt, clock, far); this.low += ((s.parked || s.wheelie ? 0 : smooth(110, 200, airspeed(s))) - this.low) * damp(4, dt); (this.rider as THREE.Mesh).morphTargetInfluences![0] = this.low; }
    const flight = s.flight?.falling ? null : s.flight;
    if (this.wings.length && (flight || this.spread > 0)) {
      this.spread = clamp(this.spread + (flight ? 2.65 : -3.2)*dt,0,1);
      const open = smooth(0,1,this.spread), response = damp(12,dt);
      for (const {panel,flap,side} of this.wings) {
        panel.visible = open > 0;
        panel.scale.set(side * Math.max(.001,open),1,1);
        panel.rotation.z = side * (.075 + 1.05*(1-open));
        const deflection = (flight?.elevator ?? 0)*.62 + side*(flight?.aileron ?? 0);
        flap.rotation.x += (-.58 * clamp(deflection,-1,1) - flap.rotation.x)*response;
      }
    }
    const want = s.dead > 0 || s.parked ? 0 : s.flight ? (s.mode ? 4.2 : 1.6 + s.flight.rush) : s.mode === 2 ? 4.2 : s.mode === 1 || s.pad > 0 ? 2.7 : s.sonic ? 2.4 : s.throttle * 0.45; this.burn += (want - this.burn) * damp(14, dt); this.fire.forEach((f, i) => { const k = this.burn * (0.8 + 0.3 * Math.sin(clock * 53 + i * 2 + s.id)); f.scale.set(0.7 + this.burn * 0.22, 0.7 + this.burn * 0.22, Math.max(0.01, k)); f.visible = this.burn > 0.06; }); if (s.mode === 2) this.hot.color.setRGB(2.2, 2.6, 7); else this.hot.color.setRGB(6, 2.1, 0.35);
    const fxn = Math.sin(this.yaw), fz = -Math.cos(this.yaw), rx = -fz, rz = fxn; const back = this.steed ? 1.9 : this.size; if (!s.parked) this.tracks.add(this.at.x - fxn * back, this.at.y, this.at.z - fz * back, rx, rz, clock, s.grounded && s.dead <= 0, s.dead > 0 || v < 7 ? 0 : clamp((v - 7) / 60, 0, 1) * 0.6 + (s.mode === 2 ? 0.7 : s.mode || s.pad > 0 ? 0.4 : 0));
    /* In the air a snowmobile draws two white lines. */ if (fx && s.flight && !this.steed) for (this.spray += dt * 70; this.spray > 1; this.spray--) { const k = Math.random() < 0.5 ? -1 : 1, r = Math.random() * v * dt; fx.puff(this.at.x - fxn * (3 + r) + rx * k * 0.9 * Math.cos(s.spin), this.at.y + 0.9 - k * Math.sin(s.spin), this.at.z - fz * (3 + r) + rz * k * 0.9 * Math.cos(s.spin), 0, 0.3, 0, 0.42, 1.5, s.mode ? 0.8 : 0, 0.4); }
    if (!fx || s.dead > 0 || s.parked || !s.grounded || v < 7) return;
    this.spray += dt * (s.surface === "snow" ? 62 : s.surface === "ice" ? 14 : 26) * clamp(v / 45, 0.15, 1.3) * (1 + s.slip * 2.4) * (this.steed ? 0.45 : 1);
    while (this.spray > 1) { this.spray--; const k = Math.random() < 0.5 ? -1 : 1, r = Math.random(), out = (1.5 + r * 3 + s.slip * 7) * (s.slip > 0.15 ? -Math.sign(s.turn || 1) : k), deep = s.surface === "snow" ? 1.5 : 1; fx.puff(this.at.x - fxn * (1.5 + r) + rx * k * 0.9, ground(this.w, this.at.x, this.at.z, this.at.y) + 0.25, this.at.z - fz * (1.5 + r) + rz * k * 0.9, s.vx * 0.32 + rx * out, (1.6 + Math.random() * 3.4) * deep, s.vz * 0.32 + rz * out, (0.3 + r * 0.55) * deep, 0.5 + r * 0.7, 0, 0.34); }
    if (!this.steed && s.mode === 2 && Math.random() < dt * 40) fx.puff(this.at.x - fxn * 3, this.at.y + 0.8, this.at.z - fz * 3, s.vx * 0.5 + (Math.random() - 0.5) * 8, 2 + Math.random() * 4, s.vz * 0.5 + (Math.random() - 0.5) * 8, 0.12, 0.6, 2, 1);
  }
}

const CAMERA_DROP_MPS = 20, CAMERA_DIVE_MPS = 60;
const from = new THREE.Vector3(), sight = new THREE.Vector3();
function clearView(w: World, at: { x: number; y: number; z: number }, up: number, eye: THREE.Vector3) {
  if (!w.level.route) return 1;
  const houses = w.nearbyHouses(at.x, at.z);
  if (!houses.length) return 1;
  from.set(at.x, at.y + up, at.z);
  sight.subVectors(eye, from);
  const length = sight.length();
  sight.normalize();
  let reach = length;
  for (const h of houses) reach = Math.min(reach, toHouse(h, from, sight));
  if (reach >= length) return 1;
  const room = clamp((reach - 2.5) / Math.max(0.1, length - 2.5), 0, 1) ** 2;
  const above = lerp(from.y + 4.3, eye.y, room);
  eye.copy(from).addScaledVector(sight, reach);
  eye.y = Math.max(eye.y, above);
  return room;
}
const swift = (v: number) => smooth(110, SONIC, v);
/** Follows a sled like a drone on a short leash. */
export class Chase {
  private yaw = 0; private y = 0; private fov = 62; private pull = 0; private jolt = 0; private roll = 0; private fresh = true; private spin = 0; private aboveIce = false; private roofFloor = -Infinity; /** Under the ice, out of the weather. */ inside = false;
  constructor(readonly cam: THREE.PerspectiveCamera, private w: World) {}
  /** On a horse you sit higher. */ high = 0; steep = true; /** Metres further back than usual, out in the open. */ boom = 0; private reach = 0;
  reset() { this.fresh = true; }
  hit(p: number) { this.jolt = Math.min(1.4, this.jolt + p); }
  private cameraFloor(at: THREE.Vector3, x: number, z: number, dt: number) {
    this.aboveIce = onRoof(this.w, x, z) && (onRoof(this.w, at.x, at.z)
      ? onRoof(this.w, at.x, at.z, at.y)
      : this.aboveIce || at.y > -1);
    this.roofFloor = this.aboveIce ? 0 : this.roofFloor - CAMERA_DROP_MPS * dt;
    return this.aboveIce ? 0 : Math.max(height(this.w, x, z), this.roofFloor);
  }
  update(at: THREE.Vector3, yaw: number, s: Sled, dt: number, aspect: number, back: boolean, clock: number, intro: number, gaze = AHEAD, scale = this.w.level.route ? STANDING : 1) {
    const v = speedOf(s), run = clamp(v / 66, 0, 1.6), fast = swift(v); if (this.fresh) { this.yaw = yaw; this.y = at.y; this.reach = this.boom; this.fresh = this.aboveIce = false; this.roofFloor = -Infinity; }
    const covered = !s.flight && underCover(at, this.w.cabinY); this.reach = covered ? 0 : this.reach + (this.boom - this.reach) * damp(3.5, dt);
    const drift = v > 14 ? wrapAngle(Math.atan2(s.vx, -s.vz) - yaw) * 0.45 : 0; this.yaw += wrapAngle(yaw + clamp(drift, -0.5, 0.5) - this.yaw) * damp(s.grounded ? 7.5 : 4, dt); this.y += (at.y - this.y) * damp(s.grounded ? 16 : 9, dt);
    const near = this.steep && !back && !s.flight && s.dead <= 0 ? smooth(2.4, 3, aspect) * (1 - smooth(0.02, 0.3, Math.hypot(gaze.yaw, gaze.pitch))) * (1 - smooth(0, 1, intro)) : 0;
    if (near > 0) this.y = Math.min(this.y, at.y + (1.3 * (3.56 / aspect) ** 4.5) / near);
    this.pull += ((s.mode === 2 ? 1 : s.mode || s.pad > 0 ? 0.62 : 0) - this.pull) * damp(5, dt); this.jolt *= Math.exp(-5 * dt); this.roll += (-s.lean * 0.22 - this.roll) * damp(5, dt);
    const small = scale < 1;
    const target = small ? 1.24 : 1.9;
    const lead = (small ? 5.5 : 7) + run * 5; let a = this.yaw + (back ? Math.PI : gaze.yaw), d = (small ? 8.2 : 9.4) + this.reach + run * 1.6 + this.pull * 1.8 + fast * 2.4, h = (small ? 3.45 : 4.1) - run * 0.5 + this.high; if (s.dead > 0) { this.spin += dt * 1.1; a += this.spin; d = 13 + this.reach; h = 6; } else { this.spin = 0; if (this.steep) h += Math.tan((7 + 2 * fast) * Math.PI / 180) * (d + lead) * (1 - smooth(0, 1, intro)); }
    if (intro > 0) { const k = smooth(0, 1, intro); a += k * 2.7; d += k * 7; h += k * 2.5; }
    const up = back ? 0 : gaze.pitch, [away, over] = tilt(-d, h - target, up), [ahead, rise] = tilt(lead + Math.max(0, up) * 8, 0, up), spot = { x: at.x + Math.sin(a) * away, y: 0, z: at.z - Math.cos(a) * away }, rush = this.w.cast?.rush; if (rush) shelter(rush, at, spot, false); const { x, z } = spot;
    const y = Math.max(this.y + target + over, this.cameraFloor(at, x, z, dt) + 1.3), shake = ((0.010 * run * run + this.pull * 0.02) * (1 - 0.85 * fast) + this.jolt * 0.35) * (s.grounded ? 1 : 0.4), n = (k: number) => Math.sin(clock * (31 + k * 7.3)) * Math.sin(clock * (17 + k * 5.1) + k);
    const was = this.cam.position.y; this.cam.position.set(x + n(1) * shake * 3, y + n(2) * shake * 3, z + n(3) * shake * 3);
    this.inside = rush ? shelter(rush, at, this.cam.position, true) : !this.aboveIce && indoors(this.w, this.cam.position);
    if (this.inside && this.roofFloor > -Infinity) {
      const down = was - CAMERA_DIVE_MPS * dt;
      if (this.cam.position.y < down) this.cam.position.y = down;
      else this.roofFloor = -Infinity;
    }
    this.cam.up.set(0, 1, 0);
    if (covered) {
      const eye = this.cam.position;
      eye.x = Math.min(9.8, eye.x);
      eye.z = clamp(eye.z, -.8, 2.4);
      eye.y = clamp(eye.y, this.w.cabinY + 2.7, this.w.cabinY + 3.65);
      this.inside = true;
      this.cam.lookAt(at.x, at.y + 2, at.z);
    } else {
      const room = clearView(this.w, at, target, this.cam.position);
      this.cam.lookAt(at.x + Math.sin(a) * ahead * room, lerp(at.y, this.y + rise, room) + target, at.z - Math.cos(a) * ahead * room);
    }
    this.cam.rotateZ(this.roll + n(4) * shake * 0.4);
    this.fov += (58 + run * 17 + this.pull * 15 - this.fov) * damp(4, dt); frame(this.cam, this.fov, aspect); return clamp((run - 0.45) * 0.75 + this.pull * 0.55, 0, 1.3);
  }
}
/** Behind somebody who flies. It takes over from the usual camera on the way up and gives it back on the way down, stays out of the loops and leans a little into the turns. */
export class Sky {
  /** Metres further back than usual. */ boom = 0;
  private k = 0; private yaw = 0; private pitch = 0; private roll = 0; private wide = 0; private from = new THREE.Vector3(); private look = new THREE.Quaternion();
  constructor(readonly cam: THREE.PerspectiveCamera, private w: World) {}
  update(at: { x: number; y: number; z: number }, yaw: number, f: Flight | null, dt: number, aspect: number, back: boolean, gaze: { yaw: number; pitch: number }) {
    if (!this.k) { if (!f) return; this.yaw = yaw; this.pitch = this.roll = this.wide = 0; } this.k = clamp(this.k + (f ? dt : -dt) / 0.8, 0, 1); if (!this.k) return;
    const { cam } = this, rush = f?.rush ?? 0, s = smooth(0, 1, this.k), fov = cam.fov; this.from.copy(cam.position); this.look.copy(cam.quaternion);
    this.yaw += wrapAngle(yaw - this.yaw) * damp(5, dt); this.pitch += ((f?.pitch ?? 0) * 0.62 - this.pitch) * damp(4, dt); this.roll += ((f?.bank ?? 0) * 0.38 - this.roll) * damp(4, dt); this.wide += (rush + (f?.boost ? 0.35 : 0) - this.wide) * damp(3, dt);
    /* A loop: stay outside it, stand back and look up at the rider. */ const out = (f?.out ?? 0) * 0.45, high = (f?.over ?? 0) * 0.45, x = at.x - Math.sin(yaw) * out, y = at.y + 1.6 - high, z = at.z + Math.cos(yaw) * out, a = this.yaw + (back ? Math.PI : gaze.yaw), up = back ? 0 : this.pitch + gaze.pitch, [away, over] = tilt(-9.5 - this.boom - this.wide * 2.5 - Math.abs(high) * 0.8, 2.9, up), [ahead, rise] = tilt(14, 0.6, up);
    cam.position.set(x + Math.sin(a) * away, y + over, z - Math.cos(a) * away); cam.position.y = Math.max(cam.position.y, ground(this.w, cam.position.x, cam.position.z, at.y) + 1.3); cam.up.set(0, 1, 0); cam.lookAt(x + Math.sin(a) * ahead, y + rise + high * 0.7, z - Math.cos(a) * ahead); cam.rotateZ(-this.roll);
    cam.position.lerpVectors(this.from, cam.position, s); cam.quaternion.slerpQuaternions(this.look, cam.quaternion.clone(), s);
    if (clearView(this.w, at, 1.6, cam.position) < 1) cam.lookAt(at.x, at.y + 1.6, at.z);
    frame(cam, lerp(fov, 62 + this.wide * 20, s), aspect);
  }
}
/** Vertical field of view, held back on very wide panes so a stacked split screen does not turn into a fish eye. */
export function frame(cam: THREE.PerspectiveCamera, fov: number, aspect: number) { const t = Math.tan((fov * Math.PI) / 360), cap = Math.tan((116 * Math.PI) / 360) / aspect; cam.fov = (Math.atan(Math.min(t, cap)) * 360) / Math.PI; cam.aspect = aspect; cam.updateProjectionMatrix(); }
