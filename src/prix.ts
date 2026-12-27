import { TIERS } from "./difficulty";
import type { Level } from "./levels";
import { realistic, type Route, ROUTES } from "./real";
import { isObject, isPrize, type PrizeSled, type SledId, starter, STOCK_SLEDS } from "./rider";
import { saveKey } from "./session";
import { choose, el, type Settings } from "./ui";
import { levelOf } from "./valley";

type Track = Level["id"];
export interface Leg { readonly track: Track; readonly route?: Route }
export interface Cup { readonly id: string; readonly name: string; readonly prize: PrizeSled; readonly legs: readonly Leg[] }
export const CUPS: readonly Cup[] = [
  { id: "timber", name: "Timber Cup", prize: "Badger", legs: [{ track: "quay" }, { track: "creek" }, { track: "timber" }] },
  { id: "ice", name: "Ice Cup", prize: "Otter", legs: [{ track: "park" }, { track: "lake" }, { track: "iceway" }] },
  { id: "summit", name: "Summit Cup", prize: "Kestrel", legs: [{ track: "sand" }, { track: "real", route: "road" }, { track: "canyon" }] },
];
/** Stars out of nine that win a cup, once all three races are finished. */
export const ENOUGH = 5;
/** What every Grand Prix race lays over the saved settings. It is never saved. */
export const PRIX_RULES: Readonly<Partial<Settings>> = { laps: 1, rivals: 5, horses: false };

const LEGS = CUPS.flatMap(c => c.legs);
export const legOf = (track: string | null) => LEGS.find(l => l.track === track) ?? null;
export const cupOf = (leg: Leg) => CUPS.find(c => c.legs.some(l => l.track === leg.track)) ?? CUPS[0];
export const courseOf = (leg: Leg): Level => leg.route ? realistic(leg.route) : levelOf(leg.track);
export const isOn = (level: Pick<Level, "id" | "route">, leg: Leg) => level.id === leg.track && level.route === leg.route;

/** Best stars by track. A missing track was never finished, which is not the same as 0 stars. */
export type Medals = Partial<Record<Track, number>>;
const total = (m: Medals, c: Cup) => c.legs.reduce((n, l) => n + (m[l.track] ?? 0), 0);
const raced = (m: Medals, c: Cup) => c.legs.filter(l => m[l.track] !== undefined).length;
export const won = (m: Medals, c: Cup) => raced(m, c) === c.legs.length && total(m, c) >= ENOUGH;

interface Finisher { human: number; done: number }
/** Rivals over the line strictly earlier. A tie, a rival still racing and the other player do not count. */
export const beatenBy = (me: Finisher, sleds: readonly Finisher[]) => sleds.filter(s => s.human < 0 && s.done > 0 && s.done < me.done).length;

export function suggest(seats: readonly Medals[], at?: Cup): { cup: Cup; leg: Leg; retry: boolean } {
  const open = CUPS.filter(c => seats.some(m => !won(m, c)));
  const cup = open.find(c => c === at) ?? open.find(c => seats.some(m => raced(m, c))) ?? open[0];
  const hunting = cup ? seats.filter(m => !won(m, cup)) : seats, legs = cup?.legs ?? LEGS;
  const fresh = legs.find(l => hunting.some(m => m[l.track] === undefined));
  const stars = (l: Leg) => hunting.reduce((n, m) => n + (m[l.track] ?? 0), 0);
  const leg = fresh ?? legs.reduce((a, b) => stars(b) < stars(a) ? b : a);
  return { cup: cupOf(leg), leg, retry: !fresh };
}

const FRESH = 120_000;
/** The race a page load was sent here to start. A reload, the back button or an old link starts nothing. */
export function arrival(q: URLSearchParams, navigation: string, now: number): Leg | null {
  const age = now - Number(q.get("from") || NaN);
  return navigation === "navigate" && q.get("enter") === "prix" && age >= 0 && age < FRESH ? legOf(q.get("leg")) : null;
}

const KEY = saveKey("cabin-racer-prix-1");
export function readMedals(raw: unknown): [Medals, Medals] {
  const seats: unknown[] = isObject(raw) && Array.isArray(raw.seats) ? raw.seats : [];
  const seat = (v: unknown) => { const m: Medals = {}; if (isObject(v)) for (const { track } of LEGS) { const n = v[track]; if (n === 0 || n === 1 || n === 2 || n === 3) m[track] = n; } return m; };
  return [seat(seats[0]), seat(seats[1])];
}
function best(a: Medals, b: Medals): Medals { const m = { ...a }; for (const { track } of LEGS) { const n = b[track]; if (n !== undefined) m[track] = Math.max(n, a[track] ?? 0); } return m; }

