import { afterEach, beforeEach, expect, test } from "bun:test";
import type { Device } from "../src/input";
import { arrival, beatenBy, courseOf, CUPS, type CupPage, cupPage, cupResults, isOn, type Leg, legOf, type Medals, newRun, nextUp, Prix, readMedals, suggest, won } from "../src/prix";
import { PRIZE_SLEDS, type Rider, type SledId, STARTERS, STOCK_SLEDS } from "../src/rider";
import { builder, menu, type MenuActions, restore } from "../src/ui";
import { levelOf } from "../src/valley";
import { realistic } from "../src/real";

let focus: Bit | null = null, page: Bit, disk: Map<string, string>, blocked = false;
class Bit {
  parent: Bit | null = null; kids: (Bit | string)[] = []; attrs = new Map<string, string>(); on = new Map<string, (e: { target: Bit; preventDefault(): void }) => void>(); dataset: Record<string, string> = {}; checked = false; scrollTop = 0; value = "";
  classList = { toggle() {} }; title = "";
  constructor(readonly tag: string) {}
  get id() { return this.attrs.get("id") ?? ""; }
  get all(): Bit[] { return this.kids.flatMap(k => typeof k === "string" ? [] : [k, ...k.all]); }
  get textContent(): string { return this.kids.map(k => typeof k === "string" ? k : k.textContent).join(" "); } set textContent(t: string) { this.kids = [t]; }
  get isConnected(): boolean { return this === page || !!this.parent?.isConnected; }
  setAttribute(k: string, v: string) { this.attrs.set(k, v); }
  toggleAttribute(k: string, v: boolean) { if (v) this.attrs.set(k, ""); else this.attrs.delete(k); }
  addEventListener(k: string, f: (e: { target: Bit; preventDefault(): void }) => void) { this.on.set(k, f); }
  append(...kids: (Bit | string)[]) { for (const k of kids) if (typeof k !== "string") k.parent = this; this.kids.push(...kids); }
  replaceChildren(...kids: (Bit | string)[]) { for (const k of this.kids) if (typeof k !== "string") k.parent = null; this.kids = []; this.append(...kids); }
  remove() { if (this.parent) this.parent.kids = this.parent.kids.filter(k => k !== this); this.parent = null; }
  contains(o: Bit | null) { return !!o && (o === this || this.all.includes(o)); }
  querySelector() { return null; }
  focus() { focus = this; }
}
const NAMES = ["document", "HTMLElement", "localStorage"] as const, had = NAMES.map(k => [k, Object.getOwnPropertyDescriptor(globalThis, k)] as const);
beforeEach(() => {
  page = new Bit("body"); focus = null; disk = new Map(); blocked = false;
  const values = {
    HTMLElement: Bit, document: { createElement: (t: string) => new Bit(t), getElementById: (id: string) => page.all.find(e => e.id === id) ?? null, get activeElement() { return focus; } },
    localStorage: { getItem: (k: string) => { if (blocked) throw Error("blocked"); return disk.get(k) ?? null; }, setItem: (k: string, v: string) => { if (blocked) throw Error("full"); disk.set(k, v); } },
  };
  for (const k of NAMES) Object.defineProperty(globalThis, k, { value: values[k], configurable: true, writable: true });
});
afterEach(() => { for (const [k, d] of had) if (d) Object.defineProperty(globalThis, k, d); else Reflect.deleteProperty(globalThis, k); });

const show = (...kids: (HTMLElement | null)[]) => { page.replaceChildren(...kids.filter(k => k !== null) as unknown as Bit[]); };
const get = (id: string) => { const e = page.all.find(b => b.id === id); if (!e) throw Error(`no #${id}`); return e; };
const fire = (id: string, type = "click") => { const e = get(id); e.on.get(type)!({ target: e, preventDefault() {} }); };
const leg = (track: string): Leg => legOf(track)!;
const [timber, ice] = CUPS;
const ride = (prix: Prix, seat: number, ...behind: number[]) => behind.map((n, i) => prix.award(seat, timber.legs[i], n));

test("stars count only the rivals who finished strictly earlier", () => {
  const me = { human: 0, done: 60 }, cpu = (done: number) => ({ human: -1, done });
  expect(beatenBy(me, [me, cpu(60), cpu(61), cpu(0), { human: 1, done: 50 }])).toBe(0);
  expect(beatenBy(me, [me, cpu(59.99), cpu(60)])).toBe(1);
  const prix = new Prix(); expect([0, 1, 2, 3, 5].map(n => prix.award(0, leg("quay"), n).stars)).toEqual([3, 2, 1, 0, 0]);
});

