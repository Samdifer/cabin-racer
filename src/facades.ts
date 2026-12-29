import { BLOCK, type Build } from "./build";

/** A painted board. `at` lists its places in the house's own frame: x, y, z and whether it faces the entrance side (1) or the back (-1). */
export interface Board { text: string; sub: string; bg: string; fg: string; w: number; h: number; at: [x: number, y: number, z: number, side: 1 | -1][] }
type Facade = (b: Build, glow: Build, w: number, d: number) => Board[];
type Side = 1 | -1;

const SNOW = 0xeaf0f8, LIT = 0xffb14a, METAL = 0x9aa3a8, DARK = 0x35261c, WHITE = 0xeeece4;
const SIDES = [1, -1] as const;
export const HEAD = 2.7;

export function pitch(b: Build, x: number, y: number, z: number, w: number, d: number, rise: number, roof: number, wall: number, trim: number, over: number, along: "x" | "z" = "x") {
  const turned = along === "z", l = (turned ? d : w) / 2, S = (turned ? w : d) / 2, T = 0.24, e = S + over, end = l + over;
  const p = (u: number, up: number, v: number): [number, number, number] => turned ? [x + v, up, z - u] : [x + u, up, z + v];
  b.put([p(-l, y, -S), p(l, y, -S), p(l, y, S), p(-l, y, S), p(-l, y + rise, 0), p(l, y + rise, 0)], [[0, 4, 5, 1], [2, 5, 4, 3], [0, 3, 4], [1, 5, 2], [0, 1, 2, 3]], wall);
  for (const s of SIDES) {
    const sheet = (u0: number, u1: number, v0: number, v1: number, lift: number, thick: number, color: number) => {
      const [a, c] = s > 0 ? [v0, v1] : [-v1, -v0], at = (v: number) => y + rise * (1 - Math.abs(v) / S) + lift;
      b.put([0, thick].flatMap(t => [p(u0, at(a) + t, a), p(u1, at(a) + t, a), p(u1, at(c) + t, c), p(u0, at(c) + t, c)]), BLOCK, color);
    };
    sheet(-end, end, 0, e, 0, T, roof);
    sheet(-end + 0.4, end - 0.4, 0.05, e * 0.66, T, 0.14, SNOW);
    for (let u = -end + 0.6; u < end; u += 1.2) sheet(u - 0.05, u + 0.05, e * 0.66, e, T, 0.07, roof);
    sheet(-end, end, e, e + 0.14, -0.12, T + 0.14, trim);
    for (const f of SIDES) sheet(Math.min(f * end, f * (end + 0.16)), Math.max(f * end, f * (end + 0.16)), 0, e + 0.14, -0.14, T + 0.2, trim);
  }
}
export function pane(b: Build, glow: Build, x: number, y: number, z: number, w: number, h: number, frame: number, turn = false, bars = 1) {
  const part = (t: Build, u: number, low: number, wide: number, high: number, deep: number, color: number) => turn ? t.box(x, low, z + u, deep, high, wide, color) : t.box(x + u, low, z, wide, high, deep, color);
  part(glow, 0, y, w, h, 0.24, LIT);
  for (const s of SIDES) part(b, s * (w / 2 + 0.1), y - 0.2, 0.2, h + 0.4, 0.38, frame);
  for (const low of [y - 0.2, y + h]) part(b, 0, low, w, 0.2, 0.38, frame);
  for (let k = 1; k <= bars; k++) part(b, -w / 2 + (k * w) / (bars + 1), y, 0.1, h, 0.32, frame);
}
function shed(b: Build, x: number, z: number, w: number, out: number, high: number, low: number, color: number) {
  const a = x - w / 2, c = x + w / 2;
  b.put([0, 0.18].flatMap((t): [number, number, number][] => [[a, high + t, z], [c, high + t, z], [c, low + t, z + out], [a, low + t, z + out]]), BLOCK, color);
}
function door(b: Build, glow: Build, w: number, d: number, color: number, frame: number) {
  const x = -w / 5, z = d / 2;
  b.box(x, 0, z, 1.5, 3, 0.3, color).box(x, 3, z, 1.98, 0.24, 0.4, frame).box(x + 0.5, 1.35, z + 0.19, 0.12, 0.24, 0.1, 0xd9a93a).box(x, 0, z + 0.25, 2.2, 0.28, 0.5, 0x6d625a);
  for (const s of SIDES) { b.box(x + s * 0.87, 0, z, 0.24, 3, 0.4, frame); glow.box(x + s * 1.35, 2.25, z + 0.14, 0.24, 0.42, 0.2, LIT); }
  glow.box(x, 1.7, z + 0.13, 0.84, 0.9, 0.08, LIT); b.box(x, 1.7, z + 0.15, 0.08, 0.9, 0.08, color);
}
function courses(b: Build, w: number, d: number, h: number, n: number, odd: number, even: number) {
  for (let i = 0; i < n; i++) b.box(0, (i * h) / n, 0, w - (i % 2) * 0.12, h / n - 0.02, d - (i % 2) * 0.12, i % 2 ? odd : even);
}
function battens(b: Build, w: number, d: number, h: number, color: number) {
  for (let u = -w / 2 + 1.2; u < w / 2 - 0.6; u += 1.2) b.box(u, 0, 0, 0.14, h, d + 0.12, color);
  for (let v = -d / 2 + 1.2; v < d / 2 - 0.6; v += 1.2) b.box(0, 0, v, w + 0.12, h, 0.14, color);
}
function hang(b: Build, board: Board, x: number, y: number, z: number, side: Side, frame: number) {
  b.box(x, y - board.h / 2 - 0.2, z + side * 0.1, board.w + 0.4, board.h + 0.4, 0.2, frame);
  board.at.push([x, y, z + side * 0.23, side]);
}

