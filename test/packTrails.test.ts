import { expect, test } from "bun:test";
import { packTrails } from "../src/packTrails";
import trails from "../src/trails.json";

const SNOW = 0, ICE = 2, ROAD = 3, PAD = 5, GROOMED = 7, CELL = 2.4;
const field = { x0: -48, z0: -48, cols: 40, rows: 40, cell: CELL };
type Grid = typeof field;
type Line = [number, number][];
const pack = (kind: string, line: Line, grid = field, on = new Uint8Array(grid.cols * grid.rows)) => { packTrails(grid, on, [{ kind, line }], SNOW, ROAD); return on; };
const packed = (on: Uint8Array) => on.reduce((n, k) => n + +(k === ROAD), 0);
const under = (g: Grid, x: number, north: number) => { const i = Math.floor((x - g.x0) / g.cell), j = Math.floor((-north - g.z0) / g.cell); return i < 0 || j < 0 || i >= g.cols || j >= g.rows ? -1 : j * g.cols + i; };
function* walk(line: readonly (readonly number[])[]) {
  for (let k = 1; k < line.length; k++) {
    const [ax, an] = line[k - 1], [bx, bn] = line[k], steps = Math.ceil(Math.hypot(bx - ax, bn - an) * 4) || 1;
    for (let s = 0; s <= steps; s++) yield [ax + (bx - ax) * s / steps, an + (bn - an) * s / steps] as const;
  }
}
function joined(g: Grid, on: Uint8Array) {
  const seen = new Set([on.indexOf(ROAD)]);
  for (const o of seen) for (const p of [o - g.cols, o + g.cols, ...(o % g.cols ? [o - 1] : []), ...((o + 1) % g.cols ? [o + 1] : [])]) if (on[p] === ROAD) seen.add(p);
  return seen.size;
}

test("a trail follows its line, with north up the map", () => {
  const on = pack("path", [[-10, 30], [10, 30]]);
  expect(on[under(field, 0, 30)]).toBe(ROAD); expect(on[under(field, 0, -30)]).toBe(SNOW);
});

test.each([["path", 2.9], ["winter", 4.4], ["forest", 4.4]] as const)("%s is %d metres across", (kind, width) => {
  let area = 0; const tries = 24;
  for (let k = 0; k < tries; k++) { const north = 5.03 + (k * CELL) / tries, on = pack(kind, [[-60, north], [60, north]]); area += packed(on) * CELL * CELL; }
  expect(area / tries / (field.cols * CELL)).toBeCloseTo(width, 1);
});

test("a path is one joined strip under its centre line at any angle and offset", () => {
  for (let turn = 0; turn < 180; turn += 7.5) for (const [dx, dn] of [[0, 0], [1.2, 1.2], [0.01, 2.39], [0.7, 1.9]]) {
    const a = (turn * Math.PI) / 180, x = 35 * Math.cos(a), n = 35 * Math.sin(a), line: Line = [[dx - x, dn - n], [dx, dn], [dx + x, dn + n]], on = pack("path", line);
    for (const [px, pn] of walk(line)) expect(on[under(field, px + 1e-9, pn - 1e-9)]).toBe(ROAD);
    expect(joined(field, on)).toBe(packed(on));
  }
});

test("no packed cell is farther from the line than a cell's corner or the trail's edge", () => {
  const line: Line = [[-31, -22.3], [-4.7, 13.1], [3.3, 11.9], [28.4, -30.2]], points = [...walk(line)];
  for (const [kind, far] of [["path", CELL * Math.SQRT1_2], ["winter", 2.2]] as const) pack(kind, line).forEach((k, o) => {
    if (k !== ROAD) return; const x = field.x0 + (o % field.cols + 0.5) * CELL, north = -(field.z0 + (Math.floor(o / field.cols) + 0.5) * CELL);
    expect(Math.min(...points.map(p => Math.hypot(p[0] - x, p[1] - north)))).toBeLessThan(far + 0.02);
  });
});

test("only untouched snow is packed", () => {
  const taken = [1, ICE, PAD, 6, GROOMED, GROOMED + 7, 128 + ROAD, 128 + 1, 128 + ICE], before = Uint8Array.from({ length: 1600 }, (_, o) => (o % 2 ? SNOW : taken[(o >> 1) % taken.length]));
  const on = pack("forest", [[-60, -40], [60, 40]], field, before.slice());
  expect(packed(on)).toBeGreaterThan(20);
  on.forEach((k, o) => expect(k).toBe(before[o] === SNOW && k === ROAD ? ROAD : before[o]));
});

test("closed and unknown trails are left out, and do not close an open one on the same line", () => {
  const line: Line = [[-30, 4], [30, 9]], open = pack("path", line);
  for (const kind of ["restricted", "", "Path", "constructor"]) { expect(packed(pack(kind, line))).toBe(0); expect(pack(kind, line, field, open.slice())).toEqual(open); }
});

test("where a winter trail and a path share a line the wider one shows, in either order and however often", () => {
  const line: Line = [[-30, 4], [30, 9]], wide = pack("winter", line), path = { kind: "path", line }, winter = { kind: "winter", line };
  for (const both of [[path, winter], [winter, path], [path, winter, path, winter]]) { const on = new Uint8Array(1600); packTrails(field, on, both, SNOW, ROAD); expect(on).toEqual(wide); }
});

test("a trail off the edge is cut there and does not come back on the other side", () => {
  for (const line of [[[-500, 0], [500, 0]], [[0, -500], [0, 500]]] as Line[]) { const on = pack("path", line), n = packed(on); expect(joined(field, on)).toBe(n); expect(n).toBeWithin(40, 81); }
  for (const line of [[[60, -40], [60, 40]], [[-60, -40], [-60, 40]], [[-40, 60], [40, 60]], [[-40, -60], [40, -60]]] as Line[]) expect(packed(pack("winter", line))).toBe(0);
});

test("repeated points and short lines do no harm", () => {
  const plain = pack("path", [[-20, -7], [20, 12]]);
  expect(pack("path", [[-20, -7], [-20, -7], [20, 12], [20, 12]])).toEqual(plain);
  expect(packed(pack("path", []))).toBe(0); expect(packed(pack("path", [[3, 3]]))).toBe(0);
});

test("every open trail in the valley is packed from end to end, and no closed one is", () => {
  const valley = { x0: -8030.4, z0: -7200, cols: 5912, rows: 6880, cell: CELL }, on = new Uint8Array(valley.cols * valley.rows);
  packTrails(valley, on, trails.filter(t => t.kind === "restricted"), SNOW, ROAD); expect(packed(on)).toBe(0);
  packTrails(valley, on, trails, SNOW, ROAD);
  let gaps = 0, points = 0, most = 0;
  for (const { kind, line } of trails) if (kind !== "restricted") {
    for (let k = 1; k < line.length; k++) most += (Math.hypot(line[k][0] - line[k - 1][0], line[k][1] - line[k - 1][1]) + 5) * 5;
    for (const [x, n] of walk(line)) { const o = under(valley, x, n); if (o < 0) continue; points++; if (on[o] !== ROAD) gaps++; }
  }
  expect(points).toBeGreaterThan(100_000); expect(gaps).toBe(0); expect(packed(on) * CELL * CELL).toBeLessThan(most);
});
