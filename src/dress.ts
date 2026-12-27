import * as THREE from "three";
import { Build } from "./build";
import { CROSSINGS, bed, cover, DAYLIGHT, FORK, GAP, hall, JOIN, LANE, type Line, offset, place, RIDGE, RIM, road, type Rush, shared, STRIP } from "./canyon";
import { campPortrait } from "./icefishers";
import { outdoor, plastic } from "./light";
import { sign } from "./props";
import { arch, BENDS, GLASS, open, ROOF, SHELL, CRYSTAL_RANGE, MOUTH } from "./stunts";
import { nearest, STEP } from "./track";
import { clamp, hash2, lerp, noise, smooth } from "./util";
import { height, type World } from "./world";

const ROUND = 20;
const DEPTH_COLORS = [
  { y: -32, bed: 0x15123f, low: 0x0b0b33, mid: 0x2a2480, top: 0x6a58d6, lamp: 0xb27aff },
  { y: -24, bed: 0x0b4034, low: 0x04332e, mid: 0x0b7060, top: 0x3cc99c, lamp: 0x4dffa0 },
  { y: -19, bed: 0x0a3a55, low: 0x04263f, mid: 0x0b5c86, top: 0x2ba3cf, lamp: 0x55dcff },
  { y: -16, bed: 0xe2cd96, low: 0x1c93ab, mid: 0x4fd0d2, top: 0xd2fff2, lamp: 0xffbf47 },
];
const blend = new THREE.Color();
function hue(y: number, part: Exclude<keyof (typeof DEPTH_COLORS)[number], "y">, into = new THREE.Color()) {
  y = clamp(y, DEPTH_COLORS[0].y, DEPTH_COLORS[DEPTH_COLORS.length - 1].y); const j = DEPTH_COLORS.findIndex((s, k) => k > 0 && s.y >= y), a = DEPTH_COLORS[j - 1], b = DEPTH_COLORS[j];
  return into.set(a[part]).lerp(blend.set(b[part]), smooth(a.y, b.y, y));
}
const hoop = (size: typeof GLASS, n = ROUND) => Array.from({ length: n + 1 }, (_, k) => { const side = -Math.cos((Math.PI * k) / n) * size.wide; return [side, arch(size, side)] as const; });
/** Metres before a bend on the lake where the warnings begin. */
export const WARN = 420;
const shell = (floor: number) => ({ wide: SHELL.wide, high: Math.min(SHELL.high, -0.6 - floor) });

export interface Dress { group: THREE.Group; pulse(clock: number): void }

export function dress(w: World): Dress | null {
  if (w.level.id === "lake") return hairpins(w);
  if (!w.cast) return null;
  return w.cast.tubes.length ? underIce(w, w.cast.tubes) : w.cast.rush ? overCanyon(w, w.cast.rush) : null;
}

