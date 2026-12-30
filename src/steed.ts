import * as THREE from "three";
import { Build } from "./build";
import { person, seatBase, STANDING } from "./figure";
import type { Fx } from "./fx";
import { plastic, shared } from "./light";
import { shape } from "./rig";
import type { Look } from "./rider";
import { speedOf, type Sled } from "./sim";
import { clamp, damp } from "./util";
import { height, type World } from "./world";

/** The horses that race in place of the sleds run on rainbows. Seven colours of brick, from the outside in. */
export const RAINBOW = [0xff2d3f, 0xff8a1f, 0xffd91f, 0x37d64c, 0x1fc4e8, 0x3f62ff, 0xb44dff];
const SIZE = 1.15, HIP = 1.56, KNEE = 0.76, SEAT = seatBase(2.5 * SIZE) / SIZE, shiny = plastic({ roughness: 0.3 });
/** Mane and tail: they glow, and they stream back from where they grow. How far a brick swings depends on how far out it sits. */
function flowing() { const m = new THREE.MeshBasicMaterial({ vertexColors: true }); m.color.setScalar(1.5); m.onBeforeCompile = s => { s.uniforms.clock = shared.clock; s.vertexShader = `uniform float clock;\n${s.vertexShader}`.replace("#include <begin_vertex>", "vec3 transformed = position; float out_ = max(0., position.z); transformed.y += sin(position.z*2.1-clock*11.+position.x*3.)*.13*out_; transformed.x += sin(position.z*1.5-clock*7.+position.y*2.)*.1*out_;"); }; return m; }
const FLOW = flowing(), HOOF = new THREE.MeshBasicMaterial({ color: 0xffffff }), WING = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.86, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }); WING.forceSinglePass = true; WING.color.setScalar(0.62); export { WING };
/** The light in the hooves runs through the colours. Once a frame, for all of them. */
export function glow(clock: number) { HOOF.color.setHSL((clock * 0.35) % 1, 1, 0.6).multiplyScalar(2.4); }

