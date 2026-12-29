import { expect, test } from "bun:test";
import { type InstancedMesh, PerspectiveCamera, Vector3 } from "three";
import { Flight } from "../src/flight";
import { bakeLand } from "../src/light";
import { optics } from "../src/optics";
import { scatterSets } from "../src/props";
import { freeStart, realistic } from "../src/real";
import { idle, makeSled, Sim } from "../src/sim";
import { hash2 } from "../src/util";
import { buildWorld, height, ICE, kindAt, PAD, ROAD, type World } from "../src/world";

const CELL = 2.4, SIDE = 200, WEST = -240, NEAR = 98;
function packed(rows: number[][], delta2: boolean) {
  const q = rows.map(r => r.map(v => Math.round((v + 520) * 16))), wide = q[0].length, n = q.length * wide, out = new Uint8Array(2 * n);
  const step = (j: number, i: number) => q[j][i] - (i ? q[j][i - 1] : 0);
  for (let j = 0; j < q.length; j++) for (let i = 0; i < wide; i++) {
    let d = delta2 ? step(j, i) - (j ? step(j - 1, i) : 0) : i ? step(j, i) : q[j][0] - (j ? q[j - 1][0] : 0);
    if (delta2) d = (d << 1) ^ (d >> 31);
    out[j * wide + i] = d & 255; out[n + j * wide + i] = (d >> 8) & 255;
  }
  return out;
}
const table = (cols: number, rows: number, f: (i: number, j: number) => number) => Array.from({ length: rows }, (_, j) => Array.from({ length: cols }, (_, i) => f(i, j)));
const coarse = (x: number) => 100 + (x - WEST) * 0.1;
interface Tree { x: number; z: number; aspen?: boolean; size: number; width?: number }
interface Made { detail?: { col: number; row: number; cols: number; rows: number; at: (i: number, j: number) => number }; wet?: number; trees?: Tree[]; yards?: [number, number, number, number?][] }
function make({ detail, wet, trees = [], yards = [] }: Made = {}): World {
  const lake = new Uint8Array(SIDE * SIDE / 8); if (wet !== undefined) lake[wet >> 3] |= 128 >> (wet & 7);
  const parts: Record<string, Uint8Array> = {
    near: packed(table(NEAR, NEAR, i => coarse(WEST + i * 5)), true), far: packed(table(512, 512, () => 140), false), lake,
    treePos: new Uint8Array(Int16Array.from(trees.flatMap(t => [t.x * 3, -t.z * 3])).buffer), treeKind: Uint8Array.from(trees, t => +!!t.aspen), treeSize: Uint8Array.from(trees, t => t.size),
  };
  if (trees.some(t => t.width !== undefined)) parts.treeWidth = Uint8Array.from(trees, t => t.width ?? 0);
  if (detail) parts.detail = packed(table(detail.cols, detail.rows, detail.at), true);
  const grid = { cols: SIDE, rows: SIDE, x0: WEST, z0: WEST, step: 5, nx: NEAR, nz: NEAR, cell: CELL, treeScale: 3, delta2: true, ...(detail && { detail: { col: detail.col, row: detail.row, cols: detail.cols, rows: detail.rows } }) };
  const where: Record<string, [number, number, string]> = {}, blob: number[] = [];
  for (const [k, a] of Object.entries(parts)) { while (blob.length % 4) blob.push(0); where[k] = [blob.length, k === "treePos" ? a.length / 2 : a.length, ""]; for (const v of a) blob.push(v); }
  let text = JSON.stringify({ lake: 0, iceAt: 0, base: -520, nearScale: 16, farScale: 16, grid, roads: [], creek: [], parts: where }); while (text.length % 4) text += " ";
  const raw = new Uint8Array(4 + text.length + blob.length); new DataView(raw.buffer).setUint32(0, text.length, true); raw.set(new TextEncoder().encode(text), 4); raw.set(blob, 4 + text.length);
  return buildWorld(raw.buffer, { ...realistic("circuit"), loop: [[-60, -60], [-30, -60], [-30, -30]], hills: [], tents: [], calves: [], animals: [], yards });
}
const cell = (w: World, i: number, j: number) => w.h[j * SIDE + i], east = (i: number) => WEST + (i + 0.5) * CELL;

