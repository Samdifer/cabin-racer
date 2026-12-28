import * as THREE from "three";
import { Build } from "./build";
import { Host } from "./folk";
import { glowMat, house, sign } from "./props";
import { Lodge } from "./lodge";
import { plastic } from "./light";
import { MILL_GAS } from "./real";
import { LORETTA } from "./rider";
import type { Circle } from "./sim";
import { nearest, STEP, type Track } from "./track";
import { SLO, TOWNS } from "./valley";
import { height, type World } from "./world";

/** How many metres a full tank lasts, below which share of it somebody speaks up, and what Tom Collins's spare can holds. */
export const RANGE = 16000, LOW = 0.25, SPARE = 0.3;
const HARD = 1.6, WAIT = 6, FILL = 5, MILE = 1609, /** How close the gas must be for an arrow. */ NEAR = 8000;
export type GasNews = "low" | "out" | "full";
/** The gas in one sled, 0 to 1. It never strands anybody: an empty tank gets a splash from Tom Collins after a few seconds. */
export class Tank {
  left = 0.6; /** The pump is running. */ filling = false; private dry = 0; private told = false;
  get empty() { return this.left === 0; }
  /** `way` metres further on, `hard` on the boost, and whether the sled stands at the pump. Says each thing once. */
  step(dt: number, way: number, hard: boolean, pump: boolean): GasNews | null {
    if (pump && (this.filling || this.left < 0.95)) { this.dry = 0; this.told = false; this.left = Math.min(1, this.left + dt / FILL); this.filling = this.left < 1; return this.filling ? null : "full"; }
    this.filling = false; if (this.left > 0) { this.left = Math.max(0, this.left - (way * (hard ? HARD : 1)) / RANGE); if (this.left >= LOW || this.told) return null; this.told = true; return "low"; }
    this.dry += dt; if (this.dry < WAIT) return null; this.dry = 0; this.left = SPARE; return "out";
  }
}

