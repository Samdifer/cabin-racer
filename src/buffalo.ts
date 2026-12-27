import * as THREE from "three";
import { Build } from "./build";
import type { Level } from "./levels";
import { plastic } from "./light";
import { farHeight, height, type World } from "./world";
/** The real top of Hahns Peak on each piece of land, east and south of the cabin, from its survey position 40.8428 N, 106.9295 W. */
export const PEAK: Record<Level["survey"], [number, number]> = { real: [3916,-6415], world: [3916, -6415], park: [3628, -4156], hahns: [1706, -408], sand: [9346, -10115], valley: [3916, -6415] };
const WOOL = 0x4a2c1a, COAT = 0x7a4a2a, MANE = 0x2e1b12, HORN = 0xe9dcc0, HOOF = 0x15110f, SNOW = 0xeef2fa, ROCK = 0x8d93a6;
/** A bison ten high at the hump, facing -z, with the ground at 0. */
export function bison() {
  const b = new Build(); b.box(0, 2.9, 3.4, 3.5, 4.1, 3.4, COAT, true).box(0, 2.7, 0.6, 3.9, 5, 3, COAT, true).box(0, 2.2, -2.2, 4.5, 6.4, 3.4, WOOL, true).box(0, 8.6, -2, 3.2, 1, 2.6, WOOL).box(0, 9.6, -2, 2, 0.5, 1.6, WOOL, true);
  b.box(0, 2.5, -4.9, 3.1, 4.2, 2.4, MANE).box(0, 6.7, -4.6, 2.3, 0.6, 1.7, MANE, true).box(0, 2.1, -6.5, 1.9, 2, 1.1, WOOL).box(0, 0.6, -5.2, 1.3, 2, 1.2, MANE).bar([0, 6.2, 5], [0, 3.2, 5.8], 0.35, 0.35, WOOL).box(0, 2.3, 5.8, 0.7, 1.1, 0.6, MANE);
  for (const s of [-1, 1]) { b.bar([s * 1.4, 5.5, -4.8], [s * 2.6, 5.8, -4.9], 0.7, 0.7, HORN).bar([s * 2.5, 5.6, -4.9], [s * 2.3, 7.4, -5.2], 0.5, 0.5, HORN).box(s * 1.58, 4.6, -5.6, 0.1, 0.5, 0.5, 0xffffff).box(s * 1.64, 4.65, -5.7, 0.1, 0.3, 0.3, HOOF).box(s * 0.5, 2.7, -7.08, 0.4, 0.4, 0.1, HOOF);
    b.box(s * 1.35, 0, -2.3, 1.5, 2.6, 1.7, MANE).box(s * 1.15, 0, 3.9, 1.1, 3.4, 1.3, WOOL); }
  return b.geometry();
}
/** Glazed cab on the old masonry base, with a wraparound catwalk and outside stairs. */
function lookout() {
  const b = new Build(), timber = 0x714c34, rail = 0x373735, trim = 0xf5e5be;
  b.box(0,-14,0,6,18,6,0x80766c).box(0,4,0,9,.45,9,timber);
  b.box(0,4.45,0,6,1.3,6,0xbb9569).box(0,5.75,0,6,2.2,6,0x426372);
  for (let i = 0; i < 4; i++) {
    b.at(0,0,0,i*Math.PI/2);
    for (let j=-3; j<=3; j++) {
      b.box(j,5.7,3,.13,2.4,.18,trim);
      b.box(j*1.45,4.4,4.35,.09,1.25,.09,rail);
    }
    b.box(0,5.6,4.35,8.8,.1,.1,rail).box(0,7.9,3,6.2,.25,.24,timber);
  }
  b.at().box(0,8,0,7.8,.32,7.8,rail);
  for (let j=0;j<6;j++) b.box(0,8.32+j*.28,0,7.5-j*1.2,.28,7.5-j*1.2,j===0?rail:SNOW);
  for(let j=0;j<13;j++) b.box(5,.32*j,2.5-j*.42,1.3,.22,.55,timber);
  for(const x of [4.4,5.6]) b.bar([x,1.3,2.5],[x,5.5,-3],.12,.12,rail);
  return b.geometry();
}

/** Wind-scoured blocks fill the gaps between the survey samples under the hooves.
 * The bison keeps its old viewing angle at one third the former linear scale. */
export function buffalo(w: World) {
  const [x,z] = PEAK[w.level.survey], far = Math.hypot(x,z), a = Math.atan2(x,z);
  const real = w.level.id === "real";
  const scale = real ? .36 : (70 + far * .05) / 30, h = real ? height(w,x,z) : farHeight(w,x,z) + 12 * w.level.exag;
  const summit = new THREE.Group(), m = new THREE.Mesh(bison(),plastic());
  m.position.set(x,h,z); m.rotation.y = a + 1.05; m.scale.setScalar(scale); m.name = "buffalo";
  if (real) {
    const hut = new THREE.Mesh(lookout(),plastic());
    hut.position.set(x-8,h,z-3); hut.name = "Hahns Peak lookout"; hut.rotation.y = .7;
    m.position.x += 5; m.position.z -= 4;
    summit.add(hut, m);
    return summit;
  }
  const rocks = new Build(), step = scale * .85;
  for (let i=-10; i<=10; i++) for (let j=-12; j<=12; j++) {
    const v = Math.sin(41*i+37*j)*.5+.5, r = Math.hypot(i/4,j/6);
    if (r > 1.88 + v*.35) continue;
    const drop = Math.max(0,r-.94)*(3+v*2.2), snow = r<.95 || v<.38;
    const top = -drop*step;
    rocks.box(i*step,top-16*step,j*step,step,16*step,step,v>.72?0x776655:v>.45?0xa39888:ROCK);
    if (snow) rocks.box(i*step,top-.01,j*step,step,.12*step,step,SNOW);
  }
  const cap = new THREE.Mesh(rocks.geometry(),plastic()); cap.position.copy(m.position); cap.rotation.y = m.rotation.y;
  const hut = new THREE.Mesh(lookout(),plastic()), d = 6*scale+11;
  hut.name = "Hahns Peak lookout";
  hut.position.set(x+Math.cos(a)*d,h-.65*scale,z-Math.sin(a)*d);
  hut.rotation.y = a+.35; hut.scale.setScalar(2.5);
  const ledge = new Build().round(0,-5*scale-40,0,22+scale,16,5*scale+40,9,0x998676)
    .round(0,0,0,16,14,1,9,SNOW);
  const foot = new THREE.Mesh(ledge.geometry(),plastic()); foot.position.copy(hut.position); summit.add(foot);
  summit.add(cap,hut,m); return summit;
}
