import { PARK } from "./downhill";
import { RODS } from "./fishing";
import { type Breed, BREEDS, HORSE_NAMES } from "./herds";
import { type Jobs, jobsIn } from "./jobs";
import { type Pantry, pantryIn } from "./pantry";
import { isObject, SLEDS, type SledId } from "./rider";
import { saveKey } from "./session";
import { MAPS } from "./valley";

export const SHIFTS = ["cabin", "marina", "dam"] as const;
export type ShiftId = typeof SHIFTS[number];
export interface Pack { balance: number; rod: number; owned?: number; light: boolean; cocoa?: true; rifle?: true; mounts?: true; tuned?: SledId[]; /** Best seconds of each grooming job this rider was paid for. */ groomed?: Partial<Record<ShiftId, number>>; breeds?: Partial<Record<Breed, Sighting>>; goals?: Record<string, number>; jobs?: Jobs; pantry?: Pantry }
export const CUP = 100, TUNE = 10000, DRINK = 90;
export const FAST = " · 500 mph";
export interface RecordRun { track: string; route: string; name: string; points: number; time: number }
export interface Sighting { track: string; name: string; x: number; z: number; inches?: number }
const KEY = saveKey("cabin-racer-logbook");
const validTrack = (id: unknown) => MAPS.some(l => l.id === id);
const breedsIn = (p: unknown) => {
  const v = isObject(p) ? p : {}, out: NonNullable<Pack["breeds"]> = {};
  for (const b of BREEDS) {
    const f = v[b];
    if (isObject(f) && typeof f.track === "string" && validTrack(f.track) && typeof f.x === "number" && Number.isFinite(f.x) && typeof f.z === "number" && Number.isFinite(f.z)) out[b] = { track: f.track, name: HORSE_NAMES[b], x: f.x, z: f.z };
  }
  return out;
};
const pack = (p: unknown): Pack => {
  const v = isObject(p) ? p : {}, list: unknown[] = Array.isArray(v.tuned) ? v.tuned : [];
  const tuned = (Object.keys(SLEDS) as SledId[]).filter(id => list.includes(id)), breeds = breedsIn(v.breeds);
  const times = isObject(v.groomed) ? v.groomed : {}, groomed = SHIFTS.flatMap(id => { const t = times[id]; return typeof t === "number" && Number.isFinite(t) && t > 0 ? [[id, t]] : []; });
  const goals = Object.entries(isObject(v.goals) ? v.goals : {}).filter((e): e is [string, number] => /^[\w-]{1,40}$/.test(e[0]) && Number.isSafeInteger(e[1]) && Number(e[1]) > 0);
  const jobs = jobsIn(v.jobs), pantry = pantryIn(v.pantry);
  return {
    balance: typeof v.balance === "number" && Number.isSafeInteger(v.balance) && v.balance > 0 ? v.balance : 0,
    rod: RODS.findIndex((_, i) => i === v.rod) > 0 ? Number(v.rod) : 0,
    ...(RODS.some((_, i) => i === v.owned && i > Number(v.rod)) ? { owned: Number(v.owned) } : {}),
    light: v.light === true,
    ...(v.cocoa === true ? { cocoa: true } : {}),
    ...(v.rifle === true ? { rifle: true } : {}),
    ...(v.mounts === true ? { mounts: true } : {}),
    ...(tuned.length ? { tuned } : {}),
    ...(Object.keys(breeds).length ? { breeds } : {}),
    ...(groomed.length ? { groomed: Object.fromEntries(groomed) } : {}),
    ...(goals.length ? { goals: Object.fromEntries(goals) } : {}),
    ...(jobs ? { jobs } : {}),
    ...(pantry ? { pantry } : {}),
  };
};
export function equip(p: Pack, rod: number) {
  const owned = p.owned ?? p.rod;
  if (!RODS[rod] || rod > owned) return false;
  p.owned = owned; p.rod = rod;
  return true;
}
export function buy(p: Pack, rod: number) {
  const item = RODS[rod];
  if (!item || rod <= (p.owned ?? p.rod) || p.balance < item.cost) return false;
  p.balance -= item.cost;
  p.rod = rod; delete p.owned;
  return true;
}

