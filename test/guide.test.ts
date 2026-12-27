import { afterAll, expect, test } from "bun:test";
import { gunzipSync } from "bun";
import { middle, type Ring } from "../src/course";
import { Gates } from "../src/gates";
import { LEVELS } from "../src/levels";
import { makeSled } from "../src/sim";
import { type Dot, Map2 } from "../src/ui";
import { bearing } from "../src/util";
import { buildWorld, N, type World } from "../src/world";

const deg = (yaw: number, x: number, z: number) => Math.round((bearing({ x: 10, z: 20, yaw }, { x: 10 + x, z: 20 + z }) * 180) / Math.PI);
test("the arrow points up for ahead, right for a rider's right, left for their left and down for behind", () => {
  // Yaw 0 rides towards -z, and turning right adds to it.
  expect([deg(0, 0, -50), deg(0, 50, 0), deg(0, -50, 0), Math.abs(deg(0, 0, 50))]).toEqual([0, 90, -90, 180]);
  expect([deg(Math.PI / 2, 50, 0), deg(Math.PI / 2, 0, 50), deg(Math.PI / 2, 0, -50)]).toEqual([0, 90, -90]);
});
test("the arrow takes the short way round where the heading wraps", () => {
  const south = (off: number): [number, number] => [Math.sin(Math.PI + off) * 50, -Math.cos(Math.PI + off) * 50];
  expect(deg(Math.PI - 0.1, ...south(0.1))).toBe(11); expect(deg(-Math.PI + 0.1, ...south(-0.1))).toBe(-11); expect(deg(Math.PI * 4, 0, -50)).toBe(0);
});
test("in the air only the way over the ground counts, and a swinging ring is followed where it is now", () => {
  const ring: Ring = { x: 0, y: 90, z: -100, nx: 0, ny: 0, nz: -1, r: 18, kind: "swing", at: 0 }, me = { x: 0, y: 10, z: 0, yaw: 0 };
  const seen = Array.from({ length: 60 }, (_, t) => { const m = middle(ring, t / 4), a = bearing(me, m); expect(Math.sign(Math.round(a * 100))).toBe(Math.sign(Math.round(Math.atan2(m.x, 100) * 100))); expect(bearing({ ...me, y: 400 } as typeof me, m)).toBe(a); return a; });
  expect(Math.max(...seen)).toBeGreaterThan(0.1); expect(Math.min(...seen)).toBeLessThan(-0.1);
});
test("each rider is sent to their own next gate, and over the line to the first one of the next lap", async () => {
  const g = gunzipSync(new Uint8Array(await Bun.file(`${import.meta.dir}/../assets/world.bin`).arrayBuffer())), w = buildWorld(g.buffer.slice(g.byteOffset, g.byteOffset + g.byteLength) as ArrayBuffer, LEVELS[0]), t = w.track, gates = new Gates(w);
  for (const [passed, gate] of [[2, 2], [t.gates.length - 1, t.gates.length - 1], [t.gates.length, 0], [t.gates.length + 1, 1]]) {
    const k = (t.gates[gate] - 6 + t.n) % t.n, s = Object.assign(makeSled(0), { passed, x: t.x[k], z: t.z[k], yaw: Math.atan2(t.tx[k], -t.tz[k]) }), to = () => bearing(s, gates.spot(gates.of(s)));
    expect(Math.abs(to())).toBeLessThan(0.3); s.yaw += Math.PI / 2; expect(to()).toBeLessThan(-1.2); s.yaw += Math.PI / 2; expect(Math.abs(to())).toBeGreaterThan(2.8);
  }
});

