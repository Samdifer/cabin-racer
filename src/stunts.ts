import type { Level, Place } from "./levels";
import { GAP, RETRY, rush, type Rush } from "./canyon";
import { STEP, type Track } from "./track";
import { clamp, lerp, smooth } from "./util";

const APRON = 160;
function stadium([x, n]: Place, bearing: number, long: number, r: number) {
  const a = (bearing * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a), at = (along: number, left: number): Place => [x + c * along - s * left, n + s * along + c * left];
  const loop: Place[] = [], bend = Math.ceil(r / 22), line = (from: number, to: number, left: number) => { const n = Math.round(Math.abs(to - from) / 80); for (let k = 0; k < n; k++) loop.push(at(from + ((to - from) * k) / n, left)); };
  const turn = (x: number, side: number) => { for (let k = 0; k < bend; k++) { const t = (side + k / bend) * Math.PI; loop.push(at(x + r * Math.sin(t), r * (1 - Math.cos(t)))); } };
  line(0, long, 0); turn(long, 0); line(long, -APRON, 2 * r); turn(-APRON, 1); line(-APRON, 0, 0);
  return { loop, at };
}
type Leg = { run: number } | { leftDegrees: number; r: number };
function circuit(start: Place, legs: Leg[]) {
  let [x, n] = start, h = 0, from = 0;
  const parts = legs.map(leg => {
    const turn = "leftDegrees" in leg ? (leg.leftDegrees * Math.PI) / 180 : 0, long = "leftDegrees" in leg ? Math.abs(turn) * leg.r : leg.run, part = { x, n, h, from, turn, long };
    [x, n] = point(part, long); h += turn; from += long; return part;
  });
  function point(p: { x: number; n: number; h: number; turn: number; long: number }, d: number): Place {
    if (!p.turn) return [p.x + Math.cos(p.h) * d, p.n + Math.sin(p.h) * d];
    const r = p.long / p.turn, a = p.h + d / r; return [p.x + r * (Math.sin(a) - Math.sin(p.h)), p.n + r * (Math.cos(p.h) - Math.cos(a))];
  }
  const loop = parts.flatMap(p => { const many = Math.ceil(p.long / 30); return Array.from({ length: many }, (_, k) => point(p, (k * p.long) / many)); });
  return { loop, at: (d: number) => { const p = parts.findLast(p => p.from <= d)!; return point(p, d - p.from); } };
}
const EASTINGS: Place[] = [[580, 2280], [2280, 434], [434, 2196], [2196, 370]], HAIRPIN = 85;
const onLeg = (k: number, along: number): Place => [EASTINGS[k][0] + Math.sign(EASTINGS[k][1] - EASTINGS[k][0]) * along, 544 + 2 * HAIRPIN * k];
/** Where each straight runs out. */
export const BENDS = EASTINGS.map(([from, to], k) => onLeg(k, Math.abs(to - from)));
function fourStraights() {
  const loop: Place[] = [], line = (from: number, to: number, north: number) => { const n = Math.round(Math.abs(to - from) / 70); for (let k = 0; k < n; k++) loop.push([from + ((to - from) * k) / n, north]); };
  EASTINGS.forEach(([from, to], k) => {
    const [, north] = onLeg(k, 0), home = k === 3, r = home ? HAIRPIN * 3 : HAIRPIN, many = home ? 30 : 5, side = k % 2 ? -1 : 1; line(from, to, north);
    for (let j = 0; j < many; j++) { const t = (j * Math.PI) / many; loop.push([to + side * r * Math.sin(t), north + (home ? -r : r) * (1 - Math.cos(t))]); }
  });
  line(EASTINGS[3][1], EASTINGS[0][0], 544); return loop;
}
const plain: Pick<Level, "survey" | "exag" | "clear" | "hills" | "cuts" | "roofs" | "animals" | "calves" | "sun" | "sky"> = { survey: "valley", exag: 1, clear: 0, sun: [284, 21], sky: "Sunset", hills: [], cuts: [], roofs: [], animals: [], calves: [] };
const ice = circuit([465, 592], [
  { run: 1784 }, { leftDegrees: 135, r: 178 }, { run: 695 }, { leftDegrees: 90, r: 185 }, { run: 605 }, { leftDegrees: -45, r: 223 }, { run: 200.3 },
  { leftDegrees: -90, r: 253 }, { leftDegrees: 90, r: 253 }, { leftDegrees: 90, r: 154 }, { run: 500.2 }, { leftDegrees: 90, r: 154 }, { run: 135 },
]), canyon = stadium([-430, 3820], 0, 3850, 300);

export const STUNTS: Level[] = [
  { ...plain, id: "lake", name: "Lake Launch", board: "LAKE LAUNCH", sub: "TWELVE JUMPS  ·  ALL ICE", loop: fourStraights(),
    jumps: [
      { at: onLeg(0, 236), rise: 4, run: 30 }, { at: onLeg(0, 540), rise: 7, run: 40, kind: "table" }, { at: onLeg(0, 838), rise: 18, run: 63 },
      { at: onLeg(1, 200), rise: 6, run: 38, kind: "double" }, { at: onLeg(1, 500), rise: 13, run: 55, kind: "table" }, { at: onLeg(1, 830), rise: 26, run: 85 },
      { at: onLeg(2, 150), rise: 1.5, run: 16, kind: "rollers" }, { at: onLeg(2, 410), rise: 16, run: 60 }, { at: onLeg(2, 720), rise: 29, run: 92 },
      { at: onLeg(3, 190), rise: 10, run: 48, kind: "table" }, { at: onLeg(3, 490), rise: 20, run: 70 }, { at: onLeg(3, 870), rise: 32, run: 100 },
    ],
    pads: [onLeg(0, 95), onLeg(0, 380), onLeg(0, 730), onLeg(1, 380), onLeg(1, 650), onLeg(2, 290), onLeg(2, 610), onLeg(3, 365), onLeg(3, 730)] },
  { ...plain, id: "iceway", name: "Under the Ice", board: "UNDER THE ICE", sub: "FOUR DIVES  ·  MIND THE GAPS", loop: ice.loop, jumps: [], pads: [2275, 3560, 5290].map(ice.at) },
  { ...plain, id: "canyon", name: "Canyon Rush", board: "CANYON RUSH", sub: "TWO JUMPS  ·  THREE LINES", fast: true, loop: canyon.loop, jumps: [], pads: [] },
];

