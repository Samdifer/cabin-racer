import * as THREE from "three";
import { address } from "./address";
import { Build } from "./build";
import { bed, CROSSINGS, DAYLIGHT, FORK, GAP, LANE, offset, place, RIDGE, road } from "./canyon";
import { homestead } from "./homestead";
import { FACADES } from "./facades";
import { roads } from "./roads";
import { outdoor, plastic } from "./light";
import { open } from "./stunts";
import { nearest, STEP } from "./track";
import { cellAt, CRATER, height, N, RAMP, type World } from "./world";
import { Scatter, type Spots } from "./scatter";
import type { Zone } from "./spots";
import { rng, smooth } from "./util";

const GREEN = 0x1f5c3a, DARK = 0x17492f, SNOW = 0xeaf0f8, BARK = 0x5b3a26;
export function conifer(level: 0 | 1 | 2 | 3) {
  if (level === 3) return new Build()
    .round(0,1.4,0,2.75,0,5.4,4,DARK)
    .round(0,3.8,0,2.06,0,5.15,4,SNOW).geometry();
  const b = new Build(), n = [10, 6, 4][level], tiers = [6, 4, 2][level]; if (level < 2) b.round(0, 0, 0, 0.42, 0.42, 1.8, n, BARK);
  if (level === 2) {
    for (let i = 0; i < tiers; i++) { const t = i / tiers, r = 2.75 * (1 - t * 0.5), y = 1.4 + t * 4.5, h = 5.4 - t * 0.6, g = i % 2 ? GREEN : DARK; b.round(0, y, 0, r, 0, h, n, g); b.round(0, y + h * 0.36, 0, r * 0.82, 0, h * 0.68, n, SNOW); }
    return b.geometry();
  }
  for (let i = 0; i < tiers; i++) { const t = i / tiers, r = 2.75 * (1 - t * 0.83), y = 1.3 + t * 9.2, h = (9.6 / tiers) * 0.98, g = i % 2 ? GREEN : DARK; if (level === 0) { b.round(0, y, 0, r * 0.62, r, h * 0.26, n, g); b.round(0, y + h * 0.26, 0, r, r * 0.42, h * 0.78, n, g); } else { b.round(0, y, 0, r, r * 0.35, h * 1.04, n, g); } b.round(0, y + h * 0.5, 0, r * 0.83, r * 0.36, h * 0.6, n, SNOW); if (level === 0) for (let k = 0; k < 5; k++) { const a = k * 1.256 + i; b.stud(Math.cos(a) * r * 0.8, y + h * 0.34, Math.sin(a) * r * 0.8, g, 6); } }
  return b.round(0, 10.4, 0, 0.5, 0.04, 1.7, n, level ? SNOW : GREEN).geometry();
}
export function aspen(level: 0 | 1) {
  const b = new Build(), n = level ? 4 : 7, R = rng(5);
  if (level) {
    b.round(0, 0, 0, 0.3, 0.2, 6.7, 4, 0xe8e4da);
    for (let i = 0; i < 4; i++) { const a = i * 2.4, y = 3.2 + i * 1.05, l = 1.35 - y * 0.08, x = Math.cos(a) * l, z = Math.sin(a) * l; b.round(x, y, z, 0.42, 0.28, 0.45, 4, R() < 0.55 ? 0xf0a028 : 0xd9772b); }
    return b.geometry();
  }
  for (let i = 0; i < 7; i++) b.round(0, i * 0.96, 0, 0.3 - i * 0.02, 0.3 - i * 0.02, 0.96, n, i % 3 === 1 ? 0x3c3a3a : 0xe8e4da);
  for (let i = 0; i < 11; i++) { const a = i * 2.4, y = 3 + (i * 4.4) / 11, l = 1.5 - y * 0.08, x = Math.cos(a) * l, z = Math.sin(a) * l; b.box(x / 2, y, z / 2, Math.abs(x) + 0.14, 0.16, Math.abs(z) + 0.14, 0xb9b1a4); b.round(x, y + 0.1, z, 0.34, 0.34, 0.3, n, R() < 0.55 ? 0xf0a028 : 0xd9772b); b.round(x * 0.6, y + 0.8, z * 0.6, 0.24, 0.24, 0.3, 6, 0xf5b942); }
  return b.geometry();
}
export function brickGeo(w: number, h: number, d: number, studs = true) { return new Build().box(0, 0, 0, w, h, d, 0xffffff, studs).geometry(); }

