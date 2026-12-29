import { groundAt } from "./grounds";
import type { Pack } from "./logbook";
import { isObject } from "./rider";

export type Species = "elk" | "bear" | "antelope";
/** What each animal gives. `xp` is for one portion cooked well, `seconds` is how long that portion makes the rider run faster. */
export const GAME: Record<Species, { name: string; portions: number; dish: string; xp: number; seconds: number }> = {
  elk: { name: "Elk", portions: 8, dish: "Elk stew", xp: 40, seconds: 120 },
  bear: { name: "Black bear", portions: 6, dish: "Bear chili", xp: 60, seconds: 180 },
  antelope: { name: "Pronghorn", portions: 4, dish: "Pronghorn skillet", xp: 30, seconds: 90 },
};
export const SPECIES: readonly Species[] = ["elk", "bear", "antelope"];
/** A rider's one hunt. Only an animal still lying where it fell has a place on the map. */
export type Harvest =
  | { step: "tag"; species: Species }
  | { step: "down"; species: Species; x: number; z: number }
  | { step: "dressed" | "loaded"; species: Species };
export interface Cuts { raw: number; cooked: number; burnt: number }
export interface Pantry { hunt?: Harvest; meat: Record<Species, Cuts>; snacks: number; xp: number }

export const SNACK = { seconds: 15, most: 3 };
const LEVELS = [0, 80, 200, 360, 560, 800, 1100, 1500];
const BURN: Record<Species, { chance: number; safe: number }> = { antelope: { chance: 0.3, safe: 4 }, elk: { chance: 0.4, safe: 6 }, bear: { chance: 0.5, safe: 8 } };

const count = (n: unknown, most = Number.MAX_SAFE_INTEGER) => typeof n === "number" && Number.isSafeInteger(n) && n > 0 && n <= most ? n : 0;
const cuts = (raw?: unknown): Cuts => { const v = isObject(raw) ? raw : {}; return { raw: count(v.raw), cooked: count(v.cooked), burnt: count(v.burnt) }; };
const meatIn = (raw?: unknown): Pantry["meat"] => { const v = isObject(raw) ? raw : {}; return { elk: cuts(v.elk), bear: cuts(v.bear), antelope: cuts(v.antelope) }; };
function huntIn(raw: unknown): Harvest | undefined {
  const { step, species: id, x, z } = isObject(raw) ? raw : {}, species = SPECIES.find(s => s === id);
  if (!species) return;
  if (step === "tag" || step === "dressed" || step === "loaded") return { step, species };
  if (step === "down" && typeof x === "number" && typeof z === "number" && groundAt({ x, z })?.species === species)
    return { step, species, x, z };
}

/** The rider's own pantry, live. The first look puts an empty one in the pack, and the logbook drops it again if it stays empty. */
export const pantry = (p: Pack): Pantry => p.pantry ??= { meat: meatIn(), snacks: 0, xp: 0 };
/** Reads a saved pantry and drops whatever is damaged. Undefined when nothing is left. */
export function pantryIn(raw: unknown): Pantry | undefined {
  const v = isObject(raw) ? raw : {}, hunt = huntIn(v.hunt), meat = meatIn(v.meat), snacks = count(v.snacks, SNACK.most), xp = count(v.xp);
  if (hunt || snacks || xp || SPECIES.some(s => meat[s].raw || meat[s].cooked || meat[s].burnt)) return { ...(hunt ? { hunt } : {}), meat, snacks, xp };
}

/** Takes a tag or swaps an unused one. Null hands it back. */
export function tag(p: Pack, s: Species | null): boolean {
  const q = pantry(p);
  if ((q.hunt && q.hunt.step !== "tag") || (q.hunt?.species ?? null) === s) return false;
  if (s) q.hunt = { step: "tag", species: s }; else delete q.hunt;
  return true;
}
export function harvest(p: Pack, s: Species, x: number, z: number): boolean {
  const q = pantry(p);
  if (q.hunt?.step !== "tag" || q.hunt.species !== s || groundAt({ x, z })?.species !== s) return false;
  q.hunt = { step: "down", species: s, x, z };
  return true;
}
export function dress(p: Pack): boolean {
  const q = pantry(p);
  if (q.hunt?.step !== "down") return false;
  q.hunt = { step: "dressed", species: q.hunt.species };
  return true;
}
export function loadGame(p: Pack): boolean {
  const q = pantry(p);
  if (q.hunt?.step !== "dressed") return false;
  q.hunt = { step: "loaded", species: q.hunt.species };
  return true;
}
/** Turns the animal on the sled into raw portions and says how many, 0 for none. */
export function butcher(p: Pack): number {
  const q = pantry(p);
  if (q.hunt?.step !== "loaded") return 0;
  const { species } = q.hunt, { portions } = GAME[species];
  q.meat[species].raw += portions; delete q.hunt;
  return portions;
}

/** The rider's level, and the total XP at which the next one starts. Null at the top. */
export function cooking(xp: number): { level: number; next: number | null } {
  const level = LEVELS.filter(at => at <= xp).length;
  return { level, next: LEVELS[level] ?? null };
}
export function burnChance(xp: number, s: Species): number {
  const { chance, safe } = BURN[s];
  return chance * Math.max(0, 1 - (cooking(xp).level - 1) / (safe - 1));
}
/** Cooks one raw portion. A burnt one teaches nothing. Null when there is none to cook. */
export function cook(p: Pack, s: Species, roll = Math.random()): "cooked" | "burnt" | null {
  const q = pantry(p), meat = q.meat[s];
  if (!meat.raw) return null;
  const done = roll < burnChance(q.xp, s) ? "burnt" : "cooked";
  meat.raw--; meat[done]++;
  if (done === "cooked") q.xp += GAME[s].xp;
  return done;
}
/** Eats one cooked portion or one snack. Refused while any meal's boost still runs, as at the restaurant. */
export function eat(p: Pack, s: Species | "snack", meal: { seconds: number }): boolean {
  const q = pantry(p);
  if (meal.seconds > 0 || !(s === "snack" ? q.snacks : q.meat[s].cooked)) return false;
  if (s === "snack") q.snacks--; else q.meat[s].cooked--;
  meal.seconds = (s === "snack" ? SNACK : GAME[s]).seconds;
  return true;
}
/** Pockets one snack, unless the pocket is full. */
export function takeSnack(p: Pack): boolean {
  const q = pantry(p);
  if (q.snacks >= SNACK.most) return false;
  q.snacks++;
  return true;
}