function underIce(w: World, tubes: [number, number][]): Dress {
  const t = w.track, group = new THREE.Group(), ribs = new Build(), glow = new Build(), face = new Build(), gems = new Build(), lamp = (i: number) => hue(t.y[i], "lamp").getHex();
  const spot = (i: number, side: number, up: number): [number, number, number] => [t.x[i] - t.tz[i] * side, t.y[i] + up, t.z[i] + t.tx[i] * side];
  const sheet = (rows: [number, number, number][][], tint: (row: number, k: number) => THREE.Color, m: THREE.Material) => {
    const n = rows[0].length, g = new THREE.BufferGeometry(), idx: number[] = [];
    for (let r = 1; r < rows.length; r++) for (let k = 1; k < n; k++) { const a = (r - 1) * n + k - 1, b = a + n; idx.push(a, b, a + 1, a + 1, b, b + 1); }
    g.setAttribute("position", new THREE.Float32BufferAttribute(rows.flat(2), 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(rows.flatMap((row, r) => row.flatMap((_, k) => tint(r, k).toArray())), 3)); g.setIndex(idx); g.computeVertexNormals();
    const mesh = new THREE.Mesh(g, m); group.add(mesh); return mesh;
  };
  const water = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, fog: false }), glass = new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, opacity: 0.2, roughness: 0.05, side: THREE.DoubleSide, depthWrite: false });
  const lid = outdoor(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.12, side: THREE.DoubleSide }));
  const tone = new THREE.Color(), next = new THREE.Color(), pale = new THREE.Color(0xa8e6ff), clear = new THREE.Color(0x74cdf2);
  for (const [a, b] of tubes) {
    const at: number[] = []; for (let i = a; i < b; i += 4) at.push(i); at.push(b);
    const bed = (i: number, s: number) => [s * GLASS.wide + s * 0.3, s * 24].map(side => spot(i, side, Math.abs(side) > 20 ? 0.4 + 0.7 * noise(i * 0.09, side) : 0.25));
    sheet(at.map(i => [...bed(i, -1), ...hoop(shell(t.y[i])).map(([s, up]) => spot(i, s, up)), ...bed(i, 1).reverse()]), (r, k) => {
      const y = t.y[at[r]], up = Math.sin((Math.PI * (k - 2)) / ROUND), ray = 0.85 + 0.3 * noise(r * 0.7, k * 0.8); if (k < 2 || k > ROUND + 2) return hue(y, "bed", tone).multiplyScalar(ray);
      return hue(y, "low", tone).lerp(hue(y, "mid", next), smooth(0, 0.6, up)).lerp(hue(y, "top", next), smooth(0.7, 1, up) * 0.7).multiplyScalar(ray);
    }, water);
    sheet(at.map(i => hoop(GLASS).map(([s, up]) => spot(i, s, up))), (r, k) => ((r >> 1) + (k >> 1)) % 2 ? pale : clear, glass).renderOrder = 2;
    const roof = sheet(at.map(i => Array.from({ length: 25 }, (_, k) => { const [x, , z] = spot(i, (k / 12 - 1) * ROOF.wide, 0); return [x, 0.05, z] as [number, number, number]; })), (r, k) => tone.set(noise(r * 0.5 + a, k * 0.45) > 0.6 ? 0xe9f1fb : 0x5b9fbe).multiplyScalar(0.92 + 0.16 * hash2(r + a, k)), lid);
    roof.castShadow = roof.receiveShadow = true;
    for (let i = a + 6, k = 0; i < b - 3; i += 14, k++) { const p = hoop({ wide: GLASS.wide - 0.25, high: GLASS.high - 0.2 }, 14).map(([s, up]) => spot(i, s, up)); for (let q = 1; q < p.length; q++) (k % 2 ? ribs : glow).bar(p[q - 1], p[q], k % 2 ? 0.55 : 0.2, k % 2 ? 0.4 : 0.16, k % 2 ? 0xbdeaff : lamp(i)); }
    for (const s of [-1, 1]) for (let i = a; i < b - 4; i += 5) glow.bar(spot(i, s * (GLASS.wide - 0.9), 0.35), spot(i + 4, s * (GLASS.wide - 0.9), 0.35), 0.16, 0.16, lamp(i));
    signpost(a, b);
    for (const [i, out] of [[a, -1], [b, 1]]) {
      const inner = hoop(GLASS, 16), top = 2.2 - t.y[i], far = SHELL.wide + 5, tall = Math.round(top / 4.3);
      for (let k = 1; k < inner.length; k++) { const [s0, u0] = inner[k - 1], [s1, u1] = inner[k], c = 0x8fd6ee; for (let y = 0; y < tall; y++) { const f = (s: number, u: number, e: number) => { const roofed = top - 1.1 * Math.abs(s / GLASS.wide) ** 2; return lerp(u, roofed, e / tall); }; block(face, i, out, [[s0, f(s0, u0, y)], [s1, f(s1, u1, y)], [s1, f(s1, u1, y + 1)], [s0, f(s0, u0, y + 1)]], (y + k) % 2 ? c : 0xc4ecf8); } }
      for (const s of [-1, 1]) for (let y = 0; y < tall; y++) for (let x = 0; x < 3; x++) { const q = (n: number) => s * lerp(GLASS.wide, far, n / 3), h = (n: number, e: number) => ((top - 1.1 - n * 0.35) * e) / tall; block(face, i, out, [[q(x), h(x, y)], [q(x + 1), h(x + 1, y)], [q(x + 1), h(x + 1, y + 1)], [q(x), h(x, y + 1)]], (x + y) % 2 ? 0x8fd6ee : 0xc4ecf8); }
      const ring = hoop({ wide: GLASS.wide + 0.2, high: GLASS.high + 0.2 }, 24).map(([s, up]) => { const p = spot(i, s, up); return [p[0] + t.tx[i] * out * MOUTH.ring, p[1], p[2] + t.tz[i] * out * MOUTH.ring] as [number, number, number]; });
      for (let k = 1; k < ring.length; k++) glow.bar(ring[k - 1], ring[k], 0.5, 0.5, lamp(i));
    }
  }
  for (let i = 0; i < t.n; i += 14) if (t.y[i] < -3 && !w.cast!.tube[i] && !open(w.cast, i)) for (const s of [-1, 1]) glow.bar(spot(i, s * (GLASS.wide + 0.5), 0), spot(i, s * (GLASS.wide + 0.5), 4), 0.5, 0.5, lamp(i));
  for (let d = CRYSTAL_RANGE[0], k = 0; d < CRYSTAL_RANGE[1]; d += 3.2, k++) for (const s of [-1, 1]) for (let q = 0; q < 2; q++) crystal(Math.round(d / STEP), s, k * 4 + q * 2 + (s > 0 ? 1 : 0));
  function signpost(a: number, b: number) {
    for (let i = a + 6; i < b - 6; i += 14) if (Math.abs(t.curve[i]) > 0.003) { const side = -Math.sign(t.curve[i]) * (GLASS.wide - 0.75); for (const k of [i, i + 2]) for (const up of [1.6, 4.8]) glow.bar(spot(k, side, up), spot(k + 1, side, 3.2), 0.3, 0.4, lamp(i)); }
  }
  function crystal(i: number, s: number, id: number) {
    const r = (n: number) => hash2(id, n), [x, y, z] = spot(i, s * lerp(20.6, 26.5, r(20)), 0), [lx, , lz] = spot(i, s, 0), out = lerp(-1, 1.4, r(21)), long = 1.5 + 4 * r(22) ** 2, wide = 0.35 + long * 0.13;
    const lean = [(lx - t.x[i]) * out, (lz - t.z[i]) * out], at = (k: number, up: number): [number, number, number] => [x + lean[0] * up + Math.cos((k * Math.PI) / 3) * wide, y + long * up, z + lean[1] * up + Math.sin((k * Math.PI) / 3) * wide];
    const tint = [0xff7ad9, 0xa98bff, 0x6ff3ff, 0xffffff, 0xffd45e][Math.floor(r(23) * 5)];
    for (let k = 0; k < 6; k++) gems.put([at(k, 0), at(k + 1, 0), at(k + 1, 0.7), at(k, 0.7), [x + lean[0], y + long, z + lean[1]]], [[0, 1, 2, 3], [3, 2, 4]], tone.set(tint).multiplyScalar(0.45 + 0.55 * hash2(k, 5)).getHex());
  }
  function block(b: Build, i: number, out: number, q: [number, number][], color: number) {
    const p = (d: number) => q.map(([s, up]) => { const [x, y, z] = spot(i, s, up); return [x + t.tx[i] * d, y, z + t.tz[i] * d] as [number, number, number]; });
    b.put([...p(-0.2 * out), ...p(MOUTH.face * out)], [[0, 1, 2, 3], [7, 6, 5, 4], [0, 4, 5, 1], [1, 5, 6, 2], [2, 6, 7, 3], [3, 7, 4, 0]], color);
  }
  const wall = plastic({ side: THREE.DoubleSide, emissive: 0x1a6f94, emissiveIntensity: 0.35 }), lit = new THREE.MeshBasicMaterial({ vertexColors: true });
  group.add(new THREE.Mesh(face.geometry(), wall), new THREE.Mesh(ribs.geometry(), plastic({ emissive: 0x2b86a8, emissiveIntensity: 0.45 })), new THREE.Mesh(glow.geometry(), lit), new THREE.Mesh(gems.geometry(), new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide })));

  const SHOALS = 32, FISH = 11, total = tubes.reduce((sum, [a, b]) => sum + b - a, 0), homes = Array.from({ length: SHOALS }, (_, q) => { let at = ((q + 0.5) * total) / SHOALS; for (const [a, b] of tubes) { if (at < b - a) return { a, b, at }; at -= b - a; } throw Error("no tunnel"); });
  const wag = { value: 0 }, m = new THREE.Matrix4(), turn = new THREE.Quaternion(), upward = new THREE.Vector3(0, 1, 0), where = new THREE.Vector3(), size = new THREE.Vector3();
  const schools = [0, 1, 2, 3].map(kind => {
    const g = campPortrait(kind), skin = new THREE.MeshLambertMaterial({ vertexColors: true, emissive: 0x2a6a80, emissiveIntensity: 0.9 });
    skin.onBeforeCompile = s => { s.uniforms.wag = wag; s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nuniform float wag;").replace("#include <begin_vertex>", "#include <begin_vertex>\nfloat tail = max(0., position.z); transformed.x += sin(wag*9. - position.z*2.4 + float(gl_InstanceID)*1.7)*.13*tail*tail;"); };
    const mesh = new THREE.InstancedMesh(g, skin, (SHOALS / 4) * FISH); mesh.frustumCulled = false; group.add(mesh); return mesh;
  });
  const swim = (clock: number) => {
    wag.value = clock;
    homes.forEach(({ a, b, at }, q) => {
      const own = (n: number) => hash2(q, n), way = own(1) < 0.72 ? 1 : -1, pace = (3 + own(3) * 6) * way, round = 0.1 + 0.8 * own(5), long = b - a - 16;
      for (let k = 0; k < FISH; k++) {
        const id = q * 100 + k, r = (n: number) => hash2(id, n), s = (((at + r(2) * 9 + (clock * pace) / STEP) % long) + long) % long + a + 8, i = Math.floor(s), f = s - i, floor = lerp(t.y[i], t.y[i + 1], f), outer = shell(floor);
        const turnBy = Math.PI * (round + 0.07 * (r(5) - 0.5)) + Math.sin(clock * 0.5 + id) * 0.02, mix = 0.35 + 0.3 * r(6), mid = { wide: lerp(GLASS.wide, outer.wide, mix), high: lerp(GLASS.high, outer.high, mix) };
        const side = -Math.cos(turnBy) * mid.wide, up = Math.max(0.9, arch(mid, side)) + Math.sin(clock * 1.3 + id) * 0.15;
        where.set(lerp(t.x[i], t.x[i + 1], f) - t.tz[i] * side, floor + up, lerp(t.z[i], t.z[i + 1], f) + t.tx[i] * side);
        schools[q % 4].setMatrixAt((q >> 2) * FISH + k, m.compose(where, turn.setFromAxisAngle(upward, Math.atan2(-t.tx[i] * way, -t.tz[i] * way) + Math.sin(clock * 1.1 + id) * 0.12), size.setScalar(1.4 + r(4) ** 2 * 1.7)));
      }
    });
    for (const mesh of schools) mesh.instanceMatrix.needsUpdate = true;
  };
  swim(0);
  return { group, pulse(clock) { swim(clock); lit.color.setScalar(1.9 + 0.25 * Math.sin(clock * 2)); } };
}