export interface Post { x: number; z: number; /** Which way the trail runs here. */ tx: number; tz: number; text: string; sub: string; twoSided?: boolean }
const miles = (m: number) => `${(m / MILE).toFixed(1)} MI`;
/** Signs along the trail for whoever rides it forward: every so often what comes next, and an arrow wherever another lane gets to the gas much sooner. */
export function signposts(t: Track): Post[] {
  const wrap = (i: number) => (i + t.n) % t.n, gas = nearest(t, SLO.pumps[0], -SLO.pumps[1]), left = (i: number, to = gas) => wrap(to - i) * STEP, towns = TOWNS.map(([name, [x, n]]) => ({ name, at: nearest(t, x, -n) })), out: Post[] = [];
  const put = (i: number, text: string, sub: string) => { const side = t.half[i] + 6.5, x = t.x[i] - t.tz[i] * side, z = t.z[i] + t.tx[i] * side, k = nearest(t, x, z); if (Math.hypot(t.x[k] - x, t.z[k] - z) < t.half[k] + 2 || out.some(p => Math.hypot(p.x - x, p.z - z) < 60)) return false; out.push({ x, z, tx: t.tx[i], tz: t.tz[i], text, sub }); return true; };
  if (t.open) {
    const last=t.gates.at(-1)!, circuit=t.length>15000, single=t.length<8000;
    const clark=nearest(t,4852,8611);
    for (let i=128;i<last-100;i+=single ? 615 : 1250) {
      const nearGas=i<gas && gas-i>100;
      const label=nearGas ? "SLO" : circuit ? "THE QUAY" : "SLO";
      const to=nearGas ? gas : last;
      const road=single && i>335 ? "LAKE TRAIL" : i<330 ? "THE QUAY" : !circuit || i<gas || i>clark ? "CR 62" : "CR 129";
      put(i,label+"   "+miles((to-i)*STEP),road+"   ·   STEAMBOAT LAKE");
    }
    put(last-90,circuit ? "BOB & DODY’S" : "SLO   ·   GAS","FINISH AHEAD");
    const west = (x: number, z: number, bearing: number, text: string, sub: string, twoSided = false) => {
      const a = bearing * Math.PI / 180;
      out.push({ x, z, tx: Math.sin(a), tz: -Math.cos(a), text, sub, twoSided });
    };
    west(-1413,-206,3,"«  SAND MOUNTAIN","FOREST ROAD 42  ·  TREE FORK");
    west(-2176,-232,251,"TREE FORK","FOLLOW THE HAIRPIN  ·  SAND MOUNTAIN");
    west(-2581,-23,181,"TREE FORK","BLUE MARKERS  ·  THREE TREES");
    west(-2697,144,219,"SAND MOUNTAIN","MILL CREEK GAS  ·  0.8 MI");
    west(-3857,246,293,"«  GAS   ·   SAND  »","ASPEN BOWL LEFT  ·  RIDGE RIGHT");
    west(-5975,3358,63,"SAND MOUNTAIN","SUMMIT  ·  10,853 FT",true);
    return out;
  }
  let was = -999;
  for (let i = 0; i < t.n; i += 6) {
    let to = -1, near = 26; for (let j = 0; j < t.n; j += 6) { const gap = Math.abs(i - j); if (Math.min(gap, t.n - gap) < 200 || left(j) > Math.min(NEAR, left(i) - 1500)) continue; const d = Math.hypot(t.x[i] - t.x[j], t.z[i] - t.z[j]); if (d < near) { near = d; to = j; } }
    if (to < 0) continue; if (i - was > 100) { const right = t.tx[i] * t.tz[to] - t.tz[i] * t.tx[to] > 0, text = `SLO  ·  GAS  ${miles(left(to))}`; for (let back = 25; back < 60; back += 5) if (put(wrap(i - back), right ? `${text}  »` : `«  ${text}`, "TURN HERE  ·  STEAMBOAT LAKE OUTPOST")) break; } was = i;
  }
  for (let i = 1200; i < t.n - 300; i += 1500) { const [a, b] = towns.map(p => ({ ...p, far: left(i, p.at) })).filter(p => p.far > 500).sort((p, q) => p.far - q.far); for (let k = i; k < i + 200; k += 10) if (put(k, `${a.name}  ${miles(left(k, a.at))}`, `${b.name}  ${miles(left(k, b.at))}`)) break; }
  return out;
}