test("a dense patch gives each of its own cells its surveyed height and leaves the land around it alone", () => {
  const at = (i: number, j: number) => 200 + i * 3 + j * 0.5 + (i === 4 && j === 2 ? 9 : 0), wet = 45 * SIDE + 133;
  const w = make({ detail: { col: 130, row: 42, cols: 12, rows: 7, at }, wet });
  for (let j = 0; j < 7; j++) for (let i = 0; i < 12; i++) if ((42 + j) * SIDE + 130 + i !== wet) expect(cell(w, 130 + i, 42 + j)).toBeCloseTo(at(i, j), 4);
  expect(w.h[wet]).toBe(0); expect(w.kind[wet]).toBe(ICE);
  for (const [i, j] of [[129, 42], [142, 48], [130, 41], [141, 49]]) expect(cell(w, i, j)).toBeCloseTo(coarse(east(i)), 0);
});
test("a patch on the rim still meets the far land there", () => {
  const w = make({ detail: { col: 0, row: 90, cols: 80, rows: 4, at: () => 300 } });
  expect(cell(w, 0, 91)).toBeCloseTo(140, 3); expect(cell(w, 60, 91)).toBeCloseTo(300, 3);
});
test("a yard meets the hill in 14 metres, or in its own fourth number", () => {
  const w = make({ yards: [[80, 80, 5, 6], [80, -80, 5]] }), off = (z: number, d: number) => { const i = Math.floor((80 + d - WEST) / CELL), j = Math.floor((z - WEST) / CELL); return Math.abs(cell(w, i, j) - coarse(east(i))); };
  for (const z of [-80, 80]) expect(off(z, 3)).toBeGreaterThan(0.2);
  expect(off(-80, 13)).toBeLessThan(0.05); expect(off(80, 13)).toBeGreaterThan(0.1);
});

const TREES: Tree[] = [{ x: 60, z: 60, size: 192, width: 96 }, { x: 80, z: 60, size: 136, width: 160, aspen: true }, { x: 60, z: 90, size: 0, width: 96 }, { x: 80, z: 90, size: 96, width: 0 }];
const find = (w: World, x: number, z: number) => w.trees.x.findIndex((a, i) => Math.abs(a - x) < 0.01 && Math.abs(w.trees.z[i] - z) < 0.01);
test("measured trees have their own height and girth, and one without either is not there", () => {
  const w = make({ trees: TREES }), t = w.trees, pine = find(w, 60, 60), aspen = find(w, 80, 60);
  expect([t.size[pine] * 12, t.width![pine]]).toEqual([24, 0.75]); expect([t.size[aspen] * 8.5, t.width![aspen]]).toEqual([17, 1.25]);
  expect(find(w, 60, 90)).toBe(-1); expect(find(w, 80, 90)).toBe(-1);
  const garage = find(w, Math.fround(-12.8), Math.fround(10.8)); expect(t.size[garage]).toBeCloseTo(2.15, 5); for (let i = 2; i < t.n; i++) expect(t.width![i]).toBe(t.size[i]);
});
test("a survey without girths keeps the old trees", () => {
  const t = make({ trees: TREES.map(({ width: _, ...a }) => a) }).trees;
  expect(t.width).toBeUndefined(); TREES.forEach((a, i) => expect(t.size[i]).toBeCloseTo(0.75 + (a.size / 255) * 0.5 + hash2(i, 3) * 0.45, 5));
});

function pine(x: number, z: number, size: number, width?: number, kind = 0) {
  const one = (v: number) => Float32Array.of(v), gone = one(0), set = scatterSets({ track: { open: true, n: 0 }, trees: { n: 1, x: one(x), y: one(0), z: one(z), size: one(size), ...(width === undefined ? {} : { width: one(width) }), kind: Uint8Array.of(kind), gone, now: 0 } } as unknown as World)[kind];
  const cam = new PerspectiveCamera(62, 1.6, 0.4, 16000); cam.position.set(0, 4.7, 7.5); cam.lookAt(0, 4.7, -100); cam.updateMatrixWorld();
  return { gone, look(time = 0, rider: Vector3 | null = null) {
    set.update(cam, time); set.reveal(cam.position, rider); const level = set.group.children.findIndex(m => (m as InstancedMesh).count > 0); if (level < 0) return null;
    const mesh = set.group.children[level] as InstancedMesh; if (level === 0) (mesh.onBeforeRender as () => void)(); const a = mesh.instanceMatrix.array;
    return mesh.count ? { level, high: a[5], x: Math.hypot(a[0], a[2]), z: Math.hypot(a[8], a[10]) } : null;
  } };
}
test("every detail level draws a tree at its own height and girth, also while it grows back", () => {
  for (const [kind, far] of [[0, [40, 150, 500, 1500]], [1, [40, 500]]] as const) far.forEach((d, level) => {
    const p = pine(0, -d, 1.5, 0.5, kind), full = p.look()!; expect(full.level).toBe(level); expect(full.high).toBeCloseTo(1.5); expect(full.x).toBeCloseTo(0.5); expect(full.z).toBeCloseTo(0.5);
    p.gone[0] = 10; expect(p.look(9)).toBeNull(); const young = p.look(10.2)!; expect(young.high).toBeGreaterThan(0.1); expect(young.high).toBeLessThan(1.4); expect(young.high / young.x).toBeCloseTo(3); expect(p.look(11)!.high).toBeCloseTo(1.5);
    const old = pine(0, -d, 1.5, undefined, kind).look()!; expect([old.high, old.x, old.z].map(v => +v.toFixed(4))).toEqual([1.5, 1.5, 1.5]);
  });
});
test("a low wide tree stays drawn while its branches are in view", () => {
  const side = (7.5 + 100) * Math.tan((31 * Math.PI) / 180) * 1.6 + 5;
  expect(pine(side, -100, 0.3, 1.9).look()).not.toBeNull(); expect(pine(side, -100, 0.3, 0.3).look()).toBeNull();
});
test("a slim tree beside the line to the rider does not have to be hidden", () => {
  const rider = new Vector3(0, 0, -10); expect(pine(2, 1, 1.4).look(0, rider)).toBeNull(); expect(pine(2, 1, 1.4, 0.4).look(0, rider)).not.toBeNull();
});