function hairpins(w: World): Dress {
  const t = w.track, group = new THREE.Group(), arrows = new Build(), lamps = new Build(), wood = new Build();
  const at = (b: Build, i: number, side: number, up: number) => {
    const x = t.x[i] - t.tz[i] * side, z = t.z[i] + t.tx[i] * side;
    return b.at(x, height(w, x, z) + up, z, Math.atan2(-t.tx[i], -t.tz[i]));
  };
  const panel = new THREE.PlaneGeometry(18, 6.75);
  BENDS.forEach(([east, north], k) => {
    const bend = nearest(t, east, -north), way = t.curve[bend + Math.round(120 / STEP)] > 0 ? 1 : -1, home = k === BENDS.length - 1;
    const start = bend - Math.round(WARN / STEP), yaw = Math.atan2(-t.tx[start], -t.tz[start]);
    const title = `${home ? "LONG BEND" : "HAIRPIN"} ${way > 0 ? "RIGHT" : "LEFT"}`;
    const map = sign(title, home ? "EASE OFF" : "BRAKE NOW", "#be2315", "#ffffff", 640, 240);
    const face = new THREE.MeshBasicMaterial({ map });
    for (const side of [-1, 1]) {
      const d = side * (t.half[start] + 12), x = t.x[start] - t.tz[start] * d, z = t.z[start] + t.tx[start] * d, y = height(w, x, z);
      wood.at(x, y, z, yaw).box(0, 3.5, -.32, 18.6, 7.35, .5, 0x15181d, true);
      for (const post of [-6, 6]) wood.box(post, -.5, -.32, .9, 4, .9, 0x5e3921);
      const board = new THREE.Mesh(panel, face);
      board.position.set(x, y + 7.18, z); board.rotation.y = yaw; group.add(board);
    }
    for (let d = WARN - 20; d > 0; d -= 40) {
      const i = bend - Math.round(d / STEP);
      for (let q = 0; q < 7; q++) for (const s of [-1, 1]) at(arrows, i, 0, .09).box(way * (3 - q * .95), 0, s * q * .95, 1.1, .1, 1.1, d > WARN / 2 ? 0xff8a1f : 0xff3322);
      for (const s of [-1, 1]) {
        const side = s * (t.half[i] + 3.6);
        at(wood, i, side, 0).box(0, -1, 0, .6, 2.8, .6, 0x2a2f38).box(0, 1.8, 0, 3.8, 3, .4, 0x15181d, true);
        at(lamps, i, side, 0);
        for (let q = 0; q < 3; q++) for (const up of q ? [-1, 1] : [0]) lamps.box(way * (.9 - q * .6), 3 + up * q * .5, .3, .7, .6, .2, 0xff3322);
      }
    }
  });
  const pace = new THREE.MeshBasicMaterial({ vertexColors: true }), steady = new THREE.MeshBasicMaterial({ vertexColors: true }), solid = new THREE.Mesh(wood.geometry(), plastic({}, .45));
  steady.color.setScalar(2.4); solid.castShadow = true;
  group.add(solid, new THREE.Mesh(arrows.geometry(), pace), new THREE.Mesh(lamps.geometry(), steady));
  return { group, pulse(clock) { pace.color.setScalar(1.5 + .9 * Math.sin(clock * 9)); } };
}