const mix = (a: number, b: number, k: number) => new THREE.Color(a).lerp(new THREE.Color(b), k).getHex();
function barrel(coat: number, trim: number) {
  const b = new Build(), low = mix(coat, 0x000000, 0.22), lit = mix(coat, 0xffffff, 0.16), hide = 0x4a2d1c, gold = 0xe0b040;
  b.box(0, 1.42, 0.12, 0.86, 0.9, 1.9, coat).box(0, 1.34, 0.12, 0.7, 0.1, 1.7, low).box(0, 1.46, -0.86, 0.92, 0.94, 0.62, coat).box(0, 1.6, -1.2, 0.66, 0.66, 0.14, lit).box(0, 1.5, 1.04, 0.96, 0.98, 0.78, coat).box(0, 2.48, 1.04, 0.62, 0.08, 0.6, lit);
  for (const s of [-1, 1]) b.box(s * 0.45, 1.36, 1.02, 0.12, 0.78, 0.62, lit).box(s * 0.44, 1.42, -0.84, 0.1, 0.66, 0.5, lit).box(s * 0.47, 1.5, 0.12, 0.06, 0.84, 1.2, trim).box(s * 0.49, 1.5, 0.12, 0.06, 0.1, 1.24, gold).box(s * 0.53, 1.02, 0, 0.07, 0.72, 0.1, hide).box(s * 0.56, 0.96, -0.02, 0.24, 0.08, 0.32, gold);
  return b.box(0, 2.32, 0.12, 0.98, 0.07, 1.24, trim).box(0, 2.38, 0.12, 0.6, 0.12, 0.82, hide, true).box(0, 2.4, -0.32, 0.24, 0.28, 0.14, gold).box(0, 2.42, 0.56, 0.56, 0.24, 0.12, hide).geometry();
}
/** From the withers forward, turning about (0, 2.1, -0.95). */
function neck(coat: number, trim: number) {
  const b = new Build(), lit = mix(coat, 0xffffff, 0.16), dark = mix(coat, 0x000000, 0.5), eye = 0x111318; b.bar([0, -0.18, 0.14], [0, 0.96, -0.74], 0.46, 0.78, coat).bar([0, 0.62, -0.5], [0, 1.02, -0.86], 0.42, 0.62, coat).box(0, 0.72, -1.06, 0.5, 0.56, 0.62, coat).box(0, 0.64, -1.5, 0.4, 0.42, 0.52, coat).box(0, 0.6, -1.8, 0.42, 0.36, 0.2, dark).box(0, 1.08, -1.34, 0.16, 0.1, 0.8, 0xf4f6fa);
  for (const s of [-1, 1]) b.box(s * 0.16, 1.28, -0.84, 0.13, 0.3, 0.12, lit).box(s * 0.256, 0.98, -1.16, 0.03, 0.15, 0.14, eye).box(s * 0.27, 1.06, -1.19, 0.02, 0.05, 0.05, 0xffffff).box(s * 0.22, 0.66, -1.42, 0.05, 0.12, 0.6, trim).box(s * 0.13, 0.72, -1.905, 0.08, 0.1, 0.02, eye);
  return b.box(0, 1.02, -1.18, 0.54, 0.1, 0.12, trim).geometry();
}
/** Seven streamers from the crest of the neck. The bricks get smaller and further apart towards the ends. */
function mane() { const b = new Build(); for (let k = 0; k < 7; k++) { const u = k / 6; for (let i = 0; i < 4; i++) { const s = 0.27 - i * 0.035; b.box(((k * 3) % 7 - 3) * 0.03, 1.16 - u * 0.98 + i * 0.025, -0.62 + u * 0.72 + i * 0.255, 0.17, s, 0.27 - i * 0.012, RAINBOW[k]); } } return b.box(0, 1.24, -0.98, 0.2, 0.2, 0.36, RAINBOW[0]).geometry(); }
/** Seven streamers, side by side, from the dock. */
function tail() { const b = new Build(); for (let k = 0; k < 7; k++) for (let i = 0; i < 9; i++) { const s = 0.2 - Math.max(0, i - 5) * 0.035, wide = 0.05 + Math.min(i, 4) * 0.024; b.box((k - 3) * wide, -Math.abs(k - 3) * 0.02 - ((k * 5 + i) % 3) * 0.03, 0.08 + i * 0.29, s * 0.8, s, 0.3, RAINBOW[k]); } return b.geometry(); }
const upper = (coat: number) => { const c = mix(coat, 0x000000, 0.08); return new Build().box(0, -0.86, 0, 0.3, 1.02, 0.36, c).box(0, -0.9, 0, 0.26, 0.2, 0.28, mix(coat, 0x000000, 0.3)).geometry(); };
const lower = (coat: number) => new Build().box(0, -0.5, 0, 0.22, 0.54, 0.24, mix(coat, 0x000000, 0.3)).box(0, -0.62, 0, 0.27, 0.24, 0.29, 0xf4f6fa).geometry();
const hoof = () => new Build().box(0, -0.79, -0.03, 0.31, 0.18, 0.36, 0xffffff).geometry();
/** One wing of light, reaching out along x: three rows of feathers. */
export function wing() { const b = new Build(); for (let row = 0; row < 3; row++) for (let i = 0; i < 9 - row; i++) { const x = 0.25 + i * 0.36, long = (1.9 - row * 0.5) * (0.55 + 0.6 * Math.sin((i + 1.5) * 0.3)); b.box(x, 0.02 * row + i * 0.035, 0.12 + long / 2 + i * 0.07, 0.31, 0.05, long, RAINBOW[(i + row * 2) % 7]); } return b.geometry(); }

const LEGS: readonly [boolean, number, number][] = [[false, -1, 0], [false, 1, 0.55], [true, -1, 3], [true, 1, 3.75]];
const SM = new THREE.Matrix4(), SK = new THREE.Matrix4(), SR = new THREE.Matrix4(), ST = new THREE.Matrix4(), SP = new THREE.Vector3(), SQ = new THREE.Quaternion(), SS = new THREE.Vector3(), SE = new THREE.Euler(), LEG_BOUND = new THREE.Sphere(new THREE.Vector3(0, 1.5, 0), 4.2);