export const isStunt = (id: string) => STUNTS.some(l => l.id === id);

export interface Leap { back: number; lip: number; land: number }
export const GLASS = { wide: 17.5, high: 12 }, SHELL = { wide: 30, high: 17.5 };
/** Metres the ice face and its ring of light stand out past each end of a tunnel, and how far past each end the camera is still held inside. */
export const MOUTH = { face: 1.4, ring: 1.7, clear: 2.2 };
/** The frozen lake over a tunnel is solid. It reaches firm ice `wide` metres out and `past` metres beyond each end. Whoever is above the glass, and no deeper than `low`, is on top of it. */
export const ROOF = { wide: 36, past: 3, low: -7 };
/** The most the ice moves a sled in one step, in metres, so that nobody is snatched up or down into place. */
export const NUDGE = 0.3;
const ICE_PROFILE: readonly (readonly [at: number, height: number])[] = [
  [40, 0], [220, -19], [610, -19], [790, 0],
  [910, 0], [1090, -19], [2060, -19], [2240, 0],
  [2391, 0], [2445, -8], [2490, -8], [2720, -32], [3330, -32], [3520, -16], [3770, -16], [3940, 0],
  [4060, 0], [4270, -24], [4470, -24], [4570, -19], [4670, -24], [4890, -24],
  [5110, -8], [5260, -8], [5470, 7], [5500, 7], [5600, 0],
];
/** Where the trail is broken off: a lip that climbs `rise` metres over the last `run`, and a crevasse to the far edge. */
export interface Gap extends Leap { rise: number; run: number }
export const GAPS: readonly Gap[] = [{ back: 770, lip: 894, land: 924, rise: 6, run: 42 }, { back: 2255, lip: 2390, land: 2446, rise: 5, run: 50 }];
const TUNNELS = [[300, 664], [1500, 1700], [1765, 2114], [3060, 3784], [4330, 5010]] as const;
export const CRYSTAL_RANGE = [3500, 3780] as const;
const PIT = 9;
function ride(d: number) {
  const k = ICE_PROFILE.findIndex(([at]) => at > d); if (k < 1) return 0;
  const [a, from] = ICE_PROFILE[k - 1], [b, to] = ICE_PROFILE[k]; return lerp(from, to, smooth(a, b, d));
}

export interface Shape { leaps: readonly Leap[]; shelf: Float32Array; fade: Float32Array; tube: Uint8Array; tubes: [number, number][]; rush?: Rush }
/** No single road here: a gap, or the part of the canyon where it is three lines. */
export const open = (cast: Shape | undefined, i: number) => !!cast?.rush?.parted[i] || !!cast?.leaps.some(l => i * STEP > l.lip + 0.2 && i * STEP < l.land);
export const arch = ({ wide, high }: typeof GLASS, side: number) => high * Math.cbrt(Math.max(0, 1 - Math.abs(side / wide) ** 3));

export function shape(id: Level["id"], t: Track): Shape | undefined {
  if (id !== "iceway" && id !== "canyon") return;
  const { n, y } = t, shelf = Float32Array.from(t.half, h => h + 1.5), fade = new Float32Array(n).fill(24), tube = new Uint8Array(n), tubes: [number, number][] = [];
  if (id === "canyon") {
    const land = y.slice(), r = rush(t);
    for (let i = 0; i < n; i++) { shelf[i] = t.half[i] + 1.5; fade[i] = clamp(Math.abs(y[i] - land[i]) * 1.1, 24, 32); }
    return { leaps: r.lips.map(lip => ({ back: lip - RETRY, lip, land: lip + GAP })), shelf, fade, tube, tubes, rush: r };
  }
  for (let i = 0; i < n; i++) {
    const d = i * STEP; y[i] = ride(d);
    for (const { lip, rise, run } of GAPS) if (d > lip - run && d <= lip + 0.2) y[i] += rise * Math.min(1, 1 + (d - lip) / run) ** 1.6;
    const gap = GAPS.find(g => d > g.lip + 0.2 && d < g.land);
    if (gap) { y[i] -= PIT * smooth(0, 2, d - gap.lip) * (1 - smooth(gap.land - 16, gap.land - 1, d)); shelf[i] = 40; fade[i] = 5; }
    else if (y[i] < -0.4) { tube[i] = +TUNNELS.some(([a, b]) => d >= a && d <= b); shelf[i] = tube[i] ? SHELL.wide + 1 : GLASS.wide; fade[i] = tube[i] ? 3 : 9; }
  }
  for (const [a, b] of TUNNELS) tubes.push([Math.ceil(a / STEP), Math.floor(b / STEP)]);
  return { leaps: GAPS, shelf, fade, tube, tubes };
}