export function figure(coat: number, legs: number, hat: number, cheer = 0) {
  const b = new Build(); b.box(-0.36, 0, 0, 0.62, 1.05, 0.72, legs).box(0.36, 0, 0, 0.62, 1.05, 0.72, legs).box(0, 1.05, 0, 1.42, 0.2, 0.74, legs);
  b.put([[-0.78, 1.25, -0.4], [0.78, 1.25, -0.4], [0.78, 1.25, 0.4], [-0.78, 1.25, 0.4], [-0.56, 2.45, -0.36], [0.56, 2.45, -0.36], [0.56, 2.45, 0.36], [-0.56, 2.45, 0.36]], [[0, 1, 2, 3], [4, 7, 6, 5], [0, 4, 5, 1], [1, 5, 6, 2], [2, 6, 7, 3], [3, 7, 4, 0]], coat);
  for (const s of [-1, 1]) { b.box(s * 0.86, cheer ? 2.2 : 1.35, cheer ? 0 : -0.12, 0.32, 1.05, 0.38, coat); b.round(s * 0.86, cheer ? 3.25 : 1.12, cheer ? 0 : -0.14, 0.2, 0.2, 0.26, 8, 0xf7bd42); }
  return b.round(0, 2.45, 0, 0.44, 0.44, 0.8, 12, 0xf7bd42).round(0, 3.05, 0, 0.5, 0.44, 0.42, 12, hat).round(0, 3.47, 0, 0.2, 0.14, 0.2, 8, SNOW).box(-0.15, 2.85, -0.44, 0.09, 0.12, 0.04, 0x16202a).box(0.15, 2.85, -0.44, 0.09, 0.12, 0.04, 0x16202a).geometry();
}
export function house(b: Build, w: number, d: number, roof: number, log: number) {
  for (let i = 0; i < 6; i++) b.box(0, i * 0.96, 0, w - (i % 2) * 0.12, 0.92, d - (i % 2) * 0.12, i % 2 ? log : new THREE.Color(log).multiplyScalar(0.86).getHex());
  b.gable(5.7, w + 1.6, d + 1.8, 4.2, roof); for (const s of [-1, 1]) b.put([[-w / 2 - 0.7, 6.1, s * (d / 2 + 0.7)], [w / 2 + 0.7, 6.1, s * (d / 2 + 0.7)], [w / 2 + 0.7, 10.05, s * 0.05], [-w / 2 - 0.7, 10.05, s * 0.05]], [s > 0 ? [0, 1, 2, 3] : [3, 2, 1, 0]], SNOW);
  b.box(w / 4, 7.2, d / 5, 1.2, 4, 1.2, 0x6b5d57, true).box(-w / 5, 0, d / 2, 1.5, 3, 0.3, 0x3a2418);
}
export function village(w: World) {
  const tiles=new Map<number,{walls:Build;lights:Build}>();
  const material=plastic(), lit=glowMat(0xffa63d,1.6), group=new THREE.Group();
  w.houses.forEach((h,i)=>{
    const k=w.level.route ? Math.floor(h.x/900)*100+Math.floor(h.z/900) : 0;
    let tile=tiles.get(k);
    if (!tile) { tile={walls:new Build(),lights:new Build()}; tiles.set(k,tile); }
    const b=tile.walls.at(h.x,h.y-.2,h.z,h.yaw), glow=tile.lights.at(h.x,h.y-.2,h.z,h.yaw);
    if (w.level.route) b.box(0,-2.6,0,h.w,2.6,h.d,0x655a54);
    if (h.home) return homestead(b, glow, h.w, h.d, h.roof, h.home);
    const {id}=address(h,i,!!w.level.route), facade=FACADES[id];
    if (facade) {
      for (const s of facade(b,glow,h.w,h.d)) {
        const map=sign(s.text,s.sub,s.bg,s.fg,1024,Math.round(1024*s.h/s.w)), face=new THREE.PlaneGeometry(s.w,s.h);
        const paint=new THREE.MeshStandardMaterial({map,emissiveMap:map,emissive:0xffffff,emissiveIntensity:.3,roughness:.6});
        for (const [x,y,z,side] of s.at) {
          const m=new THREE.Mesh(face,paint);
          m.name=id+"-sign";
          m.position.set(x,y,z).applyAxisAngle(THREE.Object3D.DEFAULT_UP,h.yaw).add(new THREE.Vector3(h.x,h.y-.2,h.z));
          m.rotation.y=h.yaw+(side>0 ? 0 : Math.PI);
          group.add(m);
        }
      }
      return;
    }
    house(b,h.w,h.d,h.roof,[0x8d5a34,0xa8713f,0x74503a][i%3]);
    for (const s of [-1,1]) {
      glow.box(h.w/4,1.9,s*h.d/2,Math.min(2,h.w*.43),1.6,.2,0xffb14a);
      glow.box(s*h.w/2,1.9,0,.2,1.6,2,0xffb14a);
    }
  });
  for (const {walls,lights} of tiles.values()) {
    const a=new THREE.Mesh(walls.geometry(),material);
    a.castShadow=a.receiveShadow=true;
    group.add(a,new THREE.Mesh(lights.geometry(),lit));
  }
  return group;
}
export const glowMat = (color: number, power: number) => new THREE.MeshStandardMaterial({ color: 0x000000, emissive: color, emissiveIntensity: power, flatShading: true });

