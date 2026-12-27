import * as THREE from "three";
import { Build } from "./build";
import { CHANNEL_END, CREEK, CREST, LAKE_TRAIL, onCrest, OUTLET, SPAN, SPUR } from "./crest";
import type { Place } from "./levels";
import { outdoor, plastic } from "./light";
import { glowMat, sign } from "./props";
import type { Circle } from "./sim";
import { hash2, smooth } from "./util";
import { height, ICE, kindAt, type World } from "./world";

const ROCK = [0x555b64, 0x6b727c, 0x828a95, 0x9aa1ab], SNOW = 0xf4f8ff, BANK = [0xeef4ff, 0xdde8f6], STRAW = [0xb79a5c, 0x99804a, 0xcdb377], WILLOW = [0x8c4a35, 0xa8693f];
const CONCRETE = 0xa4a9ae, PALE = 0xc0c5c9, STEEL = 0x2f3742, ORANGE = 0xff7a18, RED = 0xc4161f, GREEN = 0x2c443b;
/** Which way things on the dam are turned: x down the dry side, z south along the top. */
const YAW = -Math.atan2(CREST[1][0] - CREST[0][0], CREST[1][1] - CREST[0][1]);
/** Metres along the top where the intake stands, and where the spur ridge meets the dam. */
const INTAKE = 370;
const onSpur = (along: number) => along > SPUR[0] && along < SPUR[1];

