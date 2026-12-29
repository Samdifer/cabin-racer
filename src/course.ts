import { around } from "./spots";
import { lerp } from "./util";
import { height, type World } from "./world";

/** Gold: fly through it. Blue: flings you on. Swing: moves from side to side. The last one is the finish. */
export type RingKind = "gold" | "blue" | "swing" | "finish";
export interface Ring { x: number; y: number; z: number; /** Which way you fly through it, as a unit vector. */ nx: number; ny: number; nz: number; r: number; kind: RingKind; /** Metres flown since the start. */ at: number }
export interface Course { rings: Ring[]; long: number }
type Gate = [east:number, north:number, height:number, kind?:RingKind, radius?:number];
const SWAY = 20;
const FANTASY: Gate[] = [
  [-230,75,24,"gold",20], [-430,165,28], [-620,280,28,"gold",14], [-880,330,30,"blue",18],
  [-1330,470,26,"gold",20], [-1640,660,24,"swing",18], [-1850,880,34], [-1985,1120,34,"gold",14],
  [-1930,1390,20,"blue",20], [-1690,1600,22], [-1470,1700,24,"gold",14], [-1290,1610,27,"gold",14],
  [-1090,1690,24,"gold",14], [-620,1560,14,"blue",18], [-60,1240,13,"gold",20], [140,1330,12,"gold",13],
  [320,1230,12,"gold",13], [500,1340,12,"gold",13], [540,1590,14], [330,1880,14,"swing",18],
  [310,2170,28], [480,2480,58,"gold",20], [680,2790,46], [860,3070,28,"blue",20],
  [1010,3480,22,"gold",18], [1230,3700,24], [1500,3810,24,"swing",18], [1770,3800,20],
  [1930,3620,23,"blue",20], [1860,3390,22,"gold",13], [1745,3190,20,"gold",18], [1810,2890,24,"gold",22],
  [1990,2560,20], [2230,2430,20,"blue",20], [2780,2270,24,"gold",20], [3060,2170,28,"swing",18],
  [3320,2020,28], [3470,1840,24,"gold",14], [3480,1610,20,"gold",14], [3370,1130,24,"blue",20],
  [3340,690,30], [3190,420,26,"gold",18], [2960,280,18], [2760,390,16],
  [2630,560,24], [2450,700,16,"blue",20], [1880,790,12,"gold",20], [1690,690,12,"gold",13],
  [1510,790,12,"gold",13], [1320,660,14,"swing",18], [1080,350,34], [640,130,34,"blue",20],
  [80,42,28,"finish",24],
];
const SUMMIT: Gate[] = [
  [-8,-300,43,"gold",22], [230,-430,26], [480,-330,26,"gold",14], [720,-170,26,"blue",20],
  [1210,60,28,"gold",20], [1480,280,26], [1700,500,14,"blue",18], [2230,680,12,"gold",20],
  [2480,700,14], [2680,590,24], [2850,400,26], [3030,400,18],
  [3190,580,28,"swing",18], [3260,1000,26,"blue",20], [3400,1530,26,"gold",20], [3470,1800,26,"gold",14],
  [3400,2110,26], [3330,2560,28,"blue",20], [3350,3080,30,"gold",20], [3200,3400,24,"swing",18],
  [3085,3650,16,"gold",14], [3110,3840,18,"blue",18], [3300,4080,20], [3540,4320,24,"gold",18],
  [3820,4640,24,"blue",18], [3850,4930,30,"gold",14], [3740,5190,40], [3880,5340,50,"blue",20],
  [4140,5590,50,"gold",20], [4380,5830,50,"swing",18], [4400,6100,50,"blue",20], [4180,6330,40],
  [3913,6412,18,"gold",20], [3650,6330,24,"gold",22], [3380,6150,30,"blue",20], [3000,5870,26,"gold",20],
  [2790,5620,24,"swing",18], [2590,5400,24,"gold",14], [2330,5230,26,"gold",18], [2300,4860,30,"blue",20],
  [2270,4350,24,"gold",20], [2310,4110,24,"gold",14], [2210,3900,24,"gold",14], [2280,3680,24],
  [2100,3180,26,"blue",20], [1960,2820,28,"gold",18], [1640,2600,26], [1280,2380,14,"gold",18],
  [1180,2060,12,"blue",20], [1080,1520,12,"gold",20], [900,1400,12,"gold",13], [900,1200,12,"gold",13],
  [700,1090,12,"gold",13], [560,820,13,"swing",18], [320,520,26,"blue",18], [60,130,34,"finish",24],
];

