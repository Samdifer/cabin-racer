import { KINDS } from "./birds";
import { FISH } from "./fishing";
import type { Landing } from "./freestyle";
import { WHO, type Who } from "./legends";
import type { Pack } from "./logbook";
import { isObject } from "./rider";

export type JobId = "race" | "tricks" | "birds" | "calf" | "canyon" | "trout" | "legends";
export interface Jobs { paid?: JobId[]; /** Best tricks in a row. */ tricks?: number; /** Ids of the birds photographed. */ photos?: string[]; legends?: Who[]; /** Inches of the biggest lake trout. */ trout?: number }
export interface Job { id: JobId; who: string; title: string; ask: string; hint: string; pay: number; art: string; target: number; unit?: string; have?: (j: Jobs) => number }
export type Fact =
  | { kind: "finish"; rescued: boolean; cleanCanyon: boolean }
  | { kind: "tricks"; streak: number }
  | { kind: "photo"; bird: string }
  | { kind: "legend"; who: Who }
  | { kind: "calf" }
  | { kind: "fish"; name: string; inches: number };

export const LAKE_TROUT = FISH[3];
export const JOBS: readonly Job[] = [
  { id: "race", who: "Tom Collins", title: "Leave the tow rope home", ask: "Finish one race without a rescue.", hint: "Ring races count too. A tow, a reset or a wreck spoils it, so start the race again.", pay: 1000, art: "Gold ring", target: 1 },
  { id: "tricks", who: "Bob", title: "Three in a row", ask: "Land three tricks in a row.", hint: "On a sled or on skis. A trick counts when you touch down. A crash or a bad landing starts the count again.", pay: 750, art: "skis", target: 3, have: j => j.tricks ?? 0 },
  { id: "birds", who: "Dody", title: "Five for the album", ask: "Photograph five different birds.", hint: "In Free Ride, get off and take out the binoculars. Center a bird, press Use to mark it, then press Use again to take its picture.", pay: 1500, art: "binoculars", target: 5, have: j => j.photos?.length ?? 0 },
  { id: "calf", who: "Park Rangers", title: "Missing calf", ask: "Find a missing baby moose.", hint: "In Free Ride, follow the gold dots on the map and go right up to a calf. Grown moose do not count.", pay: 2000, art: "Moose calf", target: 1 },
  { id: "canyon", who: "SLO mechanic", title: "Perfect Canyon Rush", ask: "Clear both canyon jumps on every lap.", hint: "Race Canyon Rush to the finish. No missed jumps, crashes or rescues, out or back.", pay: 2500, art: "Aspen", target: 1 },
  { id: "trout", who: "Ice fisherman", title: "One for the wall", ask: "Land a lake trout of 26 inches or more.", hint: "Lake trout need the Deepwater rod from the rod shop in your inventory. Then try an ice hole in Free Ride.", pay: 3000, art: LAKE_TROUT, target: 26, unit: " in", have: j => j.trout ?? 0 },
  { id: "legends", who: "Eric Young", title: "Now they will believe you", ask: "Photograph both the Yeti and Bigfoot.", hint: "Both are rare. In Free Ride, stop when you see one, get off and take out the binoculars. Center it and press Use before it runs away.", pay: 5000, art: "binoculars", target: WHO.length, have: j => j.legends?.length ?? 0 },
];
const job = (id: JobId) => JOBS.find(q => q.id === id)!;
const PHOTOS = job("birds").target, STREAK = job("tricks").target, BIGGEST = 33;

export const isPaid = (p: Pack, q: Job) => !!p.jobs?.paid?.includes(q.id);
export const progressOf = (p: Pack, q: Job) => isPaid(p, q) ? q.target : Math.min(q.target, q.have?.(p.jobs ?? {}) ?? 0);

export function jobsIn(raw: unknown): Jobs | undefined {
  const v = isObject(raw) ? raw : {}, among = <T extends string>(all: T[], some: unknown) => all.filter(id => Array.isArray(some) && some.includes(id));
  const count = (n: unknown, most: number) => typeof n === "number" && Number.isInteger(n) && n > 0 && n <= most ? n : 0;
  const paid = among(JOBS.map(q => q.id), v.paid), photos = among(KINDS.map(k => k.id), v.photos).slice(0, PHOTOS), tricks = count(v.tricks, STREAK), legends = among(WHO, v.legends), trout = count(v.trout, BIGGEST);
  const jobs: Jobs = { ...(paid.length ? { paid } : {}), ...(tricks ? { tricks } : {}), ...(photos.length ? { photos } : {}), ...(legends.length ? { legends } : {}), ...(trout ? { trout } : {}) };
  return Object.keys(jobs).length ? jobs : undefined;
}

/** Writes down what happened and pays for every job it completes, in one go and only once. Null when it changes nothing, so there is nothing to save. */
export function credit(p: Pack, fact: Fact): Job[] | null {
  const now: Jobs = { ...p.jobs }, did: JobId[] = [];
  switch (fact.kind) {
    case "finish": if (!fact.rescued) did.push("race"); if (fact.cleanCanyon) did.push("canyon"); break;
    case "calf": did.push("calf"); break;
    case "tricks": if (Math.min(fact.streak, STREAK) > (now.tricks ?? 0)) now.tricks = Math.min(fact.streak, STREAK); break;
    case "photo": if (wantsPhoto(p, fact.bird)) now.photos = [...(now.photos ?? []), fact.bird]; break;
    case "legend": if (!now.legends?.includes(fact.who)) now.legends = [...(now.legends ?? []), fact.who]; break;
    case "fish": if (fact.name === LAKE_TROUT && fact.inches > (now.trout ?? 0)) now.trout = Math.min(fact.inches, BIGGEST); break;
  }
  const done = JOBS.filter(q => !isPaid(p, q) && (did.includes(q.id) || (q.have?.(now) ?? 0) >= q.target));
  if (done.length) { now.paid = [...(now.paid ?? []), ...done.map(q => q.id)]; p.balance += done.reduce((sum, q) => sum + q.pay, 0); }
  else if (now.tricks === p.jobs?.tricks && now.photos === p.jobs?.photos && now.legends === p.jobs?.legends && now.trout === p.jobs?.trout) return null;
  p.jobs = now;
  return done;
}
export const wantsPhoto = (p: Pack, bird: string) => KINDS.some(k => k.id === bird) && !isPaid(p, job("birds")) && !p.jobs?.photos?.includes(bird) && (p.jobs?.photos?.length ?? 0) < PHOTOS;
export const pictured = (p: Pack): string[] => [...(p.jobs?.photos ?? []), ...(p.jobs?.legends ?? [])];
/** Tricks landed in a row on skis. A press or a rail earns points, but nothing has touched down yet. */
export const skiStreak = (n: number, l: Landing) => l.quality !== "clean" ? 0 : l.kind === "air" && l.name ? n + 1 : n;