export function dam(w: World): { group: THREE.Group; solids: Circle[] } {
  const b = new Build(), glow = new Build(), group = new THREE.Group(), solids: Circle[] = [];
  const land = ([x, n]: Place) => height(w, x, -n), stand = (along: number, side: number, y: number, to = b) => { const [x, n] = onCrest(along, side); return to.at(x, y, -n, YAW); };
  const solid = (along: number, side: number, r: number, top: number) => { const [x, n] = onCrest(along, side); solids.push({ x, z: -n, r, top }); };
  const tuft = ([x, n]: Place, seed: number, colors: number[], tall: number) => { b.at(x, land([x, n]) - 0.2, -n, seed); for (let k = 0; k < 3; k++) b.round((k - 1) * 0.2, 0, hash2(seed, k) * 0.3, 0.1, 0, tall * (0.7 + 0.6 * hash2(k, seed)), 3, colors[(seed + k) % colors.length]); };

  for (let along = 14, i = 0; along < SPAN - 8; along += 2.4, i++) for (let row = 0; row < 5; row++) {
    const at = along + (row % 2) * 1.2, side = -6.8 - row * 1.9, p = onCrest(at, side), [lx, ln] = onCrest(at, -24); if (kindAt(w, lx, -ln) !== ICE || kindAt(w, p[0], -p[1]) === ICE) break;
    const high = 1.15 + hash2(i, row) * 0.35; stand(at, side, land(p) - 0.8).box(0, 0, 0, 1.85, high, 2.1 + hash2(row, i) * 0.4, ROCK[Math.floor(hash2(i * 3, row + 7) * ROCK.length)]);
    if (row === 0) b.box(0, high, 0, 1.7, 0.2, 2.2, SNOW).stud(-0.35, high + 0.2, -0.5, SNOW, 6).stud(0.35, high + 0.2, 0.5, SNOW, 6);
  }
  for (let i = 0; i < 760; i++) { const along = 12 + hash2(i, 1) * (SPAN - 24); if (!onSpur(along)) tuft(onCrest(along, 7.5 + hash2(i, 2) * 30), i, STRAW, 0.75); }

  for (let along = 18, k = 0; along < SPAN - 18; along += 22, k++) {
    const side = k % 2 ? 4.9 : -4.9; if (side > 0 && onSpur(along)) continue; const y = land(onCrest(along, side));
    stand(along, side, y).box(0, -0.6, 0, 0.16, 2.9, 0.16, ORANGE).box(0, 1.15, 0, 0.19, 0.3, 0.19, 0x15181d).box(0, 2.3, 0, 0.24, 0.12, 0.24, SNOW); stand(along, side, y, glow).box(0, 1.75, 0, 0.21, 0.28, 0.21, 0xffffff);
  }
  for (const [from, to] of [[INTAKE - 26, INTAKE - 4], [INTAKE + 4, INTAKE + 26]]) for (let along = from; along <= to; along += 5.5) {
    stand(along, -5.7, land(onCrest(along, -5.7))).box(0, -0.6, 0, 0.3, 1.55, 0.3, 0x5b3a26).box(0, 0.95, 0, 0.36, 0.1, 0.36, SNOW);
    if (along + 5.5 > to) continue; const [p, q] = [along, along + 5.5].map(s => onCrest(s, -5.7)); b.at(); for (const up of [0.4, 0.78]) b.bar([p[0], land(p) + up, -p[1]], [q[0], land(q) + up, -q[1]], 0.06, 0.06, STEEL);
  }

  stand(INTAKE, -21, w.iceY - 0.6).box(0, -1.5, 0, 4.6, 6.6, 4.6, CONCRETE); for (const up of [0.9, 2.5, 4.1]) b.box(0, up, 0, 4.72, 0.14, 4.72, 0x7d8389);
  b.box(0, 5.1, 0, 5.8, 0.4, 5.8, PALE).box(-0.4, 5.5, 0, 3, 2.3, 3, 0x8b98a3).box(-0.4, 7.8, 0, 3.5, 0.3, 3.5, GREEN).box(-0.4, 8.1, 0, 3.4, 0.26, 3.4, SNOW, true).box(1.12, 5.5, 0, 0.08, 1.9, 1, STEEL);
  for (const s of [-2.75, 2.75]) { b.bar([-2.75, 6.5, s], [2.75, 6.5, s], 0.1, 0.1, STEEL); for (const x of [-2.75, 0, 2.75]) b.box(x, 5.5, s, 0.1, 1, 0.1, STEEL); }
  b.bar([-2.75, 6.5, -2.75], [-2.75, 6.5, 2.75], 0.1, 0.1, STEEL);
  stand(INTAKE, 0, -0.6).box(-12.4, 4.75, 0, 12, 0.3, 1.9, PALE).box(-12.4, 5.05, 0, 11.6, 0.1, 1.4, SNOW).box(-12.2, -1, 0, 0.9, 5.75, 1.3, CONCRETE);
  for (const z of [-0.9, 0.9]) { b.bar([-18.2, 6, z], [-6.6, 6, z], 0.1, 0.1, STEEL); for (let x = -18; x < -6; x += 2.3) b.box(x, 5, z, 0.1, 1, 0.1, STEEL); }
  b.box(-6.5, 3, 0, 0.8, 1.8, 2.1, CONCRETE); for (let k = 0; k < 5; k++) b.box(-6.3, 5.3, -0.76 + k * 0.38, 0.12, 0.35, 0.38, k % 2 ? SNOW : RED);
  stand(INTAKE, 0, -0.6, glow).box(-19.4, 7.2, 0, 0.12, 0.3, 0.5, 0xffffff);
  solid(INTAKE, -21, 3.1, w.iceY + 7.9); solid(INTAKE, -6.7, 0.9, 5.2);

  const hut = land(onCrest(438, 9.5)); stand(438, 9.5, hut).box(0, -3, 0, 4.8, 3.3, 5.2, CONCRETE).box(0, 0.3, 0, 4, 2.6, 4.4, 0xb9a98a).box(0, 0.3, 0, 4.1, 0.5, 4.5, 0x6d5d49).box(-2.04, 0.3, 1, 0.1, 2.1, 1.05, GREEN);
  const [hx, hn] = onCrest(438, 9.5); b.at(hx, hut, -hn, YAW + Math.PI / 2).gable(2.9, 5.2, 4.9, 1.5, GREEN).box(0, 4.25, 0, 5, 0.24, 1, SNOW, true);
  stand(438, 9.5, hut, glow).box(-2.04, 1.35, -0.9, 0.1, 0.8, 1, 0xffffff); solid(438, 9.5, 2.9, hut + 4.4);

  const board = land(onCrest(12, 8.5)); stand(12, 8.5, board); for (const x of [-2.6, 2.6]) { b.box(x, -1, 0, 0.34, 4.2, 0.34, 0x5b3a26); const [sx, sn] = onCrest(12, 8.5 + x); solids.push({ x: sx, z: -sn, r: 0.3, top: board + 3.4 }); }
  b.box(0, 1.5, 0, 6.2, 1.5, 0.22, 0x5b3a26).box(0, 3, 0, 6.4, 0.22, 0.5, SNOW, true);
  const face = new THREE.Mesh(new THREE.PlaneGeometry(6, 1.3), new THREE.MeshStandardMaterial({ map: sign("STEAMBOAT LAKE DAM", LAKE_TRAIL.toUpperCase(), "#194b39", "#fff4d7"), roughness: 0.8 })), [fx, fn] = onCrest(11.86, 8.5);
  face.position.set(fx, board + 2.25, -fn); face.rotation.y = YAW; group.add(face);

  const [ox, on] = OUTLET, long = Math.hypot(CHANNEL_END[0] - ox, CHANNEL_END[1] - on), ux = (CHANNEL_END[0] - ox) / long, un = (CHANNEL_END[1] - on) / long, turn = Math.atan2(un, ux), down = (s: number): Place => [ox + ux * s, on + un * s];
  const mouth = land(OUTLET); b.at(ox, mouth, -on, turn).box(-0.6, -2, 0, 1.4, 6, 9, CONCRETE).box(-0.6, 4, 0, 1.8, 0.35, 9.4, PALE).box(-0.6, 4.35, 0, 1.6, 0.25, 9.2, SNOW, true).box(0.14, 0, 0, 0.12, 2.9, 3.5, 0x11161d).box(0.16, 2.9, 0, 0.4, 0.4, 4.1, PALE);
  for (const z of [-1.95, 1.95]) b.box(0.16, 0, z, 0.4, 2.9, 0.4, PALE);
  for (let s = 2; s < long - 1; s += 4) { const p = down(s), y = land(p); b.at(p[0], y, -p[1], turn); for (const z of [-2.7, 2.7]) b.box(0, -2, z, 4.05, 3.7, 0.7, CONCRETE).box(0, 1.7, z, 4.05, 0.18, 0.85, SNOW); solids.push({ x: p[0], z: -p[1], r: 3, top: y + 1.9 }); }

  const at = [0]; for (let i = 1; i < CREEK.length; i++) at.push(at[i - 1] + Math.hypot(CREEK[i][0] - CREEK[i - 1][0], CREEK[i][1] - CREEK[i - 1][1]));
  const end = at[at.length - 1], position: number[] = [], lane: number[] = [], index: number[] = [];
  for (let s = 0, k = 0, i = 0; s <= end; s += 2, i++) {
    while (k + 2 < at.length && at[k + 1] < s) k++;
    const [[x0, n0], [x1, n1]] = [CREEK[k], CREEK[k + 1]], step = at[k + 1] - at[k], t = (s - at[k]) / step, tx = (x1 - x0) / step, tn = (n1 - n0) / step, mid: Place = [x0 + (x1 - x0) * t, n0 + (n1 - n0) * t];
    const half = (2 + 0.7 * smooth(long, long + 30, s) + 0.35 * Math.sin(s * 0.13)) * (1 - smooth(end - 26, end, s)), y = land(mid), beside = (side: number): Place => [mid[0] - tn * side, mid[1] + tx * side];
    for (const side of [-1, 1]) { const [x, n] = beside(side * half); position.push(x, y + 0.24, -n); lane.push(side, s, half); }
    if (i) index.push(2 * i - 2, 2 * i - 1, 2 * i, 2 * i, 2 * i - 1, 2 * i + 1);
    if (s < long + 2) continue;
    for (const side of [-1, 1]) { const seed = i * 2 + (side + 1) / 2, [x, n] = beside(side * (half + 0.55)); b.at(x, Math.max(y, land([x, n])) - 0.7, -n, Math.atan2(tn, tx)).box(0, 0, 0, 2.3, 1.05 + hash2(seed, 5) * 0.45, 1.3 + hash2(seed, 6) * 0.6, BANK[seed % 2]); if (hash2(seed, 8) < 0.3) tuft(beside(side * (half + 2.2)), seed, WILLOW, 1.7); }
  }
  const water = new THREE.BufferGeometry(); water.setAttribute("position", new THREE.Float32BufferAttribute(position, 3)); water.setAttribute("lane", new THREE.Float32BufferAttribute(lane, 3)); water.setIndex(index); water.computeVertexNormals();
  const creek = new THREE.Mesh(water, outdoor(new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.14, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }), 0, {
    name: "willowCreek", attribute: "attribute vec3 lane;", vertex: "vHook=lane; transformed.y+=min(.6,distance(position,cameraPosition)*.0015);",
    color: `{ float across=abs(vHook.x), slab=h21(floor(vec2(vHook.x*2.,vHook.y*.4))), run=h21(floor(vec2(vHook.x*5.,vHook.y*.8-clock*1.6)));
      vec3 deep=mix(vec3(.02,.13,.26),vec3(.09,.32,.50),run*.6), ice=mix(vec3(.30,.60,.78),vec3(.62,.84,.95),slab);
      diffuseColor.rgb=mix(deep,ice,smoothstep(.30,.42,across+slab*.28)); }`,
  })); creek.name = "creek"; creek.receiveShadow = true;
  const bricks = new THREE.Mesh(b.geometry(), plastic()); bricks.name = "dam"; bricks.castShadow = bricks.receiveShadow = true;
  group.add(bricks, creek, new THREE.Mesh(glow.geometry(), glowMat(0xffa63a, 1.6)));
  return { group, solids };
}