test("a prize takes all three races and five stars, for that rider only, and stays", () => {
  const prix = new Prix(), first = ride(prix, 0, 0, 1);
  expect(first.map(a => a.prize)).toEqual([null, null]); expect(prix.open(0)).toEqual([...STOCK_SLEDS]);
  expect(prix.award(0, leg("timber"), 4)).toEqual({ stars: 0, behind: 4, prize: "Badger" });
  expect(prix.open(0)).toEqual([...STOCK_SLEDS, "Badger"]); expect(prix.open(1)).toEqual([...STOCK_SLEDS]);
  expect(prix.award(0, leg("quay"), 5).prize).toBeNull(); expect(prix.medals(1)[0].quay).toBe(3);
  expect(new Prix().open(0)).toContain("Badger");
  const low = new Prix(); ride(low, 1, 1, 2, 2); expect(low.open(1)).not.toContain("Badger"); expect(low.lock(1, "Badger")).toContain("3 of 3 races, 4 stars");
});

test("never raced is not the same as no stars, and damaged saves give nothing", () => {
  expect(readMedals({ seats: [{ quay: 0, creek: 4, timber: "3", park: -1, lake: 1.5, valley: 3, junk: 2 }, null] })).toEqual([{ quay: 0 }, {}]);
  for (const bad of [null, 7, "x", [], {}, { seats: 3 }, { seats: [[], true] }]) expect(readMedals(bad)).toEqual([{}, {}]);
  expect(won({ quay: 3, creek: 3 }, timber)).toBe(false); expect(won({ quay: 3, creek: 2, timber: 0 }, timber)).toBe(true);
  disk.set("cabin-racer-prix-1", "{oops"); expect(new Prix().medals(2)).toEqual([{}, {}]);
});

test("two tabs keep the best of both, and an old tab takes nothing back", () => {
  const old = new Prix(), other = new Prix(); ride(other, 0, 0, 0, 2);
  old.award(0, leg("quay"), 2); old.award(1, leg("park"), 1);
  expect(new Prix().medals(2)).toEqual([{ quay: 3, creek: 3, timber: 1 }, { park: 2 }]); expect(old.ride(0, "Badger")).toBe("Badger");
});

test("a blocked store says so, keeps the stars for now and can be tried again", () => {
  const prix = new Prix(); blocked = true; ride(prix, 0, 0, 0, 0); expect(prix.kept).toBe(false); expect(prix.open(0)).toContain("Badger");
  show(cupResults(prix, newRun(leg("timber")), { names: ["Ada"], level: 1, next() {}, again() {}, page() {}, menu() {}, garage() {} }));
  expect(page.textContent).toContain("Couldn't save"); fire("prix-save"); expect(page.textContent).toContain("Still couldn't save");
  blocked = false; fire("prix-save"); expect(page.textContent).toContain("Saved on this device"); expect(new Prix().open(0)).toContain("Badger");
});

test("the next race stays in the cup, then asks for the retry with the most to gain", () => {
  expect(suggest([{}]).leg.track).toBe("quay"); expect(suggest([{ quay: 1 }], timber).leg.track).toBe("creek");
  expect(suggest([{ park: 0 }]).leg.track).toBe("lake");
  expect(suggest([{ quay: 2, creek: 0, timber: 1 }])).toMatchObject({ leg: { track: "creek" }, retry: true });
  const done: Medals = { quay: 3, creek: 3, timber: 3 }; expect(suggest([done], timber).cup).toBe(ice);
  expect(suggest([done, { quay: 3 }], timber).leg.track).toBe("creek");
  const all: Medals = { ...done, park: 3, lake: 2, iceway: 3, sand: 3, real: 3, canyon: 3 }; expect(suggest([all]).leg.track).toBe("lake");
  expect(nextUp(new Prix(), 1)).toBe(`Timber Cup · ${levelOf("quay").name}`);
});

test("only a fresh start opens a race, on its own course", () => {
  const q = (more: Record<string, string> = {}) => new URLSearchParams({ enter: "prix", leg: "real", from: "1000", ...more });
  expect(arrival(q(), "navigate", 5000)?.track).toBe("real");
  for (const how of ["reload", "back_forward", "prerender", ""]) expect(arrival(q(), how, 5000)).toBeNull();
  const badLinks: Record<string, string>[] = [{ enter: "race" }, { leg: "valley" }, { leg: "x" }, { from: "" }, { from: "soon" }, { from: "9000" }];
  for (const bad of badLinks) expect(arrival(q(bad), "navigate", 5000)).toBeNull();
  expect(arrival(q(), "navigate", 1e6)).toBeNull();
  expect(isOn(courseOf(leg("real")), leg("real"))).toBe(true); expect(isOn(realistic("circuit"), leg("real"))).toBe(false); expect(isOn(levelOf("quay"), leg("creek"))).toBe(false);
});