const GRANITE = [0xaaadb6, 0xaaadb6, 0x979ca6, 0x979ca6, 0xbbaba0, 0xced1d8];
type Point = [number, number, number];
interface CanyonParts { arrows: Build; lamps: Build; wood: Build; rock: Build; snow: Build; boards: { at: number[]; uv: number[]; idx: number[] }[] }
/** One line of one crossing. `mid` is the middle of its lane and `y` its road, both `d` metres past the lip. */
interface CanyonLane { c: number; k: number; line: Line; mid(d: number): number; y(d: number): number; at(d: number, u: number, y: number): Point; yaw: number }

function overCanyon(w: World, rush: Rush): Dress {
  const parts: CanyonParts = { arrows: new Build(), lamps: new Build(), wood: new Build(), rock: new Build(), snow: new Build(), boards: CROSSINGS[0].lines.map(() => ({ at: [], uv: [], idx: [] })) };
  CROSSINGS.forEach((X, c) => {
    const yaw = (-X.way * Math.PI) / 2, at = (d: number, u: number, y: number): Point => { const p = place(X, d, u); return [p.x, y, p.z]; }, fork = road(rush, c, FORK[0]);
    for (const s of [-1, 1]) { const [x, , z] = at(FORK[0] - 40, s * 19.5, 0); parts.wood.at(x, height(w, x, z), z, yaw).box(0, -1, 0, 1.2, 17 + fork - height(w, x, z), 1.2, 0x5e3921); }
    X.lines.forEach((line, k) => {
      const lane: CanyonLane = { c, k, line, yaw, at, mid: d => offset(line, d), y: d => road(rush, c, d) + bed(line, d) };
      addBoard(parts, lane, FORK[0] - 40, (k - 1) * 12.4, fork + 11, 11.6, 4.4);
      addRunUp(parts, lane); addShelf(parts, lane);
      addPortal(parts, lane, line.mouth, -1); if (k === RIDGE) addPortal(parts, lane, DAYLIGHT, 1);
      const rows: number[] = []; for (let d = line.mouth; d < DAYLIGHT; d += d < JOIN[0] ? 6.4 : 3.2) rows.push(d); rows.push(DAYLIGHT);
      addLining(parts, lane, rows); addSnowLid(parts, lane, rows);
    });
  });
  return canyonMeshes(parts);
}
const put = (b: Build, { at, yaw }: CanyonLane, d: number, u: number, y: number) => b.at(...at(d, u, y), yaw);
const quad = (b: Build, corners: Point[], color: number) => b.at().put(corners, [[0, 1, 2, 3]], color);
const stone = ({ c, k }: CanyonLane, q: number, row: number) => GRANITE[Math.floor(hash2(q + k * 20 + c * 90, row) * GRANITE.length)];
function addBoard({ boards, wood }: CanyonParts, lane: CanyonLane, d: number, u: number, y: number, wide: number, high: number) {
  const { at: p, uv, idx } = boards[CROSSINGS[0].lines.findIndex(l => l.color === lane.line.color)], o = p.length / 3;
  for (const [a, e] of [[-1, 0], [1, 0], [1, 1], [-1, 1]]) { p.push(...lane.at(d - 0.3, u + (a * wide) / 2, y + e * high)); uv.push((a + 1) / 2, e); } idx.push(o, o + 1, o + 2, o, o + 2, o + 3);
  put(wood, lane, d, u, y - 0.25).box(0, 0, 0, wide + 0.6, high + 0.5, 0.5, 0x15181d);
}
function addRunUp(parts: CanyonParts, lane: CanyonLane) {
  const { arrows, lamps, wood } = parts, { line: l, mid, y } = lane;
  addBoard(parts, lane, -STRIP - 12, mid(-STRIP), y(-STRIP) + 11, 24, 4.8); for (const s of [-1, 1]) put(wood, lane, -STRIP - 12, mid(-STRIP) + s * (LANE + 1.6), y(-STRIP)).box(0, -1, 0, 1.1, 17, 1.1, 0x5e3921);
  for (let d = -STRIP; d < -l.run - 8; d += 24) for (const s of [-1, 1]) for (let q = 0; q < 8; q++) put(arrows, lane, d - q * 0.62, mid(d), y(d) + 0.09).box(s * (0.5 + q * 0.95), 0, 0, 0.9, 0.1, 0.8, d % 48 ? l.color : 0xffffff);
  for (let d = -STRIP; d < -4; d += 24) for (const s of [-1, 1]) { put(wood, lane, d, mid(d) + s * (LANE + 1), y(d)).box(0, -1, 0, 0.5, 3.2, 0.5, 0x2a2f38); put(lamps, lane, d, mid(d) + s * (LANE + 1), y(d) + 2.2).box(0, 0, 0, 0.7, 0.7, 0.7, l.color); }
  for (const s of [-1, 1]) { put(wood, lane, -1.6, mid(0) + s * (LANE + 0.8), y(-1.6)).box(0, -3, 0, 1.4, 12, 1.4, 0x2a2f38, true); put(lamps, lane, -1.6, mid(0) + s * (LANE + 0.8), y(-1.6) + 9).box(0, 0, 0, 1.2, 1.2, 1.2, l.color); }
}
function addShelf({ lamps }: CanyonParts, lane: CanyonLane) {
  const { line: l, mid, y, at } = lane, inner = LANE + 0.3, outer = LANE + 0.9, up = y(GAP) + 0.12;
  put(lamps, lane, GAP - 0.2, mid(GAP), y(GAP)).box(0, -2.6, 0, LANE * 2, 2.4, 0.3, l.color);
  for (const s of [-1, 1]) {
    quad(lamps, [at(GAP, mid(GAP) + s * inner, up), at(GAP, mid(GAP) + s * outer, up), at(l.mouth, mid(GAP) + s * outer, up), at(l.mouth, mid(GAP) + s * inner, up)], l.color);
    for (let d = GAP + 2; d < l.mouth; d += 12) put(lamps, lane, d, mid(d) + s * (LANE + 0.7), y(d)).box(0, 0, 0, 0.5, 3.4, 0.5, l.color);
  }
}
/** The rock face round a tunnel's end, and the lit arch on it. `out` is the way out of the rock. */
function addPortal({ rock, lamps }: CanyonParts, lane: CanyonLane, d: number, out: 1 | -1) {
  const { c, line, mid, y, at } = lane, cut = hall(line, d), face = d + out * 0.05;
  const roof = (v: number) => { const n = cut.findIndex(p => p[0] >= v); return n > 0 ? lerp(cut[n - 1][1], cut[n][1], (v - cut[n - 1][0]) / Math.max(1e-3, cut[n][0] - cut[n - 1][0])) : 0; };
  for (let q = -5; q < 5; q++) {
    const a = q * 2.96, b = a + 2.96, A = y(d) + roof(a), B = y(d) + roof(b), top = RIM + cover(c, d, mid(d) + a + 1.48) + 0.8, rows = Math.ceil((top - Math.min(A, B)) / 1.92), rise = (from: number, r: number) => lerp(from, top, r / rows);
    for (let r = 0; r < rows; r++) quad(rock, [at(face, mid(d) + a, rise(A, r)), at(face, mid(d) + b, rise(B, r)), at(face, mid(d) + b, rise(B, r + 1)), at(face, mid(d) + a, rise(A, r + 1))], stone(lane, q, r + d));
  }
  const rim = cut.map(([u, up]) => at(d + out * 0.5, mid(d) + u * 1.03, y(d) + up * 1.03 + 0.2));
  for (let q = 1; q < rim.length; q++) lamps.at().bar(rim[q - 1], rim[q], 0.7, 0.7, out < 0 ? line.color : 0xffffff);
}
function addLining({ rock, lamps }: CanyonParts, lane: CanyonLane, rows: number[]) {
  const { c, k, line, mid, y, at } = lane, glow = (d: number) => d > 1000 ? 0xffffff : line.color;
  for (let r = 1; r < rows.length; r++) {
    const a = rows[r - 1], b = rows[r], half = (a + b) / 2, sides = a < JOIN[0] ? 14 : 28, A = hall(line, a, sides), B = hall(line, b, sides);
    const gone = (d: number, [u, up]: readonly [number, number]) => shared(c, k, d, mid(d) + u, bed(line, d) + up), wall = (d: number, [u, up]: readonly [number, number], scale = 1) => at(d, mid(d) + u * scale, y(d) + up * scale);
    for (let q = 1; q < A.length; q++) {
      if (gone(a, A[q - 1]) && gone(a, A[q]) && gone(b, B[q - 1]) && gone(b, B[q])) continue;
      quad(rock, [wall(a, A[q - 1]), wall(b, B[q - 1]), wall(b, B[q]), wall(a, A[q])], stone(lane, q, r));
      if (r % (sides / 3.5) === 2) lamps.at().bar(wall(a, A[q - 1], 0.985), wall(a, A[q], 0.985), 0.35, 0.3, glow(a));
    }
    for (const s of [-1, 1]) if (!shared(c, k, half, mid(half) + s * (LANE + 0.7), bed(line, half) + 0.3)) put(lamps, lane, half, mid(half) + s * (LANE + 0.7), y(half) + 0.25).box(0, 0, 0, 0.3, 0.3, 3, glow(half));
  }
}
function addSnowLid({ snow }: CanyonParts, { c, k, mid, at }: CanyonLane, rows: number[]) {
  const top = (d: number, n: number) => { const u = mid(d) + n * 5.4; return at(d, u, RIM + cover(c, d, u) + 0.2); };
  for (let r = 1; r < rows.length; r++) for (let q = -3; q < 3; q++) quad(snow, [top(rows[r - 1], q), top(rows[r - 1], q + 1), top(rows[r], q + 1), top(rows[r], q)], hash2(r, q + k * 9) > 0.8 ? 0xe6ecf6 : 0xf6f8fd);
}
function canyonMeshes({ arrows, lamps, wood, rock, snow, boards }: CanyonParts): Dress {
  const group = new THREE.Group();
  boards.forEach(({ at, uv, idx }, k) => {
    const l = CROSSINGS[0].lines[k], map = sign(l.name.toUpperCase(), `${l.low} TO ${l.high} MPH`, `#${l.color.toString(16).padStart(6, "0")}`, "#15181d", 1024, 220), g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(at, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
    group.add(new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map, emissiveMap: map, emissive: 0xffffff, emissiveIntensity: 0.5, roughness: 0.4, side: THREE.DoubleSide })));
  });
  const glow = () => new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }), pace = glow(), steady = glow(); steady.color.setScalar(2.2);
  const solid = new THREE.Mesh(wood.geometry(), plastic({}, 0.45)), lid = new THREE.Mesh(snow.geometry(), plastic({ side: THREE.DoubleSide })); solid.castShadow = lid.castShadow = lid.receiveShadow = true;
  group.add(solid, lid, new THREE.Mesh(rock.geometry(), plastic({ side: THREE.DoubleSide, emissive: 0x39506b, emissiveIntensity: 0.35 })), new THREE.Mesh(arrows.geometry(), pace), new THREE.Mesh(lamps.geometry(), steady));
  return { group, pulse(clock) { pace.color.setScalar(clamp(1.5 + Math.sin(clock * 9), 0.6, 2.6)); } };
}