const clark: Facade = (b, glow, w, d) => {
  const SAGE = 0x66754f, LOG = 0x4a2f20, top = 8.2, x = -w / 5, z = d / 2;
  const board: Board = { text: "THE CLARK STORE", sub: "GROCERIES  ·  COFFEE  ·  TRAIL LUNCH", bg: "#46532f", fg: "#ffffff", w: 13, h: 2.2, at: [] };
  b.box(0, 0, 0, w, top, d, SAGE).box(0, top, 0, w - 0.8, 0.25, d - 0.8, SNOW); battens(b, w, d, top, 0x596744);
  for (const s of SIDES) {
    b.box(0, top, s * (d / 2 - 0.1), w + 0.5, 0.45, 0.6, DARK, true).box(s * (w / 2 - 0.1), top, 0, 0.6, 0.45, d - 0.8, DARK);
    for (const f of SIDES) b.box(f * w / 2, 0, s * d / 2, 0.44, top, 0.44, DARK);
    for (const u of [-0.42, -0.15, 0.2, 0.42]) { b.bar([u * w, top + 0.3, s * z], [u * w, top + 0.9, s * (z + 0.7)], 0.1, 0.1, WHITE).box(u * w, top + 0.6, s * (z + 0.8), 0.55, 0.3, 0.55, WHITE); glow.box(u * w, top + 0.5, s * (z + 0.8), 0.32, 0.12, 0.32, LIT); }
    hang(b, board, s > 0 ? 1.5 : 0, 6.6, s * z, s, DARK);
    for (const v of [-0.25, 0.25]) pane(b, glow, s * w / 2, 1.3, v * d, 2.4, 1.5, DARK, true);
  }
  for (const u of [1, 6.4, 11.9]) pane(b, glow, u, 1.35, z, 3.2, 1.5, DARK);
  for (const u of [-10, -3.5, 3.5, 10]) pane(b, glow, u, 1.35, -z, 3.2, 1.5, DARK);
  shed(b, 0, z, w + 0.8, 2.6, 4.75, 3.5, METAL); shed(b, 0, z + 0.05, w, 1.5, 4.9, 4.18, SNOW);
  for (let u = -w / 2; u <= w / 2; u += 1.2) b.bar([u, 4.99, z], [u, 3.72, z + 2.6], 0.1, 0.08, METAL);
  b.box(0, 3.3, z + 2.45, w + 0.6, 0.24, 0.24, LOG);
  for (const u of [-w / 2 + 0.6, -9.3, -3.2, 3.7, 9.15, w / 2 - 0.6]) b.box(u, 0, z + 0.2, 0.36, 4.7, 0.36, LOG).bar([u, HEAD, z + 0.3], [u, 3.45, z + 2.3], 0.24, 0.24, LOG);
  b.box((w / 2 - 3.2) / 2, 0.82, z + 0.25, w / 2 + 3.2, 0.2, 0.2, LOG);
  pitch(b, x, 3.95, z + 1.2, 5, 3.2, 1.35, METAL, 0x6b4630, LOG, 0.25, "z");
  b.round(-9, top, -3, 0.35, 0.35, 2, 10, METAL).round(-9, top + 2, -3, 0.5, 0.5, 0.2, 10, 0x555b60);
  door(b, glow, w, d, 0x7a2f22, WHITE);
  return [board];
};

