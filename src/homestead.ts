import { BLOCK, type Build } from "./build";

export interface Homestead { kind: 'cabin'|'loft'|'cross'|'barn'|'garage'|'shed'; eave: number; rise: number }
type Axis = "x" | "z";
type Point = [number, number, number];
interface Gable { along: Axis; x: number; y: number; from: number; to: number; half: number; rise: number; exposedEnds: (1 | -1)[] }

const SNOW = 0xeaf0f8, LIT = 0xffb14a, STONE = 0x7c746b, DARK = 0x35261c, CREAM = 0xe6dcc6, IRON = 0x2b2d30;
const SIDES = [1, -1] as const;
const DOOR = 1.425, HEAD = 2.72;
const WALLS: Record<Homestead["kind"], [wall: number, course: number, trim: number][]> = {
  cabin: [[0x8d5a34, 0x794b2b, DARK], [0xa8713f, 0x946237, 0x4a2f20], [0x74503a, 0x62432f, CREAM]],
  loft: [[0x7a4f32, 0x694329, DARK], [0x5d5a4c, 0x504d41, 0x8a5a35]],
  cross: [[0x9a6a3e, 0x855a34, DARK], [0x66754f, 0x596744, CREAM], [0x6b4a36, 0x5b3e2d, 0xb98a4f]],
  barn: [[0x8c3327, 0x792b21, CREAM], [0x77604b, 0x66523f, DARK]],
  garage: [[0x8a7a66, 0x7a6b59, CREAM], [0x74503a, 0x62432f, CREAM]],
  shed: [[0x80603f, 0x6e5235, DARK], [0x7c3a2c, 0x6b3126, CREAM]],
};

const place = ({ along, x }: Gable) => (u: number, y: number, v: number): Point => along === "x" ? [x + u, y, v] : [x + v, y, -u];

function prism(b: Build, g: Gable, color: number) {
  const p = place(g), { from: a, to: c, half: s, y, rise } = g;
  b.put([p(a, y, -s), p(c, y, -s), p(c, y, s), p(a, y, s), p(a, y + rise, 0), p(c, y + rise, 0)], [[0, 4, 5, 1], [2, 5, 4, 3], [0, 3, 4], [1, 5, 2], [0, 1, 2, 3]], color);
}
const CHEVRON = [[3, 4, 10, 9], [4, 5, 11, 10], [0, 6, 7, 1], [1, 7, 8, 2], [0, 3, 9, 6], [8, 11, 5, 2], [1, 4, 3, 0], [2, 5, 4, 1], [6, 9, 10, 7], [7, 10, 11, 8]];
function roofing(b: Build, g: Gable, roof: number, trim: number, crossGableGap?: [number, number]) {
  const p = place(g), { half: s, y, rise } = g, e = s + Math.min(0.48, (y - HEAD) * s / rise), front = crossGableGap ? s - 0.15 : e;
  const a = g.from - (g.exposedEnds.includes(-1) ? 0.36 : 0), c = g.to + (g.exposedEnds.includes(1) ? 0.36 : 0), at = (v: number) => y + rise * (1 - Math.abs(v) / s);
  const fold = (u0: number, u1: number, v0: number, v1: number, lift: number, thick: number, color: number) =>
    b.put([u0, u1].flatMap(u => [lift, lift + thick].flatMap(t => [v0, 0, v1].map(v => p(u, at(v) + t, v)))), CHEVRON, color);
  fold(a, c, -e, front, 0, 0.22, roof);
  fold(a + 0.28, c - 0.28, 0.36 - e, Math.min(front, e - 0.36), 0.22, 0.16, SNOW);
  if (crossGableGap) for (const [u0, u1] of [[a, crossGableGap[0]], [crossGableGap[1], c]]) b.put([0, 0.22].flatMap(t => [p(u0, at(front) + t, front), p(u1, at(front) + t, front), p(u1, at(e) + t, e), p(u0, at(e) + t, e)]), BLOCK, roof);
  for (const f of g.exposedEnds) fold(f > 0 ? c : a - 0.14, f > 0 ? c + 0.14 : a, -e, e, -0.1, 0.4, trim);
}
function glazing(b: Build, glow: Build, g: Gable, trim: number) {
  const inside = (low: number, size: number, out: number): Gable => ({ ...g, y: g.y + g.rise * low, from: g.from - out, to: g.to + out, half: g.half * size, rise: g.rise * size });
  prism(b, inside(0.08, 0.7, 0.1), trim); prism(glow, inside(0.16, 0.52, 0.14), LIT);
  const [x, , z] = place(g)((g.from + g.to) / 2, 0, 0), long = g.to - g.from + 0.36, flat = g.along === "x";
  b.box(x, g.y + g.rise * 0.1, z, flat ? long : 0.14, g.rise * 0.58, flat ? 0.14 : long, trim);
}