export function sign(text: string, sub: string, bg: string, fg: string, w = 1024, h = 192) {
  const c = document.createElement("canvas"); c.width = w; c.height = h; const x = c.getContext("2d"); if (!x) return new THREE.Texture();
  x.fillStyle = bg; x.fillRect(0, 0, w, h); x.fillStyle = fg; x.textAlign = "center"; x.textBaseline = "middle"; x.font = `900 ${h * 0.56}px "Avenir Next Condensed","DIN Condensed","Arial Narrow",sans-serif`; x.fillText(text, w / 2, h * (sub ? 0.4 : 0.54), w * 0.95); if (sub) { x.font = `700 ${h * 0.2}px "Avenir Next Condensed","DIN Condensed","Arial Narrow",sans-serif`; x.fillText(sub, w / 2, h * 0.82, w * 0.95); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

const ROAD_SECTIONS = [[FORK[0], 0], [GAP, DAYLIGHT]] as const;
/** Everything that belongs to the trail: the smooth ribbon, ramps, pads, gates and canyon frames. */
export function trail(w: World) {
  const t = w.track, n = t.n, g = new THREE.Group(), /** Where something stands on the ground. */ feet: Zone[] = [], pos: number[] = [], lane: number[] = [], idx: number[] = [], ACROSS = [-1, -0.5, 0, 0.5, 1];
  if (t.open) g.add(roads(w));
  else {
  for (let i = 0; i <= n; i++) { const k = i % n; for (const a of ACROSS) { const s = a * (t.half[k] + 0.4), x = t.x[k] - t.tz[k] * s, z = t.z[k] + t.tx[k] * s, under = w.twin[k] >= 0 && k > w.twin[k] ? 0.15 * (1 - smooth(26, 40, w.near[k])) : 0; /* at a crossing the first lane lies on top */ pos.push(x, t.y[k] - s * w.bank[k] + 0.04 - under, z); lane.push(s / (t.half[k] + 0.4), i * STEP, w.wet[k] ? 1 : 0); } }
  for (let i = 0; i < n; i++) if (!open(w.cast, i) && !open(w.cast, i + 1)) for (let a = 0; a < 4; a++) { const o = i * 5 + a; idx.push(o, o + 5, o + 1, o + 1, o + 5, o + 6); }
  if (w.cast?.rush) for (const [c, { lines }] of CROSSINGS.entries()) for (const [k, l] of lines.entries()) for (const [from, to] of ROAD_SECTIONS) for (let d: number = from, first = true; ; d = Math.min(to, d + STEP), first = false) {
    const o = pos.length / 3, tint = -1 - CROSSINGS[0].lines.findIndex(q => q.color === l.color); for (const a of ACROSS) { const p = place(CROSSINGS[c], d, offset(l, d) + a * (LANE + 0.4)); pos.push(p.x, road(w.cast.rush, c, d) + bed(l, d) + (k === RIDGE ? 0.04 : 0), p.z); lane.push(a, w.cast.rush.lips[c] + d, tint); }
    if (!first) for (let a = 0; a < 4; a++) { const q = o - 5 + a; idx.push(q, q + 5, q + 1, q + 1, q + 5, q + 6); } if (d === to) break;
  }
  const geo = new THREE.BufferGeometry(); geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute("lane", new THREE.Float32BufferAttribute(lane, 3)); geo.setIndex(idx); geo.computeVertexNormals();
  const tints = CROSSINGS[0].lines.map(l => `vec3(${new THREE.Color(l.color).toArray().map(x => x.toFixed(3))})`);
  const ribbon = new THREE.Mesh(geo, outdoor(new THREE.MeshStandardMaterial({ roughness: 0.3, side: THREE.DoubleSide }), 0, { name: "ribbon", attribute: "attribute vec3 lane;",
    vertex: "vHook = lane; transformed.y += distance((modelMatrix*vec4(position,1.)).xyz,cameraPosition)*.0035;",
    color: `{ if(int(texelFetch(tLand,ivec2((vOut.xz-field.xy)/landCell),0).r*255.+.5)==${CRATER}) discard; float s = vHook.x, m = vHook.y, ice = step(.5,vHook.z), far = distance(vOut,cameraPosition), nearby = 1.-smoothstep(25.,110.,far), across = s*11.5;
      vec3 snow = vec3(.52,.65,.86)*(.95+.07*h21(floor(vec2(across/1.6,m/3.2)))); snow *= 1.-.10*nearby*step(.5,fract(across*2.2)); 
      vec3 blue = mix(vec3(.10,.36,.55),vec3(.20,.52,.70),h21(floor(vec2(across/3.2,m/6.4)))); vec3 c = mix(snow,blue,ice); roughnessFactor = mix(.50,.09,ice);
      float seam = max(smoothstep(.485,.497,abs(fract(across/1.6)-.5)),smoothstep(.485,.497,abs(fract(m/3.2)-.5))); c *= 1.-.20*seam*nearby;
      float v = abs(fract((m+abs(across)*.9)/26.)-.5); c = mix(c, mix(vec3(.30,.50,.78),vec3(.75,.92,1.),ice), smoothstep(.47,.475,v)*step(abs(across),4.2)*.55);
      float edge = smoothstep(.915,.92,abs(s)); vec3 e = step(.5,fract(m/12.8))>.5 ? vec3(.86,.16,.03) : vec3(.92,.94,.97); if(ice>.5) e = step(.5,fract(m/12.8))>.5 ? vec3(.0,.45,.50) : vec3(.92,.94,.97); if(vHook.z<-.5){ vec3 own = vHook.z>-1.5 ? ${tints[0]} : vHook.z>-2.5 ? ${tints[1]} : ${tints[2]}; c = mix(c,own,smoothstep(.47,.475,v)*step(abs(across),4.2)*.7); e = step(.5,fract(m/12.8))>.5 ? own : vec3(.92,.94,.97); } c = mix(c,e,edge); diffuseColor.rgb = c; }` }));
  ribbon.receiveShadow = true; ribbon.frustumCulled = false; g.add(ribbon);
  }
  const wood = new Build(), glow = new Build(), pads = new Build(), ice = new Build();
  const at = (b: Build, k: number, side = 0, up = 0) => { k = ((k % n) + n) % n; b.at(t.x[k] - t.tz[k] * side, height(w, t.x[k], t.z[k]) + up, t.z[k] + t.tx[k] * side, Math.atan2(-t.tx[k], -t.tz[k])); return k; }, foot = (k: number, side: number, r = 1.5) => feet.push({ x: t.x[k] - t.tz[k] * side, z: t.z[k] + t.tx[k] * side, r });
  const arch = (k: number, b: Build, a: number, c: number, high: number, lit: number) => { k = at(b, k); const W = t.half[k] + 1.6, m = Math.round(high / 0.96); for (const s of [-1, 1]) foot(k, s * W); for (const s of [-1, 1]) for (let i = 0; i < m; i++) b.box(s * W, i * 0.96, 0, 1.6 + (i < 2 ? 0.8 : 0), 0.93, 1.6 + (i < 2 ? 0.8 : 0), i % 2 ? a : c, i === m - 1 || i === 1); for (let i = 0; i < 3; i++) b.box(0, high - 1.5 + i * 0.96, 0, W * 2 + 2.4 - Math.abs(i - 1) * 1.6, 0.93, 1.5, i % 2 ? a : c, i === 2); if (lit) { at(glow, k); for (const s of [-1, 1]) glow.box(s * (W - 0.9), 1.9, 0, 0.2, high - 4, 0.5, lit); } };
  for (let i = 0, last = -99; i < n; i++) if (w.cut[i] > 0.8 && i - last > 15) { arch(i, wood, 0x7a4b2c, 0x5e3921, 12.5, 0); at(glow, i); for (const s of [-1, 1]) glow.box(s * (t.half[i] + 0.6), 7.6, 0, 0.5, 0.7, 0.5, 0xffa63d); last = i; }
  if (!t.open) for (let i = 1, last = -99; i < n; i++) if (w.wet[i] !== w.wet[i - 1] && w.near[i] > 45 && (w.cols === N || i - last > 60)) { arch(i, ice, 0x8fd6ee, 0xc4ecf8, 15, 0x5fe6ff); last = i; }
  for (let i = 0; i < n; i++) if (!open(w.cast, i)) for (const d of [-1, 1]) if (open(w.cast, i + d)) wood.at(t.x[i], t.y[i], t.z[i], Math.atan2(-t.tx[i], -t.tz[i])).box(0, -1.7, d * 0.25, t.half[i] * 2 + 2.4, 1.5, 0.5, w.wet[i] ? 0x8fd6ee : 0xe34d22);
  t.jumps.forEach(j => { for (const s of [-1, 1]) { const k = at(wood, j - 1, s * (t.half[j] + 1.5), 0); foot(k, s * (t.half[j] + 1.5)); wood.box(0, -1, 0, 1.2, 6.5, 1.2, 0xe34d22, true); at(glow, k, s * (t.half[j] + 1.5), 0); glow.box(0, 5.5, 0, 0.8, 0.7, 0.8, 0xff5a2a); } });
  for (const { at: [x, north], face } of w.level.hills) { const a = (face * Math.PI) / 180, rx = Math.cos(a), rz = Math.sin(a), fx = rz, fz = -rx;  // a ramp out in the snow: posts and lamps at the lip, two flags at the foot
    for (const s of [-1, 1]) { const px = x + rx * s * (RAMP + 1), pz = -north + rz * s * (RAMP + 1), y = height(w, x - fx * 1.6, -north - fz * 1.6); wood.at(px, y, pz, -a).box(0, -5, 0, 1.2, 10, 1.2, 0xe34d22, true); glow.at(px, y, pz, -a).box(0, 5.2, 0, 0.8, 0.7, 0.8, 0xffa63d);
      const qx = px - fx * 32, qz = pz - fz * 32; feet.push({ x: px, z: pz, r: 1.5 }, { x: qx, z: qz, r: 1 }); wood.at(qx, height(w, qx, qz), qz, -a).box(0, -1, 0, 0.3, 6, 0.3, 0x2a2f38).box(s * 0.9, 3.4, 0, 1.8, 1.4, 0.16, 0xffc21a); } }
  t.pads.forEach(p => { for (let q = 0; q < 4; q++) { foot(at(pads, p - 3 + q * 2, 0, 0.09), 0, 5); for (const s of [-1, 1]) for (let i = 0; i < 5; i++) pads.box(s * (0.45 + i * 0.9), 0, i * 0.62, 0.86, 0.1, 0.8, 0x40f0ff); } });
  for (const a of w.level.animals) if (a.kind === "moose" || a.kind === "bear") {  // a yellow warning on both sides, two seconds before you meet it
    const i = (nearest(t, a.at[0], -a.at[1]) - 56 + n) % n, face = sign(a.kind === "moose" ? "MOOSE" : "BEARS", "CROSSING", "#ffc21a", "#15181d", 512, 256);
    for (const s of [-1, 1]) { const k = at(wood, i, s * (t.half[i] + 4.2)), x = t.x[k] - t.tz[k] * s * (t.half[k] + 4.2), z = t.z[k] + t.tx[k] * s * (t.half[k] + 4.2), y = height(w, x, z); foot(k, s * (t.half[i] + 4.2), 1); wood.at(x, y, z, Math.atan2(-t.tx[k], -t.tz[k])).box(0, -1, 0, 0.6, 3.4, 0.6, 0x2a2f38).box(0, 2.4, 0, 5.2, 2.9, 0.4, 0x15181d, true);
      const m = new THREE.Mesh(new THREE.PlaneGeometry(4.8, 2.4), new THREE.MeshStandardMaterial({ map: face, emissiveMap: face, emissive: 0xffffff, emissiveIntensity: 0.35, roughness: 0.4 })); m.position.set(x, y + 3.85, z); m.rotation.y = Math.atan2(-t.tx[k], -t.tz[k]); m.translateZ(0.24); g.add(m); }
  }
  const solid = new THREE.Mesh(wood.geometry(), plastic({}, 0.45)); solid.castShadow = solid.receiveShadow = true; g.add(solid);
  const clear = new THREE.Mesh(ice.geometry(), plastic({ transparent: true, opacity: 0.82, roughness: 0.08 })); clear.castShadow = true; g.add(clear);
  const gm = new THREE.MeshBasicMaterial({ vertexColors: true }); gm.color.setScalar(2.6); g.add(new THREE.Mesh(glow.geometry(), gm));
  const pm = new THREE.MeshBasicMaterial({ vertexColors: true }); g.add(new THREE.Mesh(pads.geometry(), pm));
  return { group: g, feet, pulse: (time: number) => pm.color.setScalar(1.5 + 0.9 * Math.sin(time * 9)) };
}

const spots = () => { const x: number[] = [], y: number[] = [], z: number[] = [], yaw: number[] = [], color: number[] = []; return { x, y, z, yaw, color, add(a: number, b: number, c: number, r: number, k: number) { x.push(a); y.push(b); z.push(c); yaw.push(r); color.push(k); }, done: (): Spots => ({ n: x.length, x, y, z, yaw, color }) }; };
/** One player's set of repeated objects. */
export function scatterSets(w: World) {
  const t = w.track, tr = w.trees, m = plastic({ roughness: 0.42 }), curb = spots(), board = spots();
  /** Nothing may stand in the lane of another part of the trail that comes by. */
  const free = (i: number, x: number, z: number, room: number) => { if (w.near[i] > 60) return true; for (let k = -30; k <= 30; k++) { const j = (w.twin[i] + k + t.n) % t.n; if (Math.hypot(t.x[j] - x, t.z[j] - z) < t.half[j] + room) return false; } return true; };
  /** Blown away with the ground under it. */ const blown = ({ x, z }: Spots) => { const o = Array.from(x, (v, i) => cellAt(w, v, z[i])); return (i: number) => w.kind[o[i]] === CRATER; };
  if (!t.open) for (let i = 0; i < t.n; i += 2) if (![-1, 0, 1].some(d => open(w.cast, i + d))) { const stripe = Math.floor(i / 8) % 2; for (const s of [-1, 1]) { const off = s * (t.half[i] + 0.75), x = t.x[i] - t.tz[i] * off, z = t.z[i] + t.tx[i] * off; if (free(i, x, z, 1)) curb.add(x, t.y[i] - off * w.bank[i] - 0.15, z, Math.atan2(-t.tx[i], -t.tz[i]), stripe ? 0xf4f6fa : w.wet[i] ? 0x0a9aa6 : 0xe8501f); } }
  if (w.cast?.rush) for (const [c, X] of CROSSINGS.entries()) for (const l of X.lines) for (const [from, to] of ROAD_SECTIONS) for (let d = from + 1.6; d < to; d += 3.2) for (const s of [-1, 1]) {
    const u = offset(l, d) + s * (LANE + 0.75); if (X.lines.some(o => o !== l && Math.abs(u - offset(o, d)) < LANE + 0.7)) continue;
    const p = place(X, d, u); curb.add(p.x, road(w.cast.rush, c, d) + bed(l, d) - 0.15, p.z, (-X.way * Math.PI) / 2, Math.floor(d / 12.8) % 2 ? 0xf4f6fa : l.color);
  }
  if (!t.open) for (let i = 0; i < t.n; i += 7) if (Math.abs(t.curve[i]) > 0.0085) { const s = -Math.sign(t.curve[i]), off = s * (t.half[i] + 6.4), x = t.x[i] - t.tz[i] * off, z = t.z[i] + t.tx[i] * off; if (free(i, x, z, 5)) board.add(x, height(w, x, z) - 0.4, z, Math.atan2(-t.tx[i], -t.tz[i]) - s * 0.35 + (s > 0 ? Math.PI : 0), 0xffffff); }
  const cv = new Build(); cv.box(0, 0, 0, 0.5, 1.7, 0.5, 0x2a2f38).box(0, 1.7, 0, 3.6, 2.6, 0.5, 0x15181d, true); for (const f of [-1, 1]) for (const o of [-0.9, 0.7]) for (const k of [-1, 1]) cv.put([[o - 0.35, 3, f * 0.28], [o + 0.35, 3, f * 0.28], [o - 0.45, 3 + k * 1.05, f * 0.28], [o - 1.15 + 0.0, 3 + k * 1.05, f * 0.28]], [f * k > 0 ? [0, 1, 2, 3] : [3, 2, 1, 0]], 0xffc21a);
  const boardGeo = cv.geometry();
  const all: Scatter[] = [
    new Scatter({ ...tr, pick: i => tr.kind[i] === 0 }, [{ geo: conifer(0), to: 68, cap: 800, shadow: true }, { geo: conifer(1), to: 210, cap: 3000 }, { geo: conifer(2), to: 820, cap: 20000 }, { geo: conifer(3), to: 2400, cap: t.open ? 32000 : 20000 }], m, 8, { radius: 3.17, top: 12.8 }),
    new Scatter({ ...tr, pick: i => tr.kind[i] === 1 }, [{ geo: aspen(0), to: 85, cap: 700, shadow: true }, { geo: aspen(1), to: 1500, cap: t.open ? 6000 : 4000 }], m, 6, { radius: 2.2, top: 9 }),
    new Scatter({ ...curb.done(), blown: blown(curb.done()) }, [{ geo: brickGeo(0.8, 0.62, 3.1), to: 85, cap: 600 }, { geo: brickGeo(0.8, 0.62, 3.1, false), to: 700, cap: 6000 }], m, 2),
    new Scatter({ ...board.done(), blown: blown(board.done()) }, [{ geo: boardGeo, to: 95, cap: 120, shadow: true }, { geo: boardGeo, to: 520, cap: 400 }], m, 4),
  ];
  return all;
}
