import { blur, STEP, type Track } from "./track";
import { clamp, lerp, noise, smooth } from "./util";

/** Metres past a lip. Negative on the way up to it. `u` is metres right of the middle of the road, the way you ride. */
export interface Spot { c: number; d: number; u: number }
export interface Line {
  name: string; color: number; /** Metres right of the middle road. */ offset: number;
  /** The ramp climbs `rise` metres over its last `run`. */ rise: number; run: number;
  /** The landing shelf against the rim. */ shelf: number;
  /** Speeds at the lip, in mph, that come down on the shelf and under the rock. */ low: number; high: number;
  /** Where the cliff stands and the road goes under it. */ mouth: number;
}
/** Where a lip stands in the world, z pointing south, and which way it is ridden: 1 is east. */
export interface Crossing { x: number; z: number; way: 1 | -1; lines: readonly Line[] }

export const RIM = 270, /** Lip to shelf. */ GAP = 432, /** Half the width of a lane. */ LANE = 12;
/** The road parts here, and is three lanes from the second figure on. */
export const FORK = [-1300, -800] as const;
/** The shelves come level, then the lanes join, all under the rock. */
const LEVEL = [620, 860] as const; export const JOIN = [780, 1180] as const;
export const DAYLIGHT = 1200;
/** The push on the way up to a lip begins here. A miss starts again from RETRY. */
export const STRIP = 760, RETRY = 860;
const SPREAD = 44, FLOOR = 15, SHOULDER = 1.2;
const summit = { name: "High Summit", color: 0x55dcff, rise: 32, run: 122, shelf: 18, low: 450, high: 480, mouth: 494.4 };
const ridge = { name: "Centre Ridge", color: 0xffc21a, rise: 19, run: 92, shelf: 0, low: 430, high: 475, mouth: 521.6 };
const basin = { name: "Low Basin", color: 0xff6a3c, rise: 13, run: 58, shelf: -22, low: 395, high: 445, mouth: 563.2 };
export const RIDGE = 1;
export const CROSSINGS: readonly Crossing[] = [
  { x: 1656, z: -3820, way: 1, lines: [{ ...summit, offset: -SPREAD }, { ...ridge, offset: 0 }, { ...basin, offset: SPREAD }] },
  { x: 2088, z: -4420, way: -1, lines: [{ ...basin, offset: -SPREAD }, { ...ridge, offset: 0 }, { ...summit, offset: SPREAD }] },
];
/** The middle of a line's window in metres a second. */
export const aim = (l: Line) => (l.low + l.high) / 2 / 2.237;

