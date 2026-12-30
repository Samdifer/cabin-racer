import * as THREE from "three";
import { Build } from "./build";
import { person, STANDING } from "./figure";
import type { Fx } from "./fx";
import { plastic, shared } from "./light";
import { glowMat } from "./props";
import { DRIVER, type Look } from "./rider";
import type { Circle, Input } from "./sim";
import { REACH } from "./slide";
import { nearest, STEP } from "./track";
import { clamp, damp, wrapAngle } from "./util";
import { edge, height, key, type World } from "./world";

/** Metres per second, how far in from the right edge of the trail it drives, its radius, and how much fresh corduroy it leaves behind. */
const PACE = 8, IN = 3.5, R = 2.7, FRESH = 150;
/** Nobody sees it from further off than this, so it may go on beyond an avalanche path. */
const UNSEEN = 380;
const RED = 0xc4161f, DARK = 0x1b1d22, STEEL = 0x8b929b, CLEATS = 28, ROW = 1.5, WIDE = 5.2, ACROSS = 6, GM = new THREE.Matrix4();
/** With a player at the levers: top speed forwards and back, how fast she turns on the spot, and how close to her you climb in. */
const FAST = 12, BACK = 5, SPIN = 0.9, CLOSE = 5;
/** Room kept round the cabin, the houses and a tree trunk; from her middle to a belt; and to the tiller. */
const CABIN = 15, HOUSE = 7.2, TRUNK = 0.7, TREAD = 1.9, TAIL = 5;
type Spot = { x: number; z: number };
/** One row of corduroy: where, which way is right, and whether the tiller was down. */
type Mark = Spot & { rx: number; rz: number; on: boolean };