const GREEN = 0x1f6b4a, CREAM = 0xf3ead6, STEEL = 0x7d848e, DARK = 0x4a3526;
const BRICK = 0xa8442f, BRICKS = [0xb9553c, 0x96392a, 0xc4684a], RED = 0xc4161f, SNOW = 0xf4f8ff, TIN = 0xabbcd1;
const SHOP = -14, COUNTER = 3;
function workshop(h: Host, w: World) {
  const px = h.group.position.x, pz = h.group.position.z, y = height(w, px + SHOP, pz + 1) - h.y, b = new Build().at(SHOP, y, 0), glow = new Build().at(SHOP, y, 0);
  b.box(0, -2, -0.8, 9, 2.1, 5.8, STEEL); for (let i = 0; i < 8; i++) {
    const up = 0.1 + i * 0.42, odd = i % 2; b.box(0, up, -0.8, 8.4, 0.42, 5.2, BRICK);
    for (let k = 0; k < 7; k++) b.box(-3.6 + k * 1.2 - odd * 0.3 + 0.15, up + 0.03, 1.8, 1.1, 0.36, 0.08, BRICKS[(k + i * 2) % 3]);
    for (const x of [-4.2, 4.2]) b.box(x, up, 1.72, odd ? 0.5 : 0.7, 0.4, 0.4, CREAM);
  }
  b.at(SHOP, y, -0.8).gable(3.46, 9.4, 6.4, 1.7, GREEN).box(0, 5.04, 0, 9.5, 0.24, 0.9, SNOW, true).at(SHOP, y, 0);
  b.box(-2, 0.1, 1.84, 3.3, 2.9, 0.1, 0x20262f); for (let i = 0; i < 3; i++) b.box(-2, 2.35 + i * 0.22, 1.94, 3.1, 0.2, 0.12, i % 2 ? CREAM : TIN);
  b.box(-2, 1.1, 1.92, 2.8, 1.15, 0.06, 0xd9a765); for (const [i, x] of [-3.1, -2.65, -2.2].entries()) b.bar([x, 1.3, 1.99], [x, 2, 1.99], 0.09, 0.06, TIN).box(x, 1.95, 1.99, 0.26 - i * 0.03, 0.18, 0.08, TIN);
  b.bar([-1.6, 1.25, 1.99], [-1.6, 1.95, 1.99], 0.08, 0.06, 0xf28417).box(-1.6, 1.9, 1.99, 0.46, 0.2, 0.12, DARK).bar([-1, 1.3, 1.99], [-1, 1.65, 1.99], 0.14, 0.08, RED).bar([-1, 1.65, 1.99], [-1, 2.05, 1.99], 0.05, 0.05, TIN);
  b.box(-2, 0.1, 2.3, 2.9, 0.75, 0.7, DARK).box(-2, 0.85, 2.3, 3.1, 0.12, 0.8, 0x96502f).box(-2.7, 0.97, 2.35, 0.9, 0.36, 0.45, RED, true).box(-1.2, 0.97, 2.3, 0.6, 0.45, 0.5, STEEL, true);
  for (let i = 0; i < 3; i++) b.round(-4.95, -0.5 + i * 0.32, 1, 0.56, 0.56, 0.3, 12, i % 2 ? 0x2b3038 : 0x1b1d22);
  glow.box(2.1, 1.35, 1.88, 2.9, 1.25, 0.08, 0xffffff).box(-2, 2.2, 2.02, 2.4, 0.1, 0.12, 0xffffff);
  b.box(2.1, 0.1, 2.25, 3.2, 1.05, 0.7, 0x96502f).box(2.1, 1.15, 2.3, 3.5, 0.14, 0.95, CREAM); for (let i = 0; i < 6; i++) b.bar([0.6 + i * 0.6, 3.1, 1.85], [0.6 + i * 0.6, 2.7, 3.05], 0.6, 0.08, i % 2 ? SNOW : RED);
  for (const x of [1, 1.5, 3.1]) b.round(x, 1.29, 2.4, 0.15, 0.18, 0.32, 8, x === 1.5 ? SNOW : RED).round(x, 1.6, 2.4, 0.13, 0.13, 0.03, 8, 0x5a2d18);
  b.bar([-3.1, 5.2, -0.8], [-1.5, 7, -0.8], 0.42, 0.36, TIN).bar([-1.5, 7, -0.8], [-1.6, 7.7, -0.8], 0.34, 0.36, TIN).bar([-1.5, 7, -0.8], [-0.8, 7, -0.8], 0.34, 0.36, TIN).round(-3.2, 4.95, -0.8, 0.5, 0.5, 0.45, 8, TIN);
  b.at(SHOP + 2.3, y + 5.1, -0.8).round(0, 0, 0, 0.9, 1.05, 1.8, 14, RED).round(0, 0.65, 0, 1.03, 1.07, 0.4, 14, SNOW).round(0, 1.8, 0, 1.12, 1.12, 0.16, 14, SNOW).round(0, 1.96, 0, 0.92, 0.92, 0.04, 14, 0x5a2d18)
    .box(1.3, 0.35, 0, 0.6, 0.28, 0.36, RED).box(1.52, 0.35, 0, 0.28, 1.15, 0.36, RED).box(1.3, 1.25, 0, 0.6, 0.28, 0.36, RED).box(-0.3, 1.98, 0.25, 0.42, 0.3, 0.42, SNOW, true).box(0.35, 1.98, -0.15, 0.42, 0.3, 0.42, SNOW, true);
  b.at(SHOP, y, 0); for (const x of [-2.2, 2.2]) b.box(x, 3.42, 2.6, 4.3, 0.96, 0.14, DARK);
  h.add(b, glow, 2.2); h.board("MECHANIC", "ENGINE TUNE  ·  10,000 PTS", "#c4161f", SHOP - 2.2, y + 3.9, 2.69, 4.1); h.board("HOT CHOCOLATE", "100 PTS A CUP", "#5a2d18", SHOP + 2.2, y + 3.9, 2.69, 4.1);
  for (let x = -3; x <= 3; x += 1.5) for (const [z, r] of [[-2.1, 1.3], [0.5, 1.3], ...(x ? [[1.9, 0.85]] : [])]) h.solids.push({ ...h.out(SHOP + x, z), r, top: h.y + y + 5 });
}
/** The Steamboat Lake Outpost: two pumps under a roof with Loretta beside them, the lodge behind, and the signs that lead there. */
export class Outpost extends Host {
  readonly lodge?: Lodge;
  readonly root = new THREE.Group(); readonly shop: { x: number; z: number }; readonly mug: { x: number; y: number; z: number };
  constructor(w: World, signs: Post[]) {
    super(w, { x: SLO.pumps[0], z: -SLO.pumps[1] }, LORETTA, h => {
      const b = new Build(), glow = new Build(); for (const x of [-6, 6]) for (const z of [-3, 3]) { b.box(x, -0.8, z, 0.6, 5.4, 0.6, CREAM); h.solid(x, z, 0.5); }
      b.box(0, 4.6, 0, 14, 0.9, 8.4, GREEN).box(0, 5.5, 0, 13.6, 0.35, 8, 0xf4f8ff, true).box(0, 4.4, 0, 14.2, 0.2, 8.6, CREAM);
      for (const x of [-3.6, 3.6]) { b.box(x, -0.4, 0, 2, 0.7, 3, STEEL).box(x, 0.3, 0, 1.1, 2.3, 0.9, 0xc4161f).box(x, 2.6, 0, 1.2, 0.3, 1, CREAM, true).box(x, 0.9, 0.55, 0.3, 0.7, 0.2, 0x1b1d22).bar([x, 1.4, 0.6], [x + 0.7, 0.8, 0.7], 0.1, 0.1, 0x1b1d22).bar([x + 0.7, 0.8, 0.7], [x + 0.6, 2.3, 0.3], 0.1, 0.1, 0x1b1d22); glow.box(x, 1.7, 0.47, 0.75, 0.5, 0.06, 0xffffff); h.solid(x, 0, 1.1); }
      if (w.level.route) for (const x of [-3.6, 3.6]) {
        for (const s of [-1,1]) b.box(x + s * 1.08, .25, 0, .2, 3.1, .92, RED);
        b.box(x, 3.3, 0, 2.36, .35, .92, RED).box(x, 3.65, 0, 2.36, .14, 1, SNOW);
      }
      glow.box(-3.2, 4.32, 0, 3, 0.1, 0.5, 0xffffff).box(3.2, 4.32, 0, 3, 0.1, 0.5, 0xffffff); h.add(b, glow, 2.4); h.board("SLO", "STEAMBOAT LAKE OUTPOST  ·  GAS", "#1f6b4a", 0, 6.9, 4.1, 9.6); h.board("GAS", "PULL UP AND STOP", "#c4161f", 0, 5.05, 4.32, 4.6);
      const legs = new Build(); for (const x of [-4, 4]) legs.box(x, 5.4, 3.9, 0.3, 2.4, 0.3, DARK); h.add(legs); workshop(h, w);
    }, 0);
    this.shop = this.out(SHOP, COUNTER); this.mug = { ...this.out(SHOP + 2.3, -0.8), y: height(w, this.group.position.x + SHOP, this.group.position.z + 1) + 7.3 };
    this.root.add(this.group);
    if (w.level.route) {
      this.millCreek();
      this.lodge = new Lodge(w);
      this.root.add(this.lodge.group);
    } else this.fantasyLodge(w);
    const wood = new Build();
    for (const p of signs) {
      const yaw = Math.atan2(-p.tx, -p.tz), y = Math.max(...[-5, -2.5, 0, 2.5, 5].flatMap(s => [0, 5].map(f => height(w, p.x + Math.cos(yaw) * s + Math.sin(yaw) * f, p.z - Math.sin(yaw) * s + Math.cos(yaw) * f)))), /* A snowbank must not hide it. */ face = new THREE.Mesh(new THREE.PlaneGeometry(10, 2), new THREE.MeshStandardMaterial({ map: sign(p.text, p.sub, "#1f4a38", "#fff6e0", 640, 128), roughness: 0.5 })); wood.at(p.x, y, p.z, yaw).box(-3.6, -7.5, 0, 0.4, 11, 0.4, DARK).box(3.6, -7.5, 0, 0.4, 11, 0.4, DARK).box(0, 1.4, 0.12, 10.4, 2.3, 0.2, DARK).box(0, 3.7, 0.1, 10.5, 0.25, 0.6, 0xf4f8ff);
      face.position.set(p.x + Math.sin(yaw) * 0.25, y + 2.55, p.z + Math.cos(yaw) * 0.25); face.rotation.y = yaw; this.root.add(face);
      if (p.twoSided) {
        const back = face.clone();
        back.rotation.y += Math.PI;
        back.position.set(p.x - Math.sin(yaw) * .25, y + 2.55, p.z - Math.cos(yaw) * .25);
        this.root.add(back);
        for (const side of [-1, 1]) {
          const dx = side * 4.85;
          wood.box(dx,1.4,0,.19,4.6,.19,DARK)
            .box(dx+.93,4.45,0,1.9,1.3,.1,RED)
            .box(dx+.93,4.91,0,1.92,.32,.12,CREAM);
        }
      }
      for (const s of [-3.6, 3.6]) this.solids.push({ x: p.x + Math.cos(yaw) * s, z: p.z - Math.sin(yaw) * s, r: 0.3 });
    }
    const posts = new THREE.Mesh(wood.geometry(), plastic()); posts.castShadow = true; this.root.add(posts);
  }
  private millCreek() {
    const { x, z } = MILL_GAS, y = height(this.w, x, z);
    const b = new Build().at(x, y, z), lights = new Build().at(x,y,z);
    for (const side of [-1,1]) {
      const dx = side * 3.8;
      b.box(dx,-1,.7,.55,5.6,.55,DARK).box(dx,.05,.7,.72,.65,.72,STEEL);
      b.bar([dx,3,.7],[dx*.68,4.4,.7],.28,.28,DARK);
      this.solids.push({ x: x+dx, z: z+.7, r: .45 });
    }
    b.box(0,4.4,0,9.6,.55,5,GREEN).box(0,4.95,0,9.8,.28,5.2,SNOW,true);
    b.box(0,-.55,0,2.6,.75,1.8,STEEL).box(0,.2,0,1.65,2.35,1.15,RED)
      .box(0,2.55,0,1.8,.3,1.25,CREAM).box(0,2.85,0,1.8,.18,1.25,RED);
    b.bar([.8,2.2,0],[1.35,1.1,0],.14,.14,DARK).bar([1.35,1.1,0],[1.14,1.85,-.4],.14,.14,DARK);
    this.solids.push({ x, z, r: 1.2 });
    const face = new THREE.MeshBasicMaterial({ map: sign("MILL CREEK  ·  GAS", "STOP TO REFILL", "#a31920", "#fff6e0", 640, 128) });
    for (const s of [-1,1]) {
      lights.box(0,1.58,s*.59,1.22,.68,.05,0xffffff).box(0,4.28,s*1.1,4,.13,.38,0xffffff);
      const panel = new THREE.Mesh(new THREE.PlaneGeometry(8.5,1.7), face);
      panel.position.set(x,y+4.05,z+s*2.55);
      panel.rotation.y = s < 0 ? Math.PI : 0;
      this.root.add(panel);
    }
    const body = new THREE.Mesh(b.geometry(), plastic());
    body.castShadow = body.receiveShadow = true;
    this.root.add(body, new THREE.Mesh(lights.geometry(), glowMat(0xffd79a, 1.5)));
  }
  private fantasyLodge(w: World) {
    const [lx, ln, turn] = SLO.lodge, lodge = new THREE.Group(), b = new Build(), glow = new Build(), a = (-turn * Math.PI) / 180; house(b, 36, 11, 0x2c5a46, 0x8a5a34); lodge.position.set(lx, height(w, lx, -ln) - 0.2, -ln); lodge.rotation.y = a;
    b.box(0, 0, 7.6, 30, 0.5, 4.4, DARK, true); for (let x = -14; x <= 14; x += 7) b.box(x, 0.5, 9.4, 0.4, 3.3, 0.4, DARK); b.box(0, 3.8, 7.8, 30.6, 0.3, 4.6, 0x2c5a46).box(0, 4.1, 7.8, 30.4, 0.25, 4.4, 0xf4f8ff);
    for (let x = -12; x <= 14; x += 4.4) for (const s of [-1, 1]) glow.box(x, 1.7, s * 5.52, 2.1, 1.5, 0.14, 0xffffff); for (let x = -15; x <= 15; x += 1.5) glow.box(x, 3.62, 10.05, 0.16, 0.2, 0.16, 0xffffff);
    const walls = new THREE.Mesh(b.geometry(), plastic()), board = new THREE.Mesh(new THREE.PlaneGeometry(12, 2.25), new THREE.MeshStandardMaterial({ map: sign("THE OUTPOST", "STOVE  ·  COFFEE  ·  SLEDS", "#4a3526", "#fff6e0"), roughness: 0.5 })); walls.castShadow = walls.receiveShadow = true; board.position.set(0, 5.4, 10.12); lodge.add(walls, new THREE.Mesh(glow.geometry(), glowMat(0xffa63d, 1.8)), board);
    /* The ridge, and the porch roof in front of it. */ const at = (x: number, z: number, up: number): Circle => ({ x: lx + x * Math.cos(a) + z * Math.sin(a), z: -ln - x * Math.sin(a) + z * Math.cos(a), r: 5.8, top: lodge.position.y + up }); for (let x = -14; x <= 14; x += 4) this.solids.push(at(x, 0, 10), at(x, 4.4, 4.4));
    this.root.add(lodge);
  }
  counter(p: { x: number; z: number }) { return Math.hypot(p.x - this.shop.x, p.z - this.shop.z); }
  /** Close enough to the pumps for the hose. */
  reaches(p: { x: number; z: number }) {
    return Math.hypot(p.x - this.group.position.x, p.z - this.group.position.z) < 9.5 ||
      (!!this.w.level.route && Math.hypot(p.x - MILL_GAS.x, p.z - MILL_GAS.z) < 9.5);
  }
  nearestGas({ x, z }: { x: number; z: number }) {
    if (this.w.level.route && Math.hypot(x-MILL_GAS.x,z-MILL_GAS.z) < Math.hypot(x-this.x,z-this.z))
      return { station: "mill" as const, ...MILL_GAS, y: height(this.w,MILL_GAS.x,MILL_GAS.z) + 6, text: "Gas at Mill Creek", close: 20 };
    return { station: "slo" as const, x: this.x, z: this.z, y: this.y + 6, text: "Gas at SLO", close: 30 };
  }
}