/** A horse of bricks and its rider, standing at 0 and facing -z. */
export class Steed {
  readonly group = new THREE.Group(); readonly rider: THREE.Mesh; private body = new THREE.Group(); private head = new THREE.Group(); private brush: THREE.Mesh; private upper: THREE.InstancedMesh; private lower: THREE.InstancedMesh; private hooves: THREE.InstancedMesh; private wings: THREE.InstancedMesh; private stride = 0; private go = 0; private fly = 0; private span = 0; private dust = 0;
  constructor(coat: number, trim: number, look: Look) {
    const part = (k: string, make: () => THREE.BufferGeometry, m: THREE.Material, to: THREE.Object3D, solid = true) => { const o = new THREE.Mesh(shape(k, make), m); o.castShadow = solid; to.add(o); return o; }, dye = `${coat} ${trim}`;
    const inst = (k: string, make: () => THREE.BufferGeometry, m: THREE.Material, n: number, solid = true) => { const o = new THREE.InstancedMesh(shape(k, make), m, n); o.castShadow = solid; o.boundingSphere = LEG_BOUND; this.body.add(o); return o; };
    part(`barrel ${dye}`, () => barrel(coat, trim), shiny, this.body); this.head.position.set(0, 2.1, -0.95); this.body.add(this.head); part(`neck ${dye}`, () => neck(coat, trim), shiny, this.head); part("mane", mane, FLOW, this.head, false); this.brush = part("tail", tail, FLOW, this.body, false); this.brush.position.set(0, 2.32, 1.4);
    this.rider = part(`ride ${JSON.stringify(look)}`, () => person(look, "ride"), shiny, this.body); this.rider.scale.setScalar(STANDING / SIZE); this.rider.position.set(0, SEAT, 0.12);
    this.upper = inst(`upper ${coat}`, () => upper(coat), shiny, 4); this.lower = inst(`lower ${coat}`, () => lower(coat), shiny, 4); this.hooves = inst("hoof", hoof, HOOF, 4, false);
    this.wings = inst("wing", wing, WING, 2, false); this.wings.visible = false; this.wings.renderOrder = 6;
    this.group.add(this.body); this.group.scale.setScalar(SIZE); this.pose(0);
  }
  /** `go`: 0 standing, 1 flat out. `fly`: 0 on the ground, 1 in the air. */
  private pose(clock: number) {
    const { go, fly, stride, span } = this, run = Math.min(1, go * 2.2) * (1 - fly), reach = 0.3 + 0.75 * go;
    this.body.position.y = Math.sin(stride + 0.4) * 0.17 * run + 0.1 * fly; this.body.rotation.x = Math.cos(stride + 0.4) * 0.075 * run + 0.06 * fly;
    // The hind pair and the front pair swing against each other: gathered under the belly, then stretched out flat. In the air they stay stretched.
    for (let i = 0; i < 4; i++) {
      const [front, side, at] = LEGS[i], a = stride + at;
      const hx = Math.sin(a) * reach * run + (front ? 1.05 : -0.95) * fly;
      const kx = -Math.max(0, Math.cos(a)) * 1.5 * run - (front ? 0.75 : 0.35) * fly;
      SM.makeRotationX(hx).setPosition(side * 0.3, HIP, front ? -0.9 : 1.06);
      this.upper.setMatrixAt(i, SM);
      SK.copy(SM).multiply(ST.makeTranslation(0, -KNEE, 0)).multiply(SR.makeRotationX(kx));
      this.lower.setMatrixAt(i, SK); this.hooves.setMatrixAt(i, SK);
    }
    this.upper.instanceMatrix.needsUpdate = this.lower.instanceMatrix.needsUpdate = this.hooves.instanceMatrix.needsUpdate = true;
    this.head.rotation.x = -0.62 * go + Math.sin(stride + 1.5) * 0.09 * run + Math.sin(clock * 0.9) * 0.035 * (1 - run); this.brush.rotation.x = 1.15 * (1 - Math.min(1, go * 2.5)) - 0.12 * fly; this.brush.rotation.y = Math.sin(clock * 1.3) * 0.12 * (1 - run);
    // Down over the neck like a jockey.
    this.rider.rotation.x = -0.4 * go; this.rider.position.y = SEAT + 0.1 * go;
    const showWings = span > 0.02; this.wings.visible = showWings;
    if (showWings) {
      const flap = 0.42 + Math.sin(clock * (fly > 0.5 ? 9 : 15)) * 0.3;
      for (let i = 0; i < 2; i++) { const s = i ? 1 : -1; SM.compose(SP.set(s * 0.42, 2.2, -0.5), SQ.setFromEuler(SE.set(0, s * 0.1, s * flap, "XYZ")), SS.set(s * span, span, span)); this.wings.setMatrixAt(i, SM); }
      this.wings.instanceMatrix.needsUpdate = true;
    }
  }
  sync(s: Sled, at: THREE.Vector3, yaw: number, dt: number, clock: number, w: World, fx?: Fx) {
    if (dt <= 0) return this.pose(clock); const v = s.parked && !s.throttle ? 0 : speedOf(s), air = !s.grounded && s.air > 0.12; this.go += (clamp(v / 62, 0, 1) - this.go) * damp(5, dt); this.fly += ((air ? 1 : 0) - this.fly) * damp(9, dt); this.span += ((s.dead > 0 || s.buried ? 0 : air || s.mode === 2 ? 1 : 0) - this.span) * damp(air || s.mode === 2 ? 8 : 4, dt);
    // Three bounds a second at the very most. At full speed each one covers thirty metres, so it looks like flying and not like a sewing machine.
    if (v > 0.6) this.stride += dt * (5 + 13 * this.go) * (s.vx * Math.sin(yaw) - s.vz * Math.cos(yaw) < 0 ? -1 : 1); this.pose(clock);
    if (!fx || s.dead > 0 || s.parked && !v || v < 5) return; this.dust = Math.min(12, this.dust + dt * (12 + 21 * this.go) * (s.mode === 2 ? 2.2 : s.mode || s.pad > 0 ? 1.6 : 1));
    const x = Math.sin(yaw), z = -Math.cos(yaw), r = () => Math.random() - 0.5; while (this.dust > 1) { this.dust--; const low = Math.random() < 0.55, back = low ? r() * 3 : 1.6 + Math.random() * 1.5, side = r() * (low ? 1.4 : 1.1); fx.puff(at.x - x * back - z * side, (low ? Math.max(at.y, height(w, at.x, at.z)) + 0.3 : at.y + 1.6 + Math.random() * 1.6), at.z - z * back + x * side, s.vx * 0.45 + r() * 9, 0.8 + Math.random() * 4, s.vz * 0.45 + r() * 9, 0.14 + Math.random() * 0.24, 0.6 + Math.random() * 0.9, 3 + Math.random() * 0.99, 1); }
  }
}
/** A cloud of fairy dust: what a horse turns into for a moment instead of breaking. */
export function sparkle(fx: Fx, x: number, y: number, z: number, n: number, power: number, vx = 0, vz = 0) { for (let k = 0; k < n; k++) { const a = Math.random() * 6.3, up = Math.random(), out = power * (0.3 + 0.7 * Math.random()); fx.puff(x, y + 1.4, z, vx + Math.cos(a) * out, (up - 0.2) * power, vz + Math.sin(a) * out, 0.3 + Math.random() * 0.45, 0.9 + Math.random() * 1.1, 3 + (k / n) * 0.99, 1); } }