/** A canvas that remembers where the terrain went, and which discs and numbers were put on it, in order. */
function paper() {
  const drawn: { x: number; y: number; r?: number; fill?: string; text?: string }[] = [], saved: [number, number][] = []; let x = 0, y = 0, r = 0; const base = { x: 0, y: 0, w: 0, h: 0 };
  const c = { fillStyle: "", save() { saved.push([x, y]); }, restore() { [x, y] = saved.pop()!; }, translate(a: number, b: number) { x += a; y += b; }, beginPath() { r = 0; }, arc(_x: number, _y: number, size: number) { r = size; }, fill() { if (r) drawn.push({ x, y, r, fill: c.fillStyle }); }, fillText(text: string) { drawn.push({ x, y, text }); }, drawImage(pic: { width: number; height: number }, a: number, b: number, w = pic.width, h = pic.height) { Object.assign(base, { x: x + a, y: y + b, w, h }); } };
  const context = new Proxy(c, { get: (o, k) => Reflect.get(o, k) ?? (() => {}) });
  return { drawn, base, map: { width: 450, getContext: () => context } as unknown as HTMLCanvasElement };
}
const had = Object.getOwnPropertyDescriptor(globalThis, "document"); afterAll(() => { if (had) Object.defineProperty(globalThis, "document", had); else Reflect.deleteProperty(globalThis, "document"); });
function maps(big: boolean, dots: Dot[], players: (1 | 2)[]) {
  Object.assign(globalThis, { document: { createElement: () => ({ setAttribute() {}, getContext: () => null }) } });
  const world = { level: {}, track: { x: [400], z: [0] }, cols: big ? N + 1 : N, rows: 100, cell: 8.2, x0: 0, z0: 0 } as unknown as World, seats = players.map(player => ({ player, ...paper() })); new Map2(world).draw(dots, seats);
  return seats.map(s => { const numbers = s.drawn.filter(d => d.text), last = numbers.at(-1)!, at = (d: { x: number; y: number }) => s.drawn.filter(q => q.r && Math.hypot(q.x - d.x, q.y - d.y) < 0.01), size = (d: { x: number; y: number }) => Math.max(...at(d).map(q => q.r!)); return { numbers, last, size, at }; });
}
const rider = (player: 1 | 2, x: number, z: number, yaw = 0): Dot => ({ player, x, z, yaw, color: "#cfd8e6", r: 11, keep: true }), rival = (x: number, z: number): Dot => ({ x, z, color: "#cfd8e6", r: 3.5 });
test.each([true, false])("on their own map a rider is the biggest marker and on top, even in the same paint on the same spot (big map: %p)", big => {
  const [one, two] = maps(big, [rival(200, 200), rider(1, 200, 200), rider(2, 200, 200)], [1, 2]);
  for (const [m, own, other] of [[one, "1", "2"], [two, "2", "1"]] as const) {
    expect(m.numbers.map(n => n.text)).toEqual([other, own]); const them = m.numbers[0], gap = Math.hypot(them.x - m.last.x, them.y - m.last.y);
    expect(m.size(m.last)).toBeGreaterThan(m.size(them) * 1.5); expect(gap).toBeGreaterThan(m.size(m.last) + m.size(them) - 1);
    expect(m.at(m.last).some(d => d.fill === "#cfd8e6")).toBe(true); expect(m.at(them).some(d => d.fill === "#cfd8e6")).toBe(true);
  }
  const [solo] = maps(big, [rival(200, 200), rider(1, 200, 200)], [1]); expect(solo.numbers.map(n => n.text)).toEqual(["1"]); expect(solo.size(solo.last)).toBe(one.size(one.last));
});
const open = async (survey: string) => { const g = gunzipSync(new Uint8Array(await Bun.file(`${import.meta.dir}/../assets/${survey}.bin`).arrayBuffer())); return g.buffer.slice(g.byteOffset, g.byteOffset + g.byteLength) as ArrayBuffer; };
/** From the middle of a rider's own marker to the far side of its halo, and to the end of its nose. */
const HALO = 19.75, NOSE = 33.05;
test.each(LEVELS.map(l => [l.id, l] as const))("all the way round %s every marker stands on the drawn terrain where it really is, and the rider's own fits on the map whichever way they face", async (_, level) => {
  Object.assign(globalThis, { document: { createElement: () => ({ setAttribute() {}, getContext: () => null }) } });
  const w = buildWorld(await open(level.survey), level), t = w.track, map = new Map2(w), { x: x0, z: z0, width, depth } = map.bounds; let off = 0, far = 0; expect(w.cols).toBe(N);
  for (let i = 0; i < t.n; i += 10) for (const side of [-1, 0, 1]) {
    const on = (k: number, lane = 0) => ({ x: t.x[k % t.n] - t.tz[k % t.n] * t.half[k % t.n] * lane, z: t.z[k % t.n] + t.tx[k % t.n] * t.half[k % t.n] * lane }), half = i + (t.n >> 1), me = on(i, side), them = on(half), ai = on(i + 200), gate = on(i + 400);
    const seats = ([1, 2] as const).map(player => ({ player, ...paper() })); map.draw([{ ...gate, color: "#00f", r: 6 }, { ...ai, color: "#0f0", r: 3.5 }, rider(1, me.x, me.z, i), rider(2, them.x, them.z, -i)], seats);
    for (const s of seats) {
      const miss = (d: { x: number; y: number }, p: { x: number; z: number }) => { off = Math.max(off, Math.hypot(s.base.x + (p.x - x0) / width * s.base.w - d.x, s.base.y + (p.z - z0) / depth * s.base.h - d.y)); }, [other, own] = s.drawn.filter(d => d.text), rival = s.player === 1 ? them : me;
      expect(own.text).toBe(String(s.player)); miss(own, s.player === 1 ? me : them); if (Math.hypot(me.x - them.x, me.z - them.z) > 400) miss(other, rival); miss(s.drawn.find(d => d.fill === "#0f0")!, ai); miss(s.drawn.find(d => d.fill === "#00f")!, gate);
      far = Math.max(far, Math.hypot(own.x - 110, own.y - 110));
    }
  }
  expect(off).toBeLessThan(1e-6); expect(far + Math.max(HALO, NOSE)).toBeLessThanOrEqual(109);
});
test("far off a small course the whole marker stays on the map, and turning on the spot does not move it", () => {
  for (let way = 0; way < 6.3; way += 0.3) {
    const spots = [-3, -1, 0, 1, 2, 3].map(yaw => maps(false, [rider(1, Math.cos(way) * 960, Math.sin(way) * 960, yaw)], [1])[0].last);
    for (const p of spots) { expect(p).toEqual(spots[0]); expect(Math.hypot(p.x - 110, p.y - 110) + NOSE).toBeLessThanOrEqual(109.000001); expect(Math.atan2(p.y - 110, p.x - 110)).toBeCloseTo(Math.atan2(Math.sin(way), Math.cos(way))); }
  }
});