const glen: Facade = (b, glow, w, d) => {
  const LOG = 0x4b3325, RAIL = 0x6a4129, x = -w / 5, z = d / 2, H = 4.2, rise = 6.4;
  const board: Board = { text: "TAVERN AT THE GLEN", sub: "GLEN EDEN  ·  SUPPER BY THE FIRE", bg: "#2b211a", fg: "#ffe7b0", w: 6.6, h: 1.3, at: [] };
  courses(b, w, d, H, 7, LOG, 0x3d291e); pitch(b, 0, H, 0, w, d, rise, 0x7d868b, 0x4b3325, DARK, 1.3);
  for (const s of SIDES) {
    const mid = s * (z - 2.65), face = s * (z + 1.2);
    b.box(x, 3.5, mid, 8, 1.9, 7.7, RAIL); pitch(b, x, 5.4, mid, 8, 7.7, 2.3, 0x7d868b, RAIL, DARK, 0.5, "z"); hang(b, board, x, 4.55, face, s, DARK);
    for (const f of SIDES) b.bar([x + f * 3.6, HEAD, s * (z + 0.25)], [x + f * 3.6, 3.6, s * (z + 1.1)], 0.3, 0.3, RAIL);
    for (let u = x + 5; u < w / 2 - 1.3; u += 2.8) pane(b, glow, u, 1.1, s * z, 2.3, 1.7, 0x23362c);
    pane(b, glow, x - 5.2, 1.1, s * z, 2.3, 1.7, 0x23362c);
    const e = s * w / 2;
    b.box(e + s * 0.65, 3.7, 0, 1.3, 0.25, 9, RAIL).box(e + s * 1.2, 4.85, 0, 0.26, 0.16, 9.1, LOG);
    for (let v = -4.4; v <= 4.4; v += 0.44) b.box(e + s * 1.2, 3.9, v, 0.12, 0.98, 0.34, RAIL);
    for (const v of [-3.8, 3.8]) b.bar([e + s * 0.1, HEAD, v], [e + s * 1.1, 3.75, v], 0.28, 0.28, RAIL);
    for (const v of [-2.2, 2.2]) pane(b, glow, e, 4.7, v, 2.2, 2, 0x23362c, true);
    for (const v of [-6, 0, 6]) pane(b, glow, e, 1.1, v, 2.4, 1.6, 0x23362c, true);
  }
  for (let i = 0; i < 6; i++) b.box(7, 6.6 + i * 0.85, -2.6, 1.9 - (i % 2) * 0.16, 0.83, 1.9 - (i % 2) * 0.16, i % 2 ? 0x7c746b : 0x68615a, i === 5);
  door(b, glow, w, d, 0x2c5a46, 0xb98a4f);
  return [board];
};