/** Kitty, the snow cat. The real one was a red PistenBully that groomed the trails at Steamboat Lake. She goes round the lap on the right-hand edge, over the jumps too. */
export class Groomer {
  readonly group = new THREE.Group(); readonly at = new THREE.Vector3(); yaw = 0; along = 0; /** Where rivals must not steer: wider than she is, because they slide wide in a bend. */ readonly hazard = { along: 0, side: 0, r: 6 }; readonly solids: Circle[] = [{ x: 0, z: 0, r: -9 }, { x: 0, z: 0, r: -9 }];
  onHorn: () => void = () => {}; /** Stands still: somebody is in the way, or snow may come down ahead. */ waiting = false;
  /** The player at the levers; null while her own driver has them, or nobody. */ driver: number | null = null; /** Standing with nobody aboard, until somebody boards or a reset. */ parked = false; /** Metres per second, below 0 backwards. */ speed = 0; bladeDown = true; tillerDown = true; /** How much of her speed the snow ahead leaves a player, 0 to 1. */ speedFactor = 1; /** Whoever sits in the cab. */ readonly seat: THREE.Mesh;
  private turn = 0; private held = { toss: true, drift: true }; /** 0 on the snow, 1 all the way up. */ private lift = { blade: 0, tiller: 0 }; private marks: Mark[] = []; private blade = new THREE.Mesh(blade(), plastic()); private pile = new THREE.Mesh(pile(), plastic()); private tiller = new THREE.Mesh(tiller(), plastic());
  /** Her own driver, asked to get out, and the seconds left to walk. */ private out = new THREE.Mesh(person(DRIVER, "stand"), plastic()); private stroll = 0;
  private body = new THREE.Group(); private belts: THREE.InstancedMesh; private beacon = glowMat(0xff8a1a, 3); private work = glowMat(0xfff0d0, 2); private cord: THREE.Mesh; /** Left and right belt. */ private rolled = [0, 0]; private fresh = 0; private hush = 0; private dust = 0; private laid = -1e9;
  /** `path` is where an avalanche can come down, as an index of the trail. */
  constructor(private w: World, private path: number | null) {
    const solid = new THREE.Mesh(shape(), plastic()), driver = new THREE.Mesh(person(DRIVER, "ride"), plastic()), glass = new THREE.Mesh(panes(), new THREE.MeshStandardMaterial({ flatShading: true, color: 0x9fc4d8, transparent: true, opacity: 0.24, roughness: 0.1, depthWrite: false })); driver.position.set(0, 3.28, -0.8); driver.scale.setScalar(STANDING);
    const lights = new Build(); for (const x of [-1.6, -0.6, 0.6, 1.6]) lights.box(x, 6.15, -2.35, 0.6, 0.34, 0.2, 0xffffff); for (const x of [-1.5, 1.5]) lights.box(x, 3.9, 3.86, 0.5, 0.34, 0.14, 0xffffff).box(x, 2.3, -3.02, 0.6, 0.4, 0.14, 0xffffff); const top = new Build().round(1.4, 6.35, 0.2, 0.34, 0.26, 0.55, 8, 0xffffff);
    this.belts = new THREE.InstancedMesh(new THREE.BoxGeometry(1.62, 0.16, 0.2), plastic({ color: STEEL }), CLEATS * 2); this.belts.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.8, 0), 5);
    this.seat = driver; this.blade.position.set(0, 1, -2.9); this.tiller.position.set(0, 1.2, 3); this.out.scale.setScalar(STANDING); this.body.add(solid, driver, glass, this.blade, this.pile, this.tiller, new THREE.Mesh(lights.geometry(), this.work), new THREE.Mesh(top.geometry(), this.beacon), this.belts); for (const m of [solid, driver, this.belts, this.blade, this.pile, this.tiller, this.out]) m.castShadow = m.receiveShadow = true;
    const g = new THREE.BufferGeometry(), idx: number[] = [], rows = Math.ceil(FRESH / ROW), row = ACROSS + 1; for (let i = 0; i < rows; i++) for (let k = 0; k < ACROSS; k++) { const o = i * row + k; idx.push(o, o + 1, o + row, o + 1, o + row + 1, o + row); }
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array((rows + 1) * row * 3), 3)); g.setAttribute("lay", new THREE.BufferAttribute(new Float32Array((rows + 1) * row * 2), 2)); g.setIndex(idx);
    this.cord = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, uniforms: { night: shared.night }, vertexShader: "attribute vec2 lay; varying vec2 v; void main(){ v = lay; vec3 p = position; p.y += distance(p,cameraPosition)*.0035; /* as the ribbon it lies on */ gl_Position = projectionMatrix*viewMatrix*vec4(p,1.); }", fragmentShader: "uniform float night; varying vec2 v; void main(){ float c = v.x*2.4, sharp = 1.-smoothstep(.25,.7,fwidth(c)), rib = smoothstep(.35,.65,abs(fract(c)-.5)*2.), edge = 1.-smoothstep(2.35,2.6,abs(v.x)); gl_FragColor = vec4(mix(vec3(.30,.42,.68),vec3(.02,.04,.12),night), mix(.2,rib*.5,sharp)*edge*v.y); }" })); this.cord.frustumCulled = false; this.cord.renderOrder = 1;
    this.group.add(this.body, this.cord, this.out); this.reset(false);
  }
  /** `near` puts it a little way ahead of the start line, for free ride. */
  reset(on: boolean, near = false) {
    if (!this.seat.visible || this.driver !== null) this.dress(DRIVER);
    this.driver = null; this.speedFactor = 1; this.parked = this.out.visible = false; this.speed = this.turn = this.stroll = this.lift.blade = this.lift.tiller = 0; this.bladeDown = this.tillerDown = this.seat.visible = true;
    const long = this.w.track.length, past = this.path === null ? 0 : this.path * STEP + REACH + 16; this.group.visible = on; for (const c of this.solids) c.r = on ? R : -9;
    this.along = near ? 130 : past || long * 0.46; /* where the field catches her on open trail, not just under a drop: hardly a rival hits her on any track */ this.fresh = near || !past ? FRESH : 4; this.waiting = false; this.hush = 0; this.laid = -1e9; this.settle(); this.roll();
  }
  /** A place on its way round, from any distance. */
  private spot(d: number) {
    const t = this.w.track, f = t.open ? clamp(d/STEP,0,t.n-1) : ((d / STEP) % t.n + t.n) % t.n, i = Math.floor(f), j = (i + 1) % t.n, k = f - i, one = (n: number) => { const side = t.half[n] - IN; return [t.x[n] - t.tz[n] * side, t.z[n] + t.tx[n] * side]; }, [ax, az] = one(i), [bx, bz] = one(j); return { x: ax + (bx - ax) * k, z: az + (bz - az) * k };
  }
  /** Stands it on the snow, tipped the way the ground is. */
  private settle() {
    const a = this.spot(this.along + 4), b = this.spot(this.along - 4), p = this.spot(this.along), l = Math.hypot(a.x - b.x, a.z - b.z) || 1, t = this.w.track, i = Math.floor(this.along / STEP) % t.n; this.stand(p, (a.x - b.x) / l, (a.z - b.z) / l, a, b); this.hazard.along = this.along % t.length; this.hazard.side = t.half[i] - IN;
  }
  /** At `p`, facing (fx, fz), with `a` under her nose and `b` under her tail. */
  private stand(p: Spot, fx: number, fz: number, a: Spot, b: Spot) {
    const h = (q: Spot, s = 0) => height(this.w, q.x - fz * s, q.z + fx * s), ha = h(a), hb = h(b);
    this.yaw = Math.atan2(fx, -fz); this.at.set(p.x, Math.max((ha + hb) / 2, h(p) - 0.35), p.z); this.body.position.copy(this.at); this.body.rotation.set(Math.atan2(ha - hb, 8), -this.yaw, -Math.atan2(h(p, 2) - h(p, -2), 4), "YXZ");
    [2.6, -2.6].forEach((d, i) => Object.assign(this.solids[i], { x: p.x + fx * d, z: p.z + fz * d, top: this.at.y + 4.6 }));
  }
  /** Somebody is aboard: a player, or her own driver. */
  get occupied() { return !this.parked; }
  dress(look: Look) {
    this.seat.geometry.dispose();
    this.seat.geometry = person(look, "ride");
  }
  near(x: number, z: number) { return this.group.visible && this.solids.some(c => Math.hypot(c.x - x, c.z - z) < CLOSE); }
  canBoard(x: number, z: number) { return !this.occupied && this.near(x, z); }
  /** Player `i` takes the levers, if she is free and (x, z) is next to her. */
  board(i: number, x: number, z: number) {
    if (!this.canBoard(x, z)) return false; this.driver = i; this.parked = false; this.held = { toss: true, drift: true }; this.seat.visible = true; return true;
  }
  /** The trail driver steps down. Human drivers choose when to hand over. */
  ask(x: number, z: number) {
    if (this.driver !== null || !this.occupied || !this.near(x, z)) return false;
    if (this.driver === null) { this.groom(); const w = this.yaw - Math.PI / 2; this.out.position.set(this.at.x + Math.sin(w) * 3.6, this.at.y, this.at.z - Math.cos(w) * 3.6); this.out.rotation.y = -w; this.out.visible = true; this.stroll = 3; }
    this.free(); return true;
  }
  /** She stays where she is. */
  exit() { if (this.driver !== null) this.free(); }
  private free() { this.driver = null; this.parked = true; this.waiting = this.seat.visible = false; this.speed = this.turn = 0; }
  place(x: number, z: number, yaw: number) {
    const ux = Math.sin(yaw), uz = -Math.cos(yaw); this.free(); this.speedFactor = 1; this.stroll = 0; this.out.visible = false; this.bladeDown = this.tillerDown = true;
    this.marks.length = 0; this.cord.visible = false;
    this.stand({ x, z }, ux, uz, { x: x + ux * 4, z: z + uz * 4 }, { x: x - ux * 4, z: z - uz * 4 });
  }
  /** How deep she would stand in something at `p`. `push` moves `p` out of it. */
  private crowd(p: Spot, yaw: number, all: readonly Circle[], push: boolean) {
    const T = this.w.trees, sx = Math.sin(yaw) * 2.6, sz = -Math.cos(yaw) * 2.6; let deep = 0;
    for (const d of [1, -1]) {
      const off = (x: number, z: number, r: number) => { const dx = p.x + sx * d - x, dz = p.z + sz * d - z, l = Math.hypot(dx, dz), over = r + R - l; if (over <= 0) return; deep = Math.max(deep, over); if (push && l) { p.x += (dx / l) * over; p.z += (dz / l) * over; } };
      off(0, 0, CABIN); for (const h of this.w.houses) off(h.x, h.z, HOUSE); for (const c of all) if (c.r > 0 && !c.soft && !this.solids.includes(c) && this.at.y <= (c.top ?? 1e9)) off(c.x, c.z, c.r);
      const x = p.x + sx * d, z = p.z + sz * d; for (let a = -8; a <= 8; a += 8) for (let b = -8; b <= 8; b += 8) for (const k of this.w.grid.get(key(x + a, z + b)) ?? []) if (T.gone[k] <= T.now) off(T.x[k], T.z[k], TRUNK);
    }
    return deep;
  }
  /** One frame with a player at the levers, besides `update`. Throw works the blade, drift the tiller. */
  drive(dt: number, input: Input, obstacles: readonly Circle[], fx: Fx | null) {
    if (this.driver === null || dt <= 0) return; dt = Math.min(dt, 0.1);
    const toss = !!input.toss, drift = input.drift; if (toss && !this.held.toss) this.bladeDown = !this.bladeDown; if (drift && !this.held.drift) this.tillerDown = !this.tillerDown; this.held = { toss, drift };
    /* Too steep a wall stops her. */ const ask = input.brake > 0.05 ? -BACK * input.brake : FAST * input.throttle, rise = Math.tan(this.body.rotation.x) * Math.sign(ask), want = ask * clamp(2 - rise * 1.5, 0, 1) * (ask > 0 ? this.speedFactor : 1), rate = (!want || want * this.speed < 0 ? 9 : 4) * dt; this.speed += clamp(want - this.speed, -rate, rate);
    this.turn += (input.steer * SPIN * (1 - (0.3 * Math.abs(this.speed)) / FAST) * (this.speed < -1 ? -1 : 1) - this.turn) * damp(6, dt);
    const was = { x: this.at.x, z: this.at.z }; let yaw = wrapAngle(this.yaw + this.turn * dt), p: Spot = { x: was.x + Math.sin(yaw) * this.speed * dt, z: was.z - Math.cos(yaw) * this.speed * dt }, hit = false; const rim = edge(this.w, p.x, p.z); if (rim.past > 0) { p.x -= rim.x * rim.past; p.z -= rim.z * rim.past; hit = true; }
    for (let n = 0; n < 4 && this.crowd(p, yaw, obstacles, true) > 0; n++) hit = true;
    /* Wedged: stay put, unless this is a way out. */ if (hit && this.crowd(p, yaw, obstacles, false) > Math.max(0.05, this.crowd(was, this.yaw, obstacles, false))) { p = was; yaw = this.yaw; this.turn = 0; }
    const ux = Math.sin(yaw), uz = -Math.cos(yaw), go = (p.x - was.x) * ux + (p.z - was.z) * uz, swing = wrapAngle(yaw - this.yaw) * TREAD; if (hit) this.speed = clamp(go / dt, Math.min(0, this.speed), Math.max(0, this.speed));
    this.rolled[0] += go + swing; this.rolled[1] += go - swing; this.roll(); this.stand(p, ux, uz, { x: p.x + ux * 4, z: p.z + uz * 4 }, { x: p.x - ux * 4, z: p.z - uz * 4 });
    const t = this.w.track, i = nearest(t, p.x, p.z); this.along = this.hazard.along = i * STEP; this.hazard.side = -(p.x - t.x[i]) * t.tz[i] + (p.z - t.z[i]) * t.tx[i];
    this.till(); if (fx && this.speed > 1) this.powder(dt, fx);
  }
  /** Corduroy where the tiller really went. A break is two rows that do not show. */
  private till() {
    const m = this.marks, fx = Math.sin(this.yaw), fz = -Math.cos(this.yaw), now: Mark = { x: this.at.x - fx * TAIL, z: this.at.z - fz * TAIL, rx: -fz, rz: fx, on: true }, last = m[0] ?? { ...now, on: false }, gap = Math.hypot(now.x - last.x, now.z - last.z), end = { ...last, on: false };
    if (!this.tillerDown || this.speed < -0.1) { if (!last.on) return; m.unshift(end); }
    else if (this.speed < 0.1 || (last.on && gap < 0.4)) return;
    else if (!last.on || gap > 2) m.unshift(now, { ...now }, { ...now, on: false }, end);
    else if (Math.hypot(now.x - m[1].x, now.z - m[1].z) < ROW) m[0] = now; else m.unshift(now);
    m.length = Math.min(m.length, FRESH / ROW + 1); this.lay();
  }
  /** Lights, blade, tiller, and the driver walking off. */
  private tend(dt: number, clock: number) {
    const L = this.lift, k = damp(5, dt), o = this.out; L.blade += (+!this.bladeDown - L.blade) * k; L.tiller += (+!this.tillerDown - L.tiller) * k; this.blade.rotation.x = L.blade * 0.5; this.tiller.rotation.x = L.tiller * -0.45; this.pile.visible = L.blade < 0.15;
    if (this.stroll > 0) { this.stroll -= dt; o.position.x -= Math.sin(o.rotation.y) * dt * 1.6; o.position.z -= Math.cos(o.rotation.y) * dt * 1.6; o.position.y = height(this.w, o.position.x, o.position.z); }
    const dark = Math.max(shared.night.value as number, shared.storm.value as number); this.beacon.emissiveIntensity = Math.sin(clock * 7) > 0.2 ? 3 + dark * 6 : 0.3; this.work.emissiveIntensity = 0.8 + dark * 5;
  }
  /** `people` are the players, on their sleds or on foot; `still` is everything else that stands about and must not be run over. */
  update(dt: number, clock: number, people: (Spot & { speed: number })[], still: Spot[], fx: Fx | null) {
    if (!this.group.visible) return; this.tend(dt, clock); if (this.driver !== null || this.parked) return; const t = this.w.track, fw = { x: Math.sin(this.yaw), z: -Math.cos(this.yaw) }, rel = (q: Spot) => { const dx = q.x - this.at.x, dz = q.z - this.at.z; return { ahead: dx * fw.x + dz * fw.z, off: Math.abs(dx * fw.z - dz * fw.x) }; };
    if (t.open && (this.along>=t.length-80 || t.half[Math.round((this.along+35)/STEP)]<2)) {
      this.speed=0; this.parked=true; this.seat.visible=false; return;
    }
    const inWay = [...people.filter(p => p.speed < 4), ...still].some(q => { const { ahead, off } = rel(q); return ahead > 0 && ahead < 13 && off < 4.4; });
    const gap = this.path === null ? 1e9 : (((this.path * STEP - REACH - 14 - this.along) % t.length) + t.length) % t.length, closed = gap < 2; if (closed && people.every(p => Math.hypot(p.x - this.at.x, p.z - this.at.z) > UNSEEN)) { this.along += gap + REACH * 2 + 32; this.fresh = 4; }
    const was = this.waiting; this.waiting = inWay || (closed && this.fresh > 4); this.hush -= dt; const coming = people.some(p => { const { ahead, off } = rel(p); return ahead < -10 && ahead > -60 && off < 4.5 && p.speed > 18; }); if ((coming || (inWay && !was)) && this.hush <= 0) { this.hush = 9; this.onHorn(); }
    this.speed = this.waiting ? 0 : PACE; if (!this.waiting) { const go = PACE * dt; this.along = (this.along + go) % t.length; this.fresh = Math.min(FRESH, this.fresh + go); this.rolled[0] += go; this.rolled[1] += go; this.settle(); this.roll(); } if (Math.abs(this.along - this.laid) > 0.4) this.groom();
    if (fx && !this.waiting && people.some(p => Math.hypot(p.x - this.at.x, p.z - this.at.z) < 260)) this.powder(dt, fx);
  }
  private powder(dt: number, fx: Fx) {
    const fw = { x: Math.sin(this.yaw), z: -Math.cos(this.yaw) }; this.dust += dt * 26; while (this.dust > 1) { this.dust--; const front = Math.random() < 0.4, d = front ? 5.2 : -6, s = (Math.random() - 0.5) * 5.4; if (front ? this.bladeDown : this.tillerDown) fx.puff(this.at.x + fw.x * d - fw.z * s, this.at.y + 0.5, this.at.z + fw.z * d + fw.x * s, fw.x * (front ? 6 : -2), 1.5 + Math.random() * 2, fw.z * (front ? 6 : -2), 0.7, 0.9, 0, 0.4); }
  }
  /** The cleats run round the belts: along the ground, up, back over the wheels and down again. */
  private roll() {
    const m = GM, run = 5.4, r = 0.78, arc = Math.PI * r, loop = 2 * (run + arc); for (const s of [0, 1]) for (let i = 0; i < CLEATS; i++) { const d = ((((i / CLEATS) * loop + this.rolled[s]) % loop) + loop) % loop, a = d < run ? 0 : d < run + arc ? (d - run) / r : d < 2 * run + arc ? Math.PI : Math.PI + (d - 2 * run - arc) / r, z = d < run ? -run / 2 + d : d < run + arc ? run / 2 : d < 2 * run + arc ? run / 2 - (d - run - arc) : -run / 2; m.makeRotationX(-a).setPosition(0, r - Math.cos(a) * r + 0.02, z + Math.sin(a) * r); m.elements[12] = s ? TREAD : -TREAD; this.belts.setMatrixAt(i * 2 + s, m); } this.belts.instanceMatrix.needsUpdate = true;
  }
  /** Lays the fresh corduroy again, from the tiller back. */
  private groom() {
    this.laid = this.along; this.marks = Array.from({ length: FRESH / ROW + 1 }, (_, i) => { const back = TAIL + Math.min(i * ROW, this.fresh), a = this.spot(this.along - back), b = this.spot(this.along - back - 1), l = Math.hypot(a.x - b.x, a.z - b.z) || 1; return { ...a, rx: -(a.z - b.z) / l, rz: (a.x - b.x) / l, on: i * ROW <= this.fresh }; }); this.lay();
  }
  /** Draws the rows, newest first. */
  private lay() {
    this.cord.visible = true;
    const p = this.cord.geometry.getAttribute("position") as THREE.BufferAttribute, lay = this.cord.geometry.getAttribute("lay") as THREE.BufferAttribute, row = ACROSS + 1;
    for (let i = 0; i < p.count / row; i++) { const a = this.marks[Math.min(i, this.marks.length - 1)], here = a.on && i < this.marks.length ? clamp((FRESH - i * ROW) / 50, 0, 1) : 0; for (let k = 0; k <= ACROSS; k++) { const s = (k / ACROSS - 0.5) * WIDE, x = a.x + a.rx * s, z = a.z + a.rz * s; p.setXYZ(i * row + k, x, height(this.w, x, z) + 0.09, z); lay.setXY(i * row + k, s, here); } } p.needsUpdate = lay.needsUpdate = true;
  }
}
/** A flat round thing on its side, facing left and right. */
function wheel(b: Build, x: number, y: number, z: number, r: number, w: number, color: number, n = 10) { const pts: [number, number, number][] = [], ring = [...Array(n).keys()]; for (const s of [-1, 1]) for (const i of ring) { const a = (i / n) * Math.PI * 2; pts.push([x + (s * w) / 2, y + Math.sin(a) * r, z + Math.cos(a) * r]); } b.put(pts, [ring, ring.map(i => i + n).reverse(), ...ring.map(i => [i, i + n, ((i + 1) % n) + n, (i + 1) % n])], color); }
/** Her name in bricks, on both sides of the engine. */
const NAME = ["# # # ### ### # #", "# # #  #   #  # #", "##  #  #   #   # ", "# # #  #   #   # ", "# # #  #   #   # "];
/** Everything on her that does not move. Nose at -z, belts on the ground at 0. */
function shape() {
  const b = new Build(); for (const s of [-1, 1]) { NAME.forEach((line, y) => [...line].forEach((c, i) => { if (c === "#") b.box(s * 2.13, 3.5 - y * 0.2, 2.35 - s * (i - 8) * 0.15, 0.08, 0.2, 0.15, 0xffffff); })); b.box(s * 1.9, 0.12, 0, 1.4, 1.32, 5.4, DARK); for (const z of [-2.7, 2.7]) wheel(b, s * 1.9, 0.78, z, 0.66, 1.4, DARK); for (const z of [-2.7, -1.35, 0, 1.35, 2.7]) { wheel(b, s * 1.9, 0.72, z, 0.52, 1.56, STEEL); wheel(b, s * 1.9, 0.72, z, 0.2, 1.66, RED, 6); } b.box(s * 1.95, 1.72, 0.1, 1.9, 0.24, 6.4, RED, true); }
  b.box(0, 0.7, 0.1, 2.3, 1.3, 6.2, DARK).box(0, 1.96, 2.3, 4.2, 1.9, 2.9, RED, true).box(0, 2.1, 3.78, 3.4, 1.3, 0.1, DARK); for (let i = 0; i < 4; i++) b.box(0, 2.24 + i * 0.3, 3.84, 3.2, 0.12, 0.08, STEEL); b.box(-1.6, 3.86, 1.5, 0.4, 1.9, 0.4, STEEL).box(-1.6, 5.76, 1.56, 0.5, 0.2, 0.5, DARK).box(1.2, 3.86, 2.2, 1.3, 0.5, 1.3, DARK, true);
  b.box(0, 1.96, -1.05, 4.2, 0.3, 3.7, DARK).box(0, 2.0, -2.88, 4.2, 1.1, 0.2, RED).box(0, 2.26, 0.72, 4.2, 3.4, 0.2, RED); for (const s of [-1, 1]) { b.box(s * 2.02, 2.26, -1.05, 0.16, 0.85, 3.5, RED); for (const z of [-2.86, -0.9]) b.box(s * 2.0, 3.0, z, 0.22, 2.75, 0.22, DARK); b.bar([s * 2.3, 4.7, -2.7], [s * 2.9, 4.9, -2.9], 0.1, 0.1, DARK).box(s * 2.95, 4.1, -2.95, 0.4, 0.9, 0.14, DARK); }
  b.box(0, 5.65, -1.05, 4.6, 0.34, 4.1, RED, true).box(0, 6.1, -2.2, 4.2, 0.12, 0.2, DARK).box(1.4, 5.99, 0.2, 0.8, 0.36, 0.8, DARK).box(0, 2.5, 0.2, 1.5, 2.2, 0.3, DARK).box(0, 2.3, -0.4, 1.5, 0.35, 1.2, DARK).box(0, 2.26, -2.3, 2.6, 1.25, 0.6, DARK);
  return b.geometry();
}
function blade() {
  const b = new Build().at(0, -1, 2.9); for (const s of [-1, 1]) b.bar([s * 1.1, 1, -2.9], [s * 1.5, 0.8, -4.3], 0.3, 0.4, STEEL).bar([s * 2.75, 0.75, -4.45], [s * 3.3, 0.75, -5.1], 0.24, 1.5, RED);
  return b.box(0, 0.05, -4.45, 5.6, 1.45, 0.24, RED).box(0, 1.5, -4.4, 5.6, 0.14, 0.34, STEEL).geometry();
}
function pile() {
  const b = new Build(); for (const s of [-1, 1]) b.bar([s * 2.0, 0.05, -5.0], [s * 0.7, 0.1, -5.35], 0.5, 0.7, 0xf4f8ff);
  return b.box(0, 0, -4.9, 5.4, 0.5, 0.7, 0xf4f8ff).box(-1.2, 0.3, -4.8, 1.6, 0.6, 0.6, 0xe4edf9).box(1.5, 0.35, -4.8, 1.2, 0.5, 0.6, 0xe4edf9).geometry();
}
function tiller() {
  const b = new Build().at(0, -1.2, -3); for (const s of [-1, 1]) b.bar([s * 1.4, 1.2, 3], [s * 1.4, 0.8, 4.6], 0.3, 0.3, STEEL);
  return b.box(0, 0.35, 4.9, 5.4, 0.75, 0.9, DARK, true).box(0, 0.4, 5.38, 5.4, 0.3, 0.1, 0xf7bd42).box(0, 0.06, 5.75, 5.3, 0.22, 0.9, 0x2f343c).geometry();
}
const panes = () => { const b = new Build().box(0, 3.1, -2.86, 3.8, 2.55, 0.06, 0xffffff); for (const s of [-1, 1]) b.box(s * 2.02, 3.1, -1.05, 0.05, 2.55, 3.5, 0xffffff); return b.geometry(); };
