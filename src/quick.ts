import type { Scheme } from "./input";
import type { Names } from "./school";
import { LOOSE, type Sled } from "./sim";
import type { Mode, Settings } from "./ui";

export type RacePreset = Pick<Settings, "track" | "players" | "laps" | "rivals" | "level" | "night" | "weather"> & Partial<Pick<Settings, "route" | "speed" | "steerAssist">> & { sled?: Settings["riders"][number]["sled"] };
export const QUICK: RacePreset = { track: "lake", players: 1, laps: 1, rivals: 3, level: 3, night: false, weather: "fair", steerAssist: [true, false], sled: "Aspen" };

/** Settings for one preset race. Nothing it changes reaches `base`, except the controls and the sound, which are the player's own everywhere. */
export function detached(base: Settings, { sled, ...rules }: RacePreset): Settings {
  const s: Settings = { ...structuredClone(base), horses: false, speed: {}, boom: [], ...structuredClone(rules), controls: base.controls };
  if (sled) for (const r of s.riders) r.sled = sled;
  return Object.defineProperties(s, Object.fromEntries((["sound", "music", "radio"] as const).map(k => [k, { enumerable: true, get: () => base[k], set: (v: never) => { base[k] = v; } }])));
}

export type Bound = Extract<Mode, "race" | "rings" | "ride" | "ski">;
export const BOUND: Record<Bound, string> = { race: "Race", rings: "Ring race", ride: "Free ride", ski: "Ski park" };
export const boundFor = (v: string | null) => (Object.keys(BOUND) as Bound[]).find(k => k === v) ?? null;

/** How long before a jump Tom's advice shows, in metres. */
const AHEAD = 130;
/** The first two jumps are too short for a roll that starts late. */
type Flown = Pick<Sled, "s" | "air" | "grounded" | "spin" | "spinWant" | "tricks">;
export function quickTip(s: Flown, goal: { closed: boolean; won: boolean }, n: Names, kind: Scheme, since: number, jumps: readonly number[]): string {
  const early = jumps.slice(0, 3), [first, , third] = early;
  if (goal.closed) return since > 9 ? "" : goal.won ? "Goal made! Race on to the finish" : "Not this time. Race on, or try again and roll off a jump";
  const steer = kind === "touch" ? "thumb left or right" : kind === "pad" ? "[L] left or right" : n.steer.replace(" and ", " or ");
  if (!s.grounded && s.air >= LOOSE) return s.spin !== s.spinWant ? "Let go and land" : s.tricks || s.air > (s.s < third ? 0.5 : 1) ? "" : `Now: ${n.drift} + ${steer}`;
  if (early.some(at => s.s > at - AHEAD && s.s < at)) return `Jump ahead. In the air: ${n.drift} + ${steer}, then let go`;
  return s.s < first ? `1,000 points by checkpoint 3. Hold ${n.go}, ${n.boost} to boost` : s.s < third ? `One roll is worth 250. ${n.boost} to boost` : "";
}