export function buyCocoa(p: Pack) {
  if (p.cocoa || p.balance < CUP) return false;
  p.balance -= CUP; p.cocoa = true;
  return true;
}
export function drinkCocoa(p: Pack, sled: { drink: number }) {
  if (!p.cocoa || sled.drink > 0) return false;
  delete p.cocoa; sled.drink = DRINK;
  return true;
}
export function buyTune(p: Pack, model: SledId) {
  if (p.tuned?.includes(model) || p.balance < TUNE) return false;
  p.balance -= TUNE; p.tuned = [...(p.tuned ?? []), model];
  return true;
}
export function markBreed(p: Pack, breed: Breed, at: Omit<Sighting, "name" | "inches">) {
  if (p.breeds?.[breed]) return false;
  p.breeds = { ...p.breeds, [breed]: { track: at.track, name: HORSE_NAMES[breed], x: at.x, z: at.z } };
  return true;
}
export const breedCount = (p: Pack) => Object.keys(p.breeds ?? {}).length;

export class Logbook {
  packs: Pack[];
  runs: RecordRun[];
  finds: Sighting[];
  constructor(raw: unknown) {
    const o = isObject(raw) ? raw : {}, packs = Array.isArray(o.packs) ? o.packs : [];
    this.packs = [pack(packs[0]), pack(packs[1])];
    this.runs = Array.isArray(o.runs) ? o.runs.filter(r => isObject(r) && validTrack(r.track) && typeof r.name === "string" && typeof r.route === "string" && Number.isSafeInteger(r.points) && typeof r.time === "number" && Number.isFinite(r.time) && r.time >= 0) : [];
    this.finds = Array.isArray(o.finds) ? o.finds.filter(f => isObject(f) && validTrack(f.track) && typeof f.name === "string" && Number.isFinite(f.x) && Number.isFinite(f.z) && (f.inches === undefined || Number.isSafeInteger(f.inches))) : [];
  }
  achievements(birds: string[], fish: readonly string[], mammals: string[]) {
    const count = (names: readonly string[]) => names.filter(name => this.finds.some(f => f.name === name)).length;
    const timed = this.runs.filter(r => r.time > 0);
    const medal = (title: string, goal: string, value: number, target = 1) =>
      ({ title, goal, value: Math.min(value, target), target, earned: value >= target });
    return [
      medal("First tracks", "Finish a race", timed.filter(r => r.route !== PARK).length),
      medal("Through the clouds", "Finish a ring race", timed.filter(r => r.route === "Ring race" || r.route === "Ring race" + FAST).length),
      medal("High score", "Post 2,500 points in one ride or race", Math.max(0, ...this.runs.map(r => r.points)), 2500),
      medal("Trail scout", "Discover wildlife on three maps", new Set(this.finds.map(f => f.track)).size, 3),
      medal("Sharp eyes", "Mark every bird", count(birds), birds.length),
      medal("Wild neighbors", "Find three different mammals", count(mammals), 3),
      medal("First catch", "Land a fish", count(fish)),
      medal("Tackle box", "Upgrade a fishing rod", Math.max(...this.packs.map(p => p.owned ?? p.rod))),
      medal("Lake expert", "Catch every fish species", count(fish), fish.length),
      medal("Park rider", "Finish a timed run at Rabbit Ears Park", timed.filter(r => r.route === PARK).length),
    ];
  }
  static load() {
    try { return new Logbook(JSON.parse(localStorage.getItem(KEY) ?? "null")); }
    catch { return new Logbook(null); }
  }
  save() { try { localStorage.setItem(KEY, JSON.stringify(this)); } catch { /* Play on without browser storage. */ } }
  discover(find: Sighting) {
    const old = this.finds.find(f => f.name === find.name && f.track === find.track);
    if (!old) this.finds.push(find);
    else if (find.inches && find.inches > (old.inches ?? 0)) Object.assign(old, find);
    else return;
    this.save();
  }
  top(track: string, route: string, by: "time" | "points") {
    return this.runs.filter(r => r.track === track && r.route === route && (by !== "time" || r.time > 0))
      .sort((a, b) => by === "time" ? a.time - b.time : b.points - a.points).slice(0, 10);
  }
  record(run: RecordRun) {
    this.runs.push(run);
    const keep = new Set([...this.top(run.track, run.route, "time"), ...this.top(run.track, run.route, "points")]);
    this.runs = this.runs.filter(r => r.track !== run.track || r.route !== run.route || keep.has(r));
    this.save();
  }
}