export interface Award { stars: number; behind: number; prize: PrizeSled | null }
/** One started race. `got` has an entry for each player who really finished it. */
export interface Run { readonly leg: Leg; readonly got: (Award | undefined)[]; over: boolean }
export const newRun = (leg: Leg): Run => ({ leg, got: [], over: false });

export class Prix {
  /** False while the newest stars are only in this page's memory. */
  kept = true;
  private seats: [Medals, Medals] = [{}, {}];
  constructor() { this.sync(); }
  /** Takes in what other tabs have won. Nothing ever goes down. */
  sync() {
    let disk: unknown = null;
    try { disk = JSON.parse(localStorage.getItem(KEY) ?? "null"); } catch { /* A blocked or damaged store adds nothing. */ }
    const [a, b] = readMedals(disk); this.seats = [best(this.seats[0], a), best(this.seats[1], b)];
  }
  save(): boolean {
    this.sync();
    try { localStorage.setItem(KEY, JSON.stringify({ seats: this.seats })); this.kept = true; } catch { this.kept = false; }
    return this.kept;
  }
  medals(players: number): Medals[] { return this.seats.slice(0, players); }
  award(seat: number, leg: Leg, behind: number): Award {
    this.sync();
    const cup = cupOf(leg), had = won(this.seats[seat], cup), stars = Math.max(0, 3 - behind);
    this.seats[seat] = best(this.seats[seat], { [leg.track]: stars }); this.save();
    return { stars, behind, prize: !had && won(this.seats[seat], cup) ? cup.prize : null };
  }
  /** Every sled this player may ride. Horses only come in the starters' shapes. */
  open(seat: number, horses = false): SledId[] { return [...STOCK_SLEDS, ...(horses ? [] : CUPS.filter(c => won(this.seats[seat], c)).map(c => c.prize))]; }
  ride(seat: number, sled: SledId, horses = false): SledId { return this.open(seat, horses).includes(sled) ? sled : starter(sled); }
  /** How to earn a locked sled; null when it is open. */
  lock(seat: number, sled: SledId): string | null {
    const cup = CUPS.find(c => c.prize === sled), m = this.seats[seat];
    return !cup || !isPrize(sled) || won(m, cup) ? null : `Locked. Finish all three ${cup.name} races with ${ENOUGH} stars or more to win it. So far: ${raced(m, cup)} of 3 races, ${total(m, cup)} ${total(m, cup) === 1 ? "star" : "stars"}.`;
  }
}

const title = (leg: Leg) => courseOf(leg).name + (leg.route ? ` · ${ROUTES[leg.route]}` : "");
const starry = (n: number | undefined) => n === undefined ? el("span", { class: "unraced" }, "Not raced") : el("span", { class: "stars", role: "img", "aria-label": `${n} of 3 stars` }, "★★★☆☆☆".slice(3 - n, 6 - n));
function unsaved(prix: Prix): HTMLElement | null {
  if (prix.kept) return null;
  const text = el("span", {}, "Couldn't save your stars on this device. Retry before you change courses, reload or close the game."), box = el("div", { class: "unsaved", role: "alert" }, text);
  const retry = el("button", { type: "button", id: "prix-save", click: () => { if (prix.save()) { text.textContent = "Saved on this device."; retry.remove(); } else text.textContent = "Still couldn't save. Free some space or allow storage for this page, then try again."; } }, "Retry save");
  box.append(retry); return box;
}
export function nextUp(prix: Prix, players: number) { const { cup, leg } = suggest(prix.medals(players)); return `${cup.name} · ${courseOf(leg).name}`; }