const local = (c: Crossing, x: number, z: number) => ({ d: (x - c.x) * c.way, u: (z - c.z) * c.way });
export const place = (c: Crossing, d: number, u: number) => ({ x: c.x + d * c.way, z: c.z + u * c.way });
/** The crossing somebody is at, from where the road parts to where it is one again. */
export function locate(x: number, z: number, wide = 200): Spot | null {
  for (let c = 0; c < CROSSINGS.length; c++) { const { d, u } = local(CROSSINGS[c], x, z); if (d > FORK[0] && d < DAYLIGHT + 40 && Math.abs(u) < wide) return { c, d, u }; }
  return null;
}
/** How far right of the middle road a line runs. */
export const offset = (l: Line, d: number) => l.offset * smooth(FORK[0], FORK[1], d) * (1 - smooth(JOIN[0], JOIN[1], d));
/** Height of a line above the road that leads to it. */
export const bed = (l: Line, d: number) => d <= 0 ? l.rise * Math.max(0, 1 + d / l.run) ** 1.6 : l.shelf * (1 - smooth(LEVEL[0], LEVEL[1], d));
export function nearestLine({ c, d, u }: Spot) {
  const { lines } = CROSSINGS[c]; let nearest = RIDGE;
  lines.forEach((l, k) => { if (Math.abs(u - offset(l, d)) < Math.abs(u - offset(lines[nearest], d))) nearest = k; });
  return nearest;
}
const overlap = (c: number, d: number) => Math.abs(offset(CROSSINGS[c].lines[RIDGE + 1], d)) < 2 * LANE;
/** The line somebody steering means. While the lanes overlap it is the side they steer for, once that takes them to `u`, off the middle. After that it is the lane they are over. */
export function chosenLine(at: Spot, steer: number, u: number) {
  const side = steer > 0 ? RIDGE + 1 : RIDGE - 1;
  if (!overlap(at.c, at.d)) return nearestLine(at);
  return Math.abs(u) < LANE / 3 ? RIDGE : u * steer > 0 ? side : nearestLine(at);
}
function cliffFace(c: number, u: number) {
  if (Math.abs(u) <= SPREAD * 1.5) return CROSSINGS[c].lines[clamp(Math.round(u / SPREAD) + 1, 0, 2)].mouth;
  return GAP + 14 + noise(u / 40, c + 3) * 70;
}
export const headroom = (l: Line, d: number) => lerp(4, 12, smooth(l.mouth, l.mouth + 45, d));
const HALL = LANE + SHOULDER;
export const onLane = (l: Line, { d, u }: Spot) => Math.abs(u - offset(l, d)) <= HALL;
/** The snow grid lets go of a ramp half a cell before the lip, and falls to the floor of the gorge over one cell. */
export const offLip = (at: Spot | null, cell: number) => !!at && Math.abs(at.d) < cell / 2;
export const crossesRim = (from: Spot | null, to: Spot | null) => !!from && !!to && from.d < GAP && to.d >= GAP;
/** The rock round a line, from the left wall over the roof to the right one: metres right of its middle, metres above its road. */
export const hall = (l: Line, d: number, n = 14) => Array.from({ length: n + 1 }, (_, i) => { const a = Math.PI * (1 - i / n), x = Math.cos(a), y = Math.max(0, Math.sin(a)); return [HALL * Math.sign(x) * Math.abs(x) ** 0.25, headroom(l, d) * y ** 0.25] as const; });
/** Whether a spot of line `k`, `up` metres over the rim, is in the open on another line. Where lanes run together only one of them is drawn. */
export function shared(c: number, k: number, d: number, u: number, up: number) {
  return CROSSINGS[c].lines.some((l, j) => { const v = Math.abs(u - offset(l, d)) / HALL; if (j === k || v >= 1) return false; const top = bed(l, d) + headroom(l, d) * (1 - v ** 8) ** 0.125; return j < k ? up <= top + 0.02 : up < top - 0.02; });
}
/** The underside of the rock over (d, u), above the rim. -Infinity where there is only rock. */
export function ceiling(c: number, d: number, u: number) {
  let top = -Infinity;
  for (const l of CROSSINGS[c].lines) { const k = Math.abs(u - offset(l, d)) / HALL; if (k <= 1) top = Math.max(top, bed(l, d) + headroom(l, d) * (1 - k ** 8) ** 0.125); }
  return top;
}
/** Top of the mountain that covers the road, above the rim. */
export function cover(c: number, d: number, u: number) {
  return (58 + 34 * noise(d / 70 + c * 9, u / 60)) * (1 - smooth(120, 235, Math.abs(u))) * (1 - 0.7 * smooth(1040, DAYLIGHT, d));
}
/** The top of the rock over a lane, for somebody at height `y` who is on it and not in the tunnel. */
export function summitOf(x: number, z: number, y: number): number | null {
  if (y < RIM + 10) return null; const at = locate(x, z); if (!at || at.d <= GAP || at.d >= DAYLIGHT || at.d < cliffFace(at.c, at.u)) return null;
  const top = RIM + cover(at.c, at.d, at.u); return y > top - 4 ? top : null;
}
/** A rider this far over the shelf at the mouth still slips under the lintel: 4 m less the rider's 2.6. */
const SLIP = 1.4, SCRAPE = 1.2;
/** What a sled in the air runs into at (d, u), `y` metres above the rim. */
export function solid({ c, d, u }: Spot, y: number): "shelf" | "face" | null {
  if (d < GAP) return null;
  const l = CROSSINGS[c].lines[nearestLine({ c, d, u })], v = Math.abs(u - offset(l, d));
  if (d < l.mouth && v <= HALL) return y < l.shelf - SCRAPE ? "shelf" : null;
  if (d < cliffFace(c, u)) return null;
  return v <= HALL && y >= bed(l, d) - SCRAPE && (d > l.mouth + 4 || y <= l.shelf + SLIP) ? null : "face";
}
/** The nearest place clear of the rock in front of (d, u). */
export const before = ({ c, d, u }: Spot, hit: "shelf" | "face") => Math.min(d, (hit === "shelf" ? GAP : cliffFace(c, u)) - 1.8);