const school: Facade = (b, glow, w, d) => {
  const BOARD = 0xf3f2ec, SHADE = 0xe2e2dc, BRICK = 0x8c3327, x = -w / 5, z = d / 2, H = 3.9, rise = 5.4, STEP = 0.45;
  const board: Board = { text: "HAHNS PEAK SCHOOLHOUSE", sub: "", bg: "#f7f4e8", fg: "#21463a", w: 6, h: 1.1, at: [] };
  courses(b, w, d, H, 8, BOARD, SHADE); pitch(b, 0, H, 0, w, d, rise, METAL, SHADE, WHITE, 0.5, "z");
  for (let y = H, k = 0; y + STEP < H + rise - 0.4; y += STEP, k++) b.box(0, y, 0, w * (1 - (y + STEP - H) / rise), STEP - 0.04, d + (k % 2 ? 0.04 : 0.12), k % 2 ? SHADE : BOARD);
  for (const s of SIDES) {
    for (const v of [-0.31, 0, 0.31]) { pane(b, glow, s * w / 2, 0.95, v * d, 0.95, 2.1, WHITE, true, 0); b.box(s * w / 2, 1.95, v * d, 0.32, 0.12, 0.95, WHITE); }
    for (const f of SIDES) b.box(f * w / 2, 0, s * z, 0.3, H, 0.3, WHITE);
  }
  for (const u of [-2.6, 2.6]) pane(b, glow, u, 0.95, -z, 0.95, 2.1, WHITE);
  b.box(x, 0, z, 5, H, 0.16, BOARD); for (let u = -2.5; u <= 2.5; u += 0.5) if (Math.abs(u) > 1) b.box(x + u, 0, z, 0.1, H, 0.24, SHADE);
  shed(b, x, z, 5.4, 1.5, 4.7, 3.6, 0x6f8580); for (let u = -2.6; u <= 2.6; u += 0.65) b.bar([x + u, 4.92, z], [x + u, 3.82, z + 1.5], 0.08, 0.08, 0x5e726d);
  for (const f of SIDES) b.bar([x + f * 2.4, HEAD, z + 0.1], [x + f * 2.4, 3.65, z + 1.35], 0.16, 0.16, WHITE);
  hang(b, board, 0, 5.75, z, 1, 0x21463a);
  for (let i = 0; i < 19; i++) b.box(4.4, i * 0.45, z + 0.15, 0.9 - (i % 2) * 0.06, 0.43, 0.6 - (i % 2) * 0.06, i % 2 ? BRICK : 0x9d4031);
  b.round(4.4, 8.5, z + 0.15, 0.17, 0.17, 1.5, 8, 0x2b2d30).round(4.4, 10, z + 0.15, 0.3, 0.3, 0.12, 8, 0x2b2d30);
  const t = z - 1.1, PEAK = 13.6; b.box(0, 8.3, t, 1.9, 1.9, 1.9, BOARD);
  for (const f of SIDES) for (const g of SIDES) b.box(f * 0.78, 10.2, t + g * 0.78, 0.2, 1.8, 0.2, WHITE);
  b.box(0, 12, t, 2.4, 0.2, 2.4, WHITE).put([[-1.4, 12.2, t - 1.4], [1.4, 12.2, t - 1.4], [1.4, 12.2, t + 1.4], [-1.4, 12.2, t + 1.4], [0, PEAK, t]], [[0, 1, 2, 3], [0, 4, 1], [1, 4, 2], [2, 4, 3], [3, 4, 0]], 0x7a5138);
  b.box(0, 11.45, t, 1.7, 0.12, 0.12, DARK).round(0, 10.65, t, 0.52, 0.24, 0.8, 10, 0x25272b).round(0, 10.5, t, 0.1, 0.1, 0.2, 6, 0x25272b);
  door(b, glow, w, d, 0xdad8cf, 0x21463a);
  return [board];
};

const butcher: Facade = (b, glow, w, d) => {
  const CREAM = 0xe9dfc8, RED = 0x9e2f28, z = d / 2, x = -w / 5;
  const board: Board = { text: "WADE’S BUTCHER SHOP", sub: "HAHNS PEAK VILLAGE  ·  CUT & WRAPPED", bg: "#8f2620", fg: "#fff4d7", w: 11, h: 1.8, at: [] };
  courses(b, w, d - 0.5, 5.2, 6, 0x5d4636, 0x4c392d); pitch(b, 0, 5.2, 0, w, d - 1.2, 3.1, 0x8a3b2a, 0x5d4636, WHITE, 0.2);
  for (const s of SIDES) {
    let low = 0; for (const [wide, top] of [[w + 0.2, 5.6], [14, 7.4], [8, 8.7]]) { b.box(0, low, s * (z - 0.2), wide, top - low, 0.4, CREAM).box(0, top, s * (z - 0.2), wide + 0.4, 0.3, 0.7, RED, true); low = top + 0.3; }
    hang(b, board, 0, 6.25, s * z, s, WHITE);
    b.box(s * 0.6, 7.78, s * (z + 0.08), 2, 0.84, 0.2, 0xc3ccd1).box(s * -1.05, 8.26, s * (z + 0.08), 1.3, 0.32, 0.2, DARK);
    for (const v of [-3.4, 0, 3.4]) pane(b, glow, s * w / 2, 1.5, v, 1.3, 1.6, WHITE, true);
  }
  for (const [u, wide] of [[-8.2, 2.6], [1.2, 4], [6.8, 4]]) pane(b, glow, u, 1.05, z, wide, 2, WHITE);
  for (const u of [-7, 0, 7]) pane(b, glow, u, 1.3, -z, 2.6, 1.6, WHITE);
  for (let k = 0; k < 18; k++) { const u = k - 8.5, c = k % 2 ? CREAM : RED; shed(b, u, z, 1, 1.7, 4.6, 3.45, c); b.box(u, 3.1, z + 1.66, 1, 0.45, 0.08, c); }
  for (const u of [-9, x + 1.9, 9]) b.bar([u, HEAD, z + 0.1], [u, 3.4, z + 1.6], 0.12, 0.12, DARK);
  b.round(6, 6.8, -2, 0.32, 0.32, 3.4, 10, METAL).round(6, 10.2, -2, 0.46, 0.46, 0.2, 10, 0x555b60);
  door(b, glow, w, d, RED, WHITE);
  return [board];
};

export const FACADES: Partial<Record<string, Facade>> = { clark, glen, school, butcher };