test("a saved sled nobody earned goes back to a starter, and horses only take starters", () => {
  const raw = { settings: { riders: [{ sled: "Badger" }, { sled: "Badger" }] } }, prix = new Prix(); ride(prix, 0, 0, 0, 0);
  expect(restore(raw, i => prix.open(i)).settings.riders.map(r => r.sled)).toEqual(["Badger", STARTERS[1].sled]);
  expect(restore(raw).settings.riders[0].sled).toBe(STARTERS[0].sled);
  expect(prix.ride(0, "Badger", true)).toBe("Aspen"); expect(prix.ride(1, "Badger")).toBe("Aspen"); expect(prix.ride(1, "Comet")).toBe("Comet");
});

test("a locked sled can be looked at but never gets into the rider", () => {
  const prix = new Prix(), r: Rider = { ...structuredClone(STARTERS[0]), sled: "Comet", built: false }, seen: (SledId | null)[] = []; let changes = 0;
  const open = () => show(builder(r, 0, false, { press: "", changed: () => { changes++; }, tab() {}, click() {}, done() {}, back() {}, garage: { initial: "Badger", lock: s => prix.lock(0, s), preview: s => { seen.push(s); } } }, false, "", prix.open(0)));
  open(); expect(seen).toEqual(["Badger"]); expect(get("sled-Badger").checked).toBe(true); expect(page.textContent).toContain("Badger · Locked"); expect(page.textContent).toContain("You still ride the Comet");
  fire("sled-Otter", "change"); expect(seen.at(-1)).toBe("Otter"); expect([r.sled, r.built, changes]).toEqual(["Comet", false, 0]);
  fire("tab-rider"); expect(seen.at(-1)).toBeNull(); fire("tab-sled"); expect(get("sled-Comet").checked).toBe(true);
  fire("sled-Kestrel", "change"); for (let i = 0; i < 30; i++) { fire("surprise"); expect(PRIZE_SLEDS.some(p => p === r.sled)).toBe(false); }
  expect(seen.at(-1)).toBeNull(); ride(prix, 0, 0, 0, 0); open(); expect(page.textContent).not.toContain("PvP"); fire("sled-Badger", "change"); expect(r.sled).toBe("Badger"); expect(page.textContent).toContain("PvP and Rainbow horses use the Aspen instead");
});

test("the Play page leads to the cups on a computer and a phone, and Back returns", () => {
  for (const device of [{ coarse: false, pads: 0 }, { coarse: true, pads: 0 }]) {
    const s = restore(null).settings, before = structuredClone(s), calls: string[] = [], prix = new Prix();
    let at = leg("quay");
    const actions: MenuActions = {
      chart() {}, journals: () => new Bit("div") as unknown as HTMLElement, map: new Bit("canvas") as unknown as HTMLElement, volume() {}, radio() {}, play: m => { calls.push(m); }, rider() {}, track() {}, changed() {}, click() {}, kinds: () => ["keys"], device: () => device as Device,
      prix: { label: () => nextUp(prix, 1), open: () => { calls.push("open"); }, leave: () => { calls.push("leave"); }, page: draw => cupPage(prix, pageFor({ leg: at, pick: l => { at = l; draw(); }, start: () => { calls.push("start"); } })) },
    };
    show(menu(s, actions)); fire("more-modes"); expect(get("go-prix").textContent).toContain("Timber Cup"); fire("go-prix"); expect(focus?.id).toBe("prix-start");
    fire("cup-ice", "change"); expect(at.track).toBe("park"); fire("leg-iceway", "change"); expect(at.track).toBe("iceway"); fire("prix-start");
    expect(page.all.filter(e => e.attrs.get("class") === "back").length).toBe(1);
    fire("lobby-back"); expect(focus?.id).toBe("go-prix"); expect(calls).toEqual(["open", "start", "leave"]);
    fire("lobby-back"); expect(focus?.id).toBe("more-modes");
    show(menu(s, actions, "prix")); expect(get("prix-start").textContent).toContain("Race "); expect(calls.at(-1)).toBe("open"); fire("lobby-back"); expect(calls.at(-1)).toBe("leave"); expect(s).toEqual(before);
  }
});
const pageFor = (o: Partial<CupPage>): CupPage => ({ leg: leg("quay"), names: ["Ada"], sleds: ["Aspen"], level: 1, fast: () => false, pick() {}, tier() {}, start() {}, garage() {}, ...o });

test("the results tell each rider their own story, the prize and the next race", () => {
  const prix = new Prix(), went: string[] = []; ride(prix, 0, 0, 0);
  const run = newRun(leg("timber")); run.got[0] = prix.award(0, run.leg, 1);
  show(cupResults(prix, run, { names: ["Ada", "Bo"], level: 1, next: l => { went.push(l.track); }, again: () => { went.push("again"); }, page() {}, menu() {}, garage: (i, s) => { went.push(`${i} ${s}`); } }));
  expect(page.textContent).toContain("Ada wins the Timber Cup and the Badger"); expect(page.textContent).toContain("No finish, so no stars this time"); expect(page.textContent).toContain("Extra Easy");
  fire("prix-ride-0"); fire("prix-next"); fire("again"); expect(went).toEqual(["0 Badger", "quay", "again"]);
});