export interface CupPage { leg: Leg; names: string[]; sleds: string[]; level: number; fast(track: Track): boolean; pick(leg: Leg): void; tier(id: number): void; start(): void; garage(seat: number, initial?: SledId): void }
export function cupPage(prix: Prix, o: CupPage): (HTMLElement | null)[] {
  const cup = cupOf(o.leg), medals = prix.medals(o.names.length), next = suggest(medals, cup), here = next.leg.track === o.leg.track, two = medals.length === 2;
  return [
    unsaved(prix),
    el("div", { class: "go" }, el("button", { class: "main", id: "prix-start", click: o.start }, `Race ${courseOf(o.leg).name}`)),
    el("p", { class: "cup-note", id: "prix-race" }, [here ? next.retry ? "Most stars to gain" : "Next up" : "", o.leg.route ? `${ROUTES[o.leg.route]}, start to finish` : "1 lap", `${o.fast(o.leg.track) ? "500 mph" : "Standard"} speed`, "5 rivals", "Snowmobiles"].filter(Boolean).join(" · ")),
    choose("Cup", "cup", CUPS.map(c => [c.name, c.id]), cup.id, v => { const c = CUPS.find(k => k.id === v) ?? cup, s = suggest(medals, c); o.pick(s.cup === c ? s.leg : c.legs[0]); }),
    choose("Race", "leg", cup.legs.map((l, i) => [`${i + 1}. ${courseOf(l).name}`, l.track]), o.leg.track, v => o.pick(legOf(v) ?? o.leg)),
    choose("Rivals ride", "level", TIERS.map(t => [t.name, t.id]), o.level, v => o.tier(+v)),
    el("table", { class: "cup-table" }, el("thead", {}, el("tr", {}, ...["Rider", ...cup.legs.map(l => courseOf(l).name), "Total"].map(t => el("th", {}, t)))),
      el("tbody", {}, ...medals.map((m, i) => el("tr", {}, el("th", {}, o.names[i]), ...cup.legs.map(l => el("td", {}, starry(m[l.track]))), el("td", {}, won(m, cup) ? `${total(m, cup)} of 9 · Won` : `${total(m, cup)} of 9`))))),
    el("p", { class: "cup-note" }, `3 stars when no rival beats you, 2 when one does, 1 when two do. Finish all three races with ${ENOUGH} stars or more to win the ${cup.prize} sled for good.`),
    el("div", { class: "row cup-row" },
      ...medals.map((m, i) => el("button", { id: `prix-prize-${i}`, click: () => o.garage(i, cup.prize) }, `${two ? `${o.names[i]}: ` : ""}${won(m, cup) ? "Ride" : "See"} the ${cup.prize}`)),
      el("button", { id: "prix-sled", click: () => o.garage(0) }, two ? "Change sleds" : `Change sled · ${o.sleds[0]}`)),
  ];
}

const story = (a: Award | undefined) => !a ? "No finish, so no stars this time. Your best stays."
  : a.behind === 0 ? "You beat every rival." : a.behind === 1 ? "One rival beat you. Pass them for 3 stars."
  : a.behind === 2 ? "Two rivals beat you. Pass one for 2 stars, both for 3." : `${a.behind} rivals beat you. Let only two past for your first star.`;
export interface CupResults { names: string[]; level: number; next(leg: Leg): void; again(): void; page(): void; menu(): void; garage(seat: number, initial: SledId): void }
/** Goes above the results table and brings its own buttons. */
export function cupResults(prix: Prix, run: Run, o: CupResults): HTMLElement {
  const cup = cupOf(run.leg), medals = prix.medals(o.names.length), next = suggest(medals, cup), same = next.leg.track === run.leg.track, short = medals.filter(m => !won(m, cup));
  const again = (main: boolean) => el("button", { ...(main ? { class: "main" } : {}), id: "again", click: o.again }, "Race again");
  return el("section", { class: "prix" },
    el("h3", {}, `${cup.name} · Race ${cup.legs.findIndex(l => l.track === run.leg.track) + 1} of 3 · ${title(run.leg)}`),
    ...medals.map((m, i) => { const a = run.got[i]; return el("div", { class: "cup-result" }, el("b", {}, o.names[i]), a ? starry(a.stars) : null, el("p", {}, story(a)), el("p", {}, "Best here ", starry(m[run.leg.track]), ` · Cup ${total(m, cup)} of 9 stars, ${raced(m, cup)} of 3 races`)); }),
    ...run.got.flatMap((a, i) => a?.prize ? [el("div", { class: "cup-won", role: "status" }, el("p", { class: "gold" }, `${o.names[i]} wins the ${cup.name} and the ${a.prize}! It is yours for good.`), el("button", { id: `prix-ride-${i}`, click: () => o.garage(i, cup.prize) }, `Ride the ${a.prize}`))] : []),
    short.length && next.retry ? el("p", { id: "prix-advice" }, `All three raced. ${medals.length === 1 ? `${ENOUGH - total(medals[0], cup)} more for the ${cup.prize}. ` : ""}${courseOf(next.leg).name} has the most stars to gain.`) : null,
    short.length && o.level !== 3 && medals.some((_, i) => (run.got[i]?.stars ?? 0) < 2) ? el("p", {}, "Rivals too quick? Set them to Extra Easy on the Grand Prix page.") : null,
    unsaved(prix),
    el("div", { class: "row" }, ...(same ? [again(true)] : [el("button", { class: "main", id: "prix-next", click: () => o.next(next.leg) }, `Next: ${courseOf(next.leg).name}`), again(false)]),
      el("button", { id: "prix-cup", click: o.page }, "Grand Prix"), el("button", { class: "back", click: o.menu }, "Play menu")));
}