test("Realistic has room for more far trees, and the other courses for as many as before", () => {
  const n = 33_000, room = (open: boolean, kind: number) => { const col = () => new Float32Array(n); const set = scatterSets({ track: { open, n: 0 }, trees: { n, x: col(), y: col(), z: col(), size: col().fill(1), kind: new Uint8Array(n).fill(kind), gone: col(), now: 0 } } as unknown as World)[kind]; return set.group.children.map(m => (m as InstancedMesh).instanceMatrix.count); };
  expect(room(true, 0)).toEqual([800, 3000, 20000, 32000]); expect(room(false, 0)).toEqual([800, 3000, 20000, 20000]);
  expect(room(true, 1)).toEqual([700, 6000]); expect(room(false, 1)).toEqual([700, 4000]);
});

const wood = (width: number, x = 60) => make({ trees: [{ x, z: 60, size: 192, width: width * 128 }] });
test("a sled hits the trunk it sees: a slim tall tree leaves room and costs less than a stout one", () => {
  const ride = (width: number, dx: number) => { const w = wood(width), sim = new Sim(w), s = makeSled(0, { human: 0 }); sim.startRide([s]); sim.put(s, 60 + dx, 60, 0); s.vz = -20; sim.step([idle()]); return { hit: sim.events.find(e => e.name === "smash"), speed: Math.hypot(s.vx, s.vz) }; };
  expect(ride(0.5, 1.8).hit).toBeUndefined(); expect(ride(1.75, 1.8).hit).toBeDefined(); expect(ride(0.5, 0.2).speed).toBeGreaterThan(ride(1.75, 0.2).speed + 3);
});
test("a flyer meets a crown as wide as it is drawn, wherever it stands", () => {
  const fly = (width: number, dx: number, up: number, x = 60) => { const w = wood(width, x), f = new Flight(30, -1); f.step({ x: x + dx, z: 60, y: height(w, x, 60) + up, yaw: 0, vx: 0, vy: 0, vz: 0 }, { ...idle(), throttle: 1 }, 1 / 240, w, []); return f.hit; };
  expect(fly(0.5, 3, 6)).toBeNull(); expect(fly(1.75, 3, 6)).not.toBeNull(); expect(fly(1.75, -4.5, 3, 57)).not.toBeNull();
  expect(fly(0.5, 0, 20)).not.toBeNull(); expect(fly(0.5, 0, 26)).toBeNull();
});
test("the shade and the view past a tree follow its girth", () => {
  const shade = (w: World) => { const { data } = bakeLand(w).image; let n = 0; if (data) for (let o = 2; o < data.length; o += 4) if (data[o] === 60) n++; return n; };
  const yard = shade(make()); expect(shade(wood(0.5))).toBeGreaterThan(yard); expect(shade(wood(1.75)) - yard).toBeGreaterThan((shade(wood(0.5)) - yard) * 1.3);
  const hides = (width: number) => { const w = wood(width), y = height(w, 60, 60) + 5, horse = { breed: "mustang", x: 62.5, z: 30, y, r: 1.6 } as unknown as ReturnType<Parameters<typeof optics>[0]["herds"]["horses"]>[number];
    return !optics({ world: w, birds: { aim: () => null, point: () => {} }, herds: { horses: () => [horse] }, blocked: () => 2, solids: () => [], storm: () => 0 })(new Vector3(62.5, y, 90), new Vector3(0, 0, -1)); };
  expect(hides(1.75)).toBe(true); expect(hides(0.5)).toBe(false);
});

test("the narrower Sand Mountain top still holds both riders' sleds level", async () => {
  const g = Bun.gunzipSync(await Bun.file(import.meta.dir + "/../src/real.bin").bytes()), w = buildWorld(g.buffer.slice(g.byteOffset, g.byteOffset + g.byteLength) as ArrayBuffer, realistic("circuit"));
  for (const s of [freeStart("sand", 0, false), freeStart("sand", 0, true), freeStart("sand", 1, true)]) {
    expect([PAD, ROAD]).toContain(kindAt(w, s.x, s.z));
    const feet = [-1.5, 0, 1.5].map(d => height(w, s.x + Math.sin(s.yaw) * d, s.z - Math.cos(s.yaw) * d)); expect(Math.max(...feet) - Math.min(...feet)).toBeLessThan(0.4);
  }
}, 60_000);