export function coach(at: Spot, line: number, mph: number, compact = false): { text: string; warn: boolean } | null {
  if (at.d > 0) return null;
  const { lines } = CROSSINGS[at.c], l = lines[line], band = `${l.low}–${l.high} mph`;
  if (overlap(at.c, at.d)) return { text: compact ? "Pick a line" : `Pick a line · ${["left", "middle", "right"].map((side, k) => `${side} ${lines[k].low} to ${lines[k].high}`).join(", ")} mph`, warn: false };
  if (compact) return { text: `${at.d < -STRIP ? "Target" : mph > l.high ? "Brake" : mph < l.low ? "Gas" : "Hold"} · ${band}`, warn: false };
  const goal = `${l.name} · ${l.low} to ${l.high} mph`;
  if (mph > l.high) return { text: `Too fast, ease off · ${goal}`, warn: true };
  return mph < l.low ? { text: `Hold the gas · ${goal}`, warn: at.d > -140 } : { text: `Good speed, hold it there · ${goal}`, warn: false };
}

/** What the canyon knows about the trail: how far round each lip is, and how high the road is that the lines rise and fall from. */
export interface Rush { lips: readonly number[]; base: Float32Array; parted: Uint8Array }
export function rush(t: Track): Rush {
  for (let k = 0; k < 3; k++) blur(t.y, 110);
  const parted = new Uint8Array(t.n), lips = CROSSINGS.map(c => {
    let lip = 0, near = 1e18; for (let i = 0; i < t.n; i++) { const e = (t.x[i] - c.x) ** 2 + (t.z[i] - c.z) ** 2; if (e < near) { near = e; lip = i; } }
    return lip * STEP + (c.x - t.x[lip]) * c.way;
  });
  for (let i = 0; i < t.n; i++) for (const lip of lips) {
    const d = i * STEP - lip; t.y[i] = lerp(t.y[i], RIM, smooth(-2060, -790, d) * (1 - smooth(DAYLIGHT + 40, DAYLIGHT + 260, d)));
    t.half[i] = lerp(t.half[i], LANE, smooth(FORK[0] - 60, FORK[0], d) * (1 - smooth(DAYLIGHT, DAYLIGHT + 60, d))); if (d >= FORK[0] && d <= DAYLIGHT) parted[i] = 1;
  }
  // No beams among the lines: one checkpoint pays for each crossing, back in daylight.
  const paid = lips.map(lip => Math.round((lip + DAYLIGHT + 24) / STEP)); t.gates = [...t.gates.filter(g => !parted[g] && paid.every(p => Math.abs(p - g) > 90)), ...paid].sort((a, b) => a - b);
  const base = t.y.slice();
  for (let i = 0; i < t.n; i++) for (let c = 0; c < lips.length; c++) { const d = i * STEP - lips[c]; if (parted[i] && d > FORK[0] && d < DAYLIGHT) t.y[i] += bed(CROSSINGS[c].lines[RIDGE], d); }
  return { lips, base, parted };
}
/** Height of the road under the lines, `d` metres past a lip. */
export function road({ lips, base }: Rush, c: number, d: number) { const f = clamp((lips[c] + d) / STEP, 0, base.length - 1.001), i = f | 0; return lerp(base[i], base[i + 1], f - i); }