export const NEAR = 250;
const SPARE = 10;
const treetop = (w: World, x: number, z: number, r: number) =>
  around(w,x,z,r).reduce((top,k) => Math.max(top, w.trees.y[k]+w.trees.size[k]*12), -Infinity);
export function layRings(w: World): Course {
  const gates = w.level.route ? SUMMIT : FANTASY;
  const t = w.track, grid = t.open ? t.gates[0] : 0;
  const start = {x:t.x[grid], y:t.y[grid]+10, z:t.z[grid]};
  const rings: Ring[] = gates.map(([x,north,up,kind="gold",r=16],k) => {
    const from = gates[k-1] ?? [start.x,-start.z], to = gates[k+1] ?? gates[k];
    const dx = to[0]-from[0], dz = from[1]-to[1], length = Math.hypot(dx,dz);
    let floor = -Infinity;
    for (let d = -30; d <= 30; d+=6) {
      floor = Math.max(floor, height(w,x+d*dx/length,-north+d*dz/length));
    }
    return {x, z:-north, y:floor+up, kind, r, nx:0, ny:0, nz:0, at:0};
  });
  for (let k = 1; k < rings.length; k++) {
    const a = rings[k-1], b = rings[k];
    const count = Math.ceil(Math.hypot(a.x-b.x,a.z-b.z)/10);
    for (let j = 1; j < count; j++) {
      const f = j/count, x = lerp(a.x,b.x,f), z = lerp(a.z,b.z,f);
      const clear = around(w,x,z,12).length ? 22 : 9;
      const swing = SWAY * ((a.kind === "swing" ? 1-f : 0) + (b.kind === "swing" ? f : 0));
      const crown = w.level.route ? treetop(w,x,z,17+swing) + SPARE : -Infinity;
      const need = Math.max(height(w,x,z) + clear, crown) - lerp(a.y,b.y,f);
      if (need <= 0) continue;
      const raise = need / (f*f + (1-f)**2);
      a.y += raise * (1-f);
      b.y += raise * f;
    }
  }
  if (w.level.route) rings.forEach((r,k) => {
    const from = rings[k-1] ?? start, to = rings[k+1] ?? r;
    const dx = to.x-from.x, dz = to.z-from.z, length = Math.hypot(dx,dz);
    const slope = (to.y-from.y)/length, swing = r.kind === "swing" ? SWAY : 0;
    for (let d = -40; d <= 0; d+=5) for (let s = -swing; s <= swing; s+=5) {
      const x = r.x+(d*dx-s*dz)/length, z = r.z+(d*dz+s*dx)/length;
      r.y = Math.max(r.y, treetop(w,x,z,13) + SPARE - d*slope);
    }
  });
  let at = 0, prev = start;
  rings.forEach((r,k) => {
    at += Math.hypot(r.x-prev.x,r.y-prev.y,r.z-prev.z);
    r.at = at;
    const next = rings[k+1] ?? r;
    const dx = next.x-prev.x, dy = next.y-prev.y, dz = next.z-prev.z;
    const d = Math.hypot(dx,dy,dz);
    r.nx = dx/d; r.ny = dy/d; r.nz = dz/d;
    prev = r;
  });
  return { rings, long: at };
}
/** Metres a ring has swung to its right at this time. */
export const sway = (r: Ring, time: number) => (r.kind === "swing" ? Math.sin(time * 0.8 + r.at) * SWAY : 0);
/** Where its middle is. */
export function middle(r: Ring, time: number) { const s = sway(r, time), d = Math.hypot(r.nx, r.nz); return { x: r.x - (r.nz / d) * s, y: r.y, z: r.z + (r.nx / d) * s }; }
interface Spot { x: number; y: number; z: number }
/** Did the way from `a` to `b` go through the ring, past it, or neither? */
export function through(r: Ring, a: Spot, b: Spot, time: number): "in" | "missed" | null {
  const m = middle(r, time), side = (p: Spot) => (p.x - m.x) * r.nx + (p.y - m.y) * r.ny + (p.z - m.z) * r.nz, from = side(a), to = side(b); if (from >= 0 || to < 0) return null;
  const t = from / (from - to), off = Math.hypot(lerp(a.x, b.x, t) - m.x, lerp(a.y, b.y, t) - m.y, lerp(a.z, b.z, t) - m.z); return off < r.r + 1 ? "in" : off < NEAR ? "missed" : null;
}