/** The rainbow a horse leaves: seven rows of bricks of light that come apart as they fade. It hangs in the air where the horse jumped. */
export class Rainbow {
  readonly mesh: THREE.Mesh; private n = 0; private last = new THREE.Vector3(1e9); private side = [0, 0]; private far = 0; private lastPower = 0; private at: THREE.BufferAttribute; private info: THREE.BufferAttribute; private dir: THREE.BufferAttribute; private head = { value: 0 };
  constructor(private w: World, private cap = 200) {
    const g = new THREE.BufferGeometry(), idx: number[] = [], make = (k: string, n: number, v = 0) => { const a = new THREE.BufferAttribute(new Float32Array(cap * 4 * n).fill(v), n); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); return a; }; for (let i = 0; i < cap; i++) idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 1, i * 4 + 3, i * 4 + 2); this.at = make("position", 3); this.info = make("info", 4, -99); this.dir = make("dir", 2); g.setIndex(idx);
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { clock: shared.clock, night: shared.night, head: this.head },
      vertexShader: "attribute vec4 info; attribute vec2 dir; uniform float clock, head; varying vec4 v; void main(){ float age = clock-info.x, back = head-info.y, w = mix(.1,1.45,smoothstep(0.,7.,back))*(.55+.45*info.w); v = vec4(info.z,info.y,age,info.w); if(age > 2.45){ gl_Position = vec4(2.,2.,2.,1.);return;} vec3 p = position; p.xz += dir*info.z*w; p.y += sin(info.y*.16-clock*4.)*.32*smoothstep(3.,16.,back)+info.z*sin(info.y*.09)*.35; gl_Position = projectionMatrix*modelViewMatrix*vec4(p,1.); }",
      fragmentShader: "uniform float clock, night; varying vec4 v; float h(vec2 p){ return fract(sin(dot(p,vec2(41.3,289.1)))*43758.5); } void main(){ float t = (v.x*.5+.5)*7., row = clamp(floor(t),0.,6.), f = fract(t), l = v.y/1.6+row*.5; vec2 cell = vec2(row,floor(l)); float r = h(cell), life = 1.5+v.w*.7; if(v.z<0.||v.z>life||v.w<.02||r<smoothstep(life*.35,life,v.z)) discard; vec3 c = row<1. ? vec3(1.,.05,.09) : row<2. ? vec3(1.,.28,.02) : row<3. ? vec3(1.,.72,.03) : row<4. ? vec3(.07,.75,.12) : row<5. ? vec3(.03,.6,.95) : row<6. ? vec3(.08,.16,1.) : vec3(.55,.1,1.); float gap = smoothstep(0.,.08,f)*smoothstep(1.,.92,f)*smoothstep(0.,.06,fract(l))*smoothstep(1.,.94,fract(l)), wink = pow(max(0.,sin(clock*(3.+r*6.)+r*40.)),18.); gl_FragColor = vec4(c*(1.05+.75*v.w)*(.72+.28*gap)+wink*1.6,(.5+.42*v.w)*(1.-.35*night)*smoothstep(life,life*.5,v.z)); }" })); this.mesh.frustumCulled = false; this.mesh.renderOrder = 3; this.mesh.visible = false;
  }
  dispose() { this.mesh.geometry.dispose(); (this.mesh.material as THREE.Material).dispose(); }
  add(x: number, y: number, z: number, rx: number, rz: number, clock: number, _down: boolean, power = 0) {
    y = Math.max(y, height(this.w, x, z)) + 1.05; const d = Math.hypot(x - this.last.x, z - this.last.z, y - this.last.y); if (d < 1) return; const jump = d > 12 || power <= 0.02, o = this.n * 4, /* A leap across the map must not count: the graphics card cannot tell metres apart at a billion. */ far = this.far + (d > 12 ? 0 : d);
    if (!jump) { for (let k = 0; k < 4; k++) { const now = k > 1, s = k % 2 ? 1 : -1, [px, py, pz] = now ? [x, y, z] : this.last, [a, b] = now ? [rx, rz] : this.side; this.at.setXYZ(o + k, px, py, pz); this.dir.setXY(o + k, a, b); this.info.setXYZW(o + k, clock, now ? far : this.far, s, now ? power : this.lastPower); } this.n = (this.n + 1) % this.cap; this.mesh.visible = true;
      this.at.addUpdateRange(o*3,12); this.dir.addUpdateRange(o*2,8); this.info.addUpdateRange(o*4,16);
      this.at.needsUpdate = this.dir.needsUpdate = this.info.needsUpdate = true;
    }
    this.last.set(x, y, z); this.side[0]=rx; this.side[1]=rz; this.far = this.head.value = far; this.lastPower = power;
  }
}
