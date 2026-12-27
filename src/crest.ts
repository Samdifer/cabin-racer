import type { Place } from "./levels";
import type { Land } from "./world";
import { lerp, smooth } from "./util";

/** The survey's name for the snowmobile trail round Steamboat Lake. */
export const LAKE_TRAIL = "Lake single-track";
/** The two ends of the top of Steamboat Lake Dam, south first, in metres east and north of the cabin. */
export const CREST: readonly [Place, Place] = [[2432, 352], [2561, 775]];
const [SOUTH, NORTH] = CREST, EAST = NORTH[0] - SOUTH[0], UP = NORTH[1] - SOUTH[1];
export const SPAN = Math.hypot(EAST, UP);
/** A place on the dam: metres from the south end, and metres east of the middle, down the dry side. */
export const onCrest = (along: number, side: number): Place => [SOUTH[0] + (EAST * along + UP * side) / SPAN, SOUTH[1] + (UP * along - EAST * side) / SPAN];

/** Where the way over the dam leaves the surveyed trail and joins it again. The survey has the old road on the ice between them. */
export const LEAVES: Place = [2243.3, 263.1], JOINS: Place = [2428.6, 1295.4];
const round = (p: Place[], times: number): Place[] => times === 0 ? p : round([p[0], ...p.slice(1).flatMap((b, i): Place[] => [0.25, 0.75].map((t): Place => [lerp(p[i][0], b[0], t), lerp(p[i][1], b[1], t)])), p[p.length - 1]], times - 1);
const OVER = round([
  LEAVES, [2285, 279], [2324, 292], [2394, 320], [2424, 336], onCrest(22, 0),
  onCrest(SPAN - 26, 0), [2561, 777], [2532, 795], [2498, 816], [2476, 847], [2461, 884], [2442, 936], [2426, 994],
  [2422, 1060], [2423, 1271], [2423, 1285], JOINS,
], 4);
/** Lay a survey line of the lake trail over the dam. Both copies of it, the race and the road, go through here. */
export function overDam(line: readonly Place[]): Place[] {
  const by = (q: Place) => (p: Place) => Math.hypot(p[0] - q[0], p[1] - q[1]) < 7, a = line.findIndex(by(LEAVES)), b = line.findLastIndex(by(JOINS));
  if (a < 0 || b <= a) throw new Error("The lake trail no longer passes both ends of the dam");
  return [...line.slice(0, a), ...OVER, ...line.slice(b + 1)].map(([x, n]) => [x, n]);
}

export const SPUR = [185, 255] as const;
const SPUR_MIDDLE = (SPUR[0] + SPUR[1]) / 2;
const FLAT = 3.4, SHOULDER = 8, CREST_HEIGHT = 4, SPUR_RISE = 0.4;
export const OUTLET: Place = [2604, 679.5], CHANNEL_END: Place = [2645, 662];
export const CREEK = round([OUTLET, [2625, 670.5], CHANNEL_END, [2662, 653], [2684, 652.5], [2712, 650], [2728, 640], [2752, 627], [2772, 603], [2788, 588], [2806, 566], [2800, 540], [2809, 516], [2822, 494], [2824, 474], [2846, 462], [2874, 464], [2898, 448], [2926, 442]], 3);
/** No trees on the dam or in its outlet. The aerial's tree finder took the intake for one. */
export const CLEARINGS: readonly [Place, Place, number][] = [[SOUTH, NORTH, 26], [OUTLET, CHANNEL_END, 9]];
export function crown(g: Land, h: Float32Array, kind: Uint8Array, ice: number) {
  const col = (x: number) => Math.floor((x - g.x0) / g.cell), row = (n: number) => Math.floor((-n - g.z0) / g.cell);
  for (let j = row(NORTH[1] + SHOULDER); j <= row(SOUTH[1] - SHOULDER); j++) for (let i = col(SOUTH[0] - SHOULDER); i <= col(NORTH[0] + SHOULDER); i++) {
    const x = (i + 0.5) * g.cell + g.x0 - SOUTH[0], n = -((j + 0.5) * g.cell + g.z0) - SOUTH[1], along = (x * EAST + n * UP) / SPAN, side = Math.abs(x * UP - n * EAST) / SPAN, o = j * g.cols + i;
    const k = (1 - smooth(FLAT, SHOULDER, side)) * smooth(0, 25, along) * (1 - smooth(SPAN - 20, SPAN, along)); if (k <= 0 || kind[o] === ice) continue;
    h[o] = lerp(h[o], CREST_HEIGHT + SPUR_RISE * (1 - smooth(8, 42, Math.abs(along - SPUR_MIDDLE))), k);
  }
}