export function homestead(b: Build, glow: Build, w: number, d: number, roof: number, home: Homestead): void {
  const { kind, eave, rise } = home, looks = WALLS[kind], [wall, course, trim] = looks[(Math.round(w * 10) + Math.round(d * 10) + roof) % looks.length];
  const main: Gable = { along: "x", x: 0, y: eave, from: -w / 2, to: w / 2, half: d / 2, rise, exposedEnds: [1, -1] }, z = d / 2;
  const left = -w / 2 + 0.4, right = w / 2 - 0.4, entry = [-w / 5 - DOOR - 0.2, -w / 5 + DOOR + 0.2], living = kind === "cabin" || kind === "loft" || kind === "cross";

  const throughWalls = (on: Build, u: number, y: number, wide: number, high: number, out: number, color: number, axis: Axis = "z") =>
    axis === "z" ? on.box(u, y, 0, wide, high, d + out, color) : on.box(0, y, u, w + out, high, wide, color);
  const windows = (u: number, y: number, wide: number, high: number, axis: Axis = "z", bars = 1) => {
    throughWalls(b, u, y - 0.14, wide + 0.28, high + 0.28, 0.2, trim, axis); throughWalls(glow, u, y, wide, high, 0.28, LIT, axis);
    if (kind === "cabin" && high > 1.2) throughWalls(b, u, y + high * 0.57, wide, 0.085, 0.37, trim, axis);
    for (let i = 1; i <= bars; i++) throughWalls(b, u + wide * (i / (bars + 1) - 0.5), y, 0.1, high, 0.36, trim, axis);
  };
  const row = (from: number, to: number, y: number, wide: number, high: number, most: number) => {
    const span = to - from; if (span < 1.4) return;
    const n = Math.max(1, Math.min(most, Math.floor(span / (wide + 1.4))));
    for (let i = 0; i < n; i++) windows(from + (i + 0.5) * span / n, y, Math.min(wide, span - 0.45), high);
  };

  const n = Math.max(3, Math.round(eave / 1.05));
  for (let i = 0; i < n; i++) b.box(0, i * eave / n, 0, w - i % 2 * 0.12, eave / n, d - i % 2 * 0.12, i === 0 && living ? STONE : i % 2 ? course : wall);
  const post = Math.min(0.36, 0.6 * w - 2 * DOOR);
  for (const s of SIDES) for (const f of SIDES) b.box(s * w / 2, 0, f * z, post, eave - 0.02, post, trim);
  b.box(0, eave - 0.24, 0, w + 0.14, 0.22, d + 0.14, trim);
  prism(b, main, course);

  let wing: [number, number] | undefined;
  if (kind === "loft" || kind === "cross") {
    const room = right - entry[1], half = Math.min(room, w * (kind === "loft" ? 0.36 : 0.46), kind === "loft" ? 7 : 10) / 2, x = (right + entry[1]) / 2;
    const cross: Gable = { along: "z", x, y: eave, from: -z, to: 0, half, rise: Math.min(rise * 0.88, half * 0.95), exposedEnds: [-1] };
    wing = [x - half, x + half];
    b.box(x, 0, 0, half * 2, eave - 0.01, d + 0.08, course);
    prism(b, cross, wall); roofing(b, cross, roof, trim); glazing(b, glow, cross, trim);
    if (kind === "loft") { windows(x, 0.9, half * 1.35, eave - 1.5); throughWalls(b, x, eave * 0.52, half * 1.35, 0.16, 0.4, trim); }
    else windows(x, 1, Math.min(3.4, half * 1.25), 1.4);
  }
  roofing(b, main, roof, trim, wing);

  if (living) {
    if (eave > 3.35) {
      b.box(-w / 5, 2.64, 0, 3.13, 0.16, d + 1.22, roof);
      b.box(-w / 5, 2.8, 0, 3, 0.1, d + 1.05, SNOW);
    }
    if (eave >= 5) b.box(0, 2.94, 0, w + 0.22, 0.18, d + 0.22, trim);
    const spans: [number, number][] = wing ? [[entry[1], wing[0]], [wing[1], right]] : [[entry[1], right]];
    row(left, entry[0], 1.05, 1.7, 1.35, 2);
    for (const [from, to] of spans) row(from, to, 1.05, 1.7, 1.35, wing ? 2 : 4);
    windows(0, 1.05, Math.min(2, d * 0.3), 1.35, "x");
    if (eave >= 5) { row(left, wing ? wing[0] : right, eave - 1.85, 1.5, 1.2, wing ? 2 : 4); if (kind !== "loft") windows(0, eave - 1.85, Math.min(2, d * 0.3), 1.2, "x"); }
    if (kind === "loft") glazing(b, glow, main, trim);
    else if (rise >= 2.2) windows(0, eave + 0.3, Math.min(1.3, d * 0.2), Math.min(1.2, rise * 0.36), "x", 0);
    const top = eave + rise + 0.75, x = -w * 0.3, back = -d * 0.16;
    b.box(x, eave, back, 0.95, top - eave, 0.95, STONE).box(x, top, back, 1.2, 0.22, 1.2, 0x5f5852).stud(x, top + 0.22, back, IRON, 4);
  } else if (kind === "garage") {
    const room = right - entry[1], high = Math.min(2.9, eave - 0.6), bayFitsBesideEntry = room >= 2.5, bays = bayFitsBesideEntry ? Math.min(2, Math.max(1, Math.floor(room / 3.7))) : 1;
    const wide = bayFitsBesideEntry ? Math.min(4.6, room / bays - 0.4) : Math.min(4.6, d - 1.2);
    const bayPanel = (u: number, y: number, across: number, tall: number, out: number, color: number, on = b) =>
      bayFitsBesideEntry ? on.box(u, y, z, across, tall, out, color) : on.box(w / 2, y, u, out, tall, across, color);
    for (let i = 0; i < bays; i++) {
      const u = bayFitsBesideEntry ? entry[1] + (i + 0.5) * room / bays : 0;
      bayPanel(u, 0, wide + 0.36, high + 0.18, 0.2, trim); bayPanel(u, 0.04, wide, high - 0.04, 0.28, 0xc9ccc8);
      for (const k of [1, 2]) bayPanel(u, high * k / 4, wide, 0.07, 0.34, 0x858c8e);
      bayPanel(u, high * 0.78, wide * 0.8, high * 0.13, 0.34, LIT, glow);
    }
    row(left, entry[0], 1.2, 1.3, 1.1, 1);
    if (bayFitsBesideEntry) windows(0, 1.2, Math.min(1.5, d * 0.3), 1.1, "x"); else row(entry[1], right, 1.2, 1.3, 1.1, 1);
  } else if (kind === "barn") {
    const room = right - entry[1], wide = Math.min(4, room - 0.4), high = Math.min(3.3, eave - 0.55), x = entry[1] + 0.2 + wide / 2;
    throughWalls(b, x, 0, wide, high, 0.18, trim); glow.box(x, high + 0.1, z + 0.1, 0.4, 0.2, 0.2, LIT);
    for (const s of SIDES) {
      const u = x + s * wide / 4, half = wide / 4 - 0.14;
      throughWalls(b, u, 0.16, half * 2, high - 0.32, 0.26, course);
      b.bar([u - s * half, 0.25, z + 0.14], [u + s * half, high - 0.25, z + 0.14], 0.14, 0.1, trim);
    }
    row(left, entry[0], 1.5, 1.1, 0.9, 2); row(x + wide / 2, right, 1.5, 1.1, 0.9, 4);
    if (rise >= 1.8) windows(0, eave + 0.3, Math.min(1.3, d * 0.2), rise * 0.36, "x", 0);
    const size = Math.min(1.5, d * 0.22), top = eave + rise;
    b.box(0, top - 0.3, 0, size, 1.2, size, trim);
    const e = size / 2 + 0.2, y = top + 0.9;
    b.put([[-e, y, -e], [e, y, -e], [e, y, e], [-e, y, e], [0, y + 0.6, 0]], [[0, 1, 2, 3], [0, 4, 1], [1, 4, 2], [2, 4, 3], [3, 4, 0]], roof);
  } else row(entry[1], right, 1.15, 1.2, 0.95, 1);
}