/** The high ground the gorge is cut from. It goes on before the trail is laid, so the trail climbs it like any hill. */
export function mesa(x: number, n: number, land: number) {
  const k = smooth(-430, 870, x) * (1 - smooth(3760, 3900, x)) * smooth(3440, 3730, n) * (1 - smooth(4510, 4800, n));
  return k > 0 ? lerp(land, RIM + (noise(x / 60, n / 60) - 0.5) * 9, k) : land;
}
export const SITE = { x: [340, 3400], z: [-5030, -3270] } as const;
function chasm(x: number, z: number) {
  const n = -z, [east, west] = CROSSINGS, off = Math.min(Math.abs(z - east.z), Math.abs(z - west.z)), away = smooth(72, 190, off), rough = (seed: number) => (noise(n / 95, seed) * 60 + noise(n / 28, seed + 5) * 26) * away;
  const far = (c: Crossing, q: number, seed: number) => Math.abs(z - c.z) <= SPREAD * 1.5 ? cliffFace(q, (z - c.z) * c.way) - GAP : rough(seed);
  const inside = Math.min(x - (east.x - far(west, 1, 11)), west.x + far(east, 0, 17) - x), depth = smooth(0, lerp(0.6, 26, away), inside) * smooth(3290, 3400, n) * (1 - smooth(4850, 5010, n));
  return { depth, floor: FLOOR + noise(x / 30, z / 30) * 9 * smooth(0, 60, inside) };
}
/** The land at a place in the gorge, and whether the trail lies there. `land` is what was there before. */
export function carve(r: Rush, x: number, z: number, land: number, now: number): { y: number; trail: boolean; bare: boolean } {
  const { depth, floor } = chasm(x, z), at = locate(x, z, 240); let y = now, trail = false, bare = depth > 0;
  if (at) {
    const { c, d, u } = at, { lines } = CROSSINGS[c], under = d > GAP && d >= cliffFace(c, u) && d < DAYLIGHT; y = under ? lerp(RIM, land, smooth(70, 110, Math.abs(u))) + cover(c, d, u) : d < DAYLIGHT ? land : now;
    if (depth > 0) y = lerp(y, Math.min(y, floor), depth);
    if (d <= 0) {
      const flat = road(r, c, d); let edge = 1e9, top = flat; for (const l of lines) { const v = Math.abs(u - offset(l, d)); edge = Math.min(edge, v); top = Math.max(top, lerp(flat + bed(l, d), flat, smooth(HALL, HALL + 6, v))); }
      y = lerp(top, y, smooth(HALL + 4, HALL + 32, edge)); trail = edge < LANE + 0.9; bare ||= edge < 26;
    } else if (d >= GAP && d < DAYLIGHT) for (const l of lines) { const v = Math.abs(u - offset(l, d)); if (v <= HALL + 1) { y = road(r, c, d) + bed(lines[nearestLine(at)], d); trail ||= v < LANE + 0.9; } bare ||= v < 20; }
    return { y, trail, bare };
  }
  return { y: depth > 0 ? lerp(y, Math.min(y, floor), depth) : y, trail, bare };
}

/** Keep a camera out of the rock: beside its rider in the lane, and under the lintel in good time. `high` is false for the move sideways, which comes before anything asks how high the ground is. */
export function shelter(r: Rush, rider: { x: number; y: number; z: number }, cam: { x: number; y: number; z: number }, high: boolean): boolean {
  const at = locate(rider.x, rider.z); if (!at || at.d < GAP - 40 || summitOf(rider.x, rider.z, rider.y) !== null) return false;
  const c = CROSSINGS[at.c], l = c.lines[nearestLine(at)], q = local(c, cam.x, cam.z); let { d, u } = q;
  if (!high) {
    if (d < GAP || d > DAYLIGHT) return false;
    if (at.d < l.mouth && rider.y - RIM > l.shelf + SLIP) d = Math.min(d, l.mouth - 1.5);
    if (d > l.mouth - 2) { const k = nearestLine({ c: at.c, d, u }), mid = offset(c.lines[k], d); u = clamp(u, mid - LANE + 1.5, mid + LANE - 1.5); }
    Object.assign(cam, place(c, d, u)); return false;
  }
  if (d > DAYLIGHT) return false;
  if (d < l.mouth) { if (at.d > l.mouth - 45 && rider.y - RIM <= l.shelf + SLIP) cam.y = Math.min(cam.y, RIM + l.shelf + 3.3 + (l.mouth - d) * 0.13); return false; }
  cam.y = Math.min(cam.y, road(r, at.c, d) + ceiling(at.c, d, u) - 0.7); return true;
}
