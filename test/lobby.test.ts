import { afterEach, beforeEach, expect, test } from "bun:test";
import type { Device, Scheme } from "../src/input";
import { detached, QUICK } from "../src/quick";
import { arrive, menu, type Mode, restore, riderRenamed, startsAt } from "../src/ui";

let focus: Bit | null = null, page: Bit;
class Bit {
  parent: Bit | null = null; kids: (Bit | string)[] = []; attrs = new Map<string, string>(); on = new Map<string, (e: { target: Bit }) => void>(); dataset: Record<string, string> = {}; checked = false; scrollTop = 0; title = ""; value = "";
  classList = { toggle() {} };
  constructor(readonly tag: string) {}
  get id() { return this.attrs.get("id") ?? ""; }
  get all(): Bit[] { return this.kids.flatMap(k => typeof k === "string" ? [] : [k, ...k.all]); }
  get textContent(): string { return this.kids.map(k => typeof k === "string" ? k : k.textContent).join(" "); } set textContent(t: string) { this.kids = [t]; }
  get isConnected(): boolean { return this === page || !!this.parent?.isConnected; }
  setAttribute(k: string, v: string) { this.attrs.set(k, v); }
  toggleAttribute(k: string, v: boolean) { if (v) this.attrs.set(k, ""); else this.attrs.delete(k); }
  addEventListener(k: string, f: (e: { target: Bit }) => void) { this.on.set(k, f); }
  append(...kids: (Bit | string)[]) { for (const k of kids) if (typeof k !== "string") { if (k.parent) k.parent.kids = k.parent.kids.filter(o => o !== k); k.parent = this; } this.kids.push(...kids); }
  replaceChildren(...kids: (Bit | string)[]) { if (focus && focus !== this && this.contains(focus)) focus = null; for (const k of this.kids) if (typeof k !== "string") k.parent = null; this.kids = []; this.append(...kids); }
  contains(o: Bit) { return o === this || this.all.includes(o); }
  focus() { if (this.isConnected) focus = this; }
}
const NAMES = ["document", "HTMLElement"] as const, had = NAMES.map(k => [k, Object.getOwnPropertyDescriptor(globalThis, k)] as const);
beforeEach(() => { page = new Bit("body"); focus = null; Object.assign(globalThis, { HTMLElement: Bit, document: { createElement: (t: string) => new Bit(t), getElementById: (id: string) => page.all.find(e => e.id === id) ?? null, get activeElement() { return focus; } } }); });
afterEach(() => { for (const [k, d] of had) if (d) Object.defineProperty(globalThis, k, d); else Reflect.deleteProperty(globalThis, k); });

function lobby(change: Partial<ReturnType<typeof restore>["settings"]> = {}, device: Partial<Device> = {}) {
  const s = { ...restore(null).settings, ...change }, played: (Mode | "quick")[] = [], riders: number[] = [], d = { coarse: false, pads: 0, ...device } as Device;
  const journals = () => { const row = new Bit("div"); for (let i = 0; i < 4; i++) { const b = new Bit("button"); b.setAttribute("id", `book-${i}`); row.append(b); } return row as unknown as HTMLElement; };
  const root = menu(s, { chart() {}, journals, map: new Bit("canvas") as unknown as HTMLElement, volume() {}, radio() {}, play: m => { played.push(m); }, rider: i => { riders.push(i); }, track: id => { s.track = id as typeof s.track; }, changed() {}, click() {}, prix: { label: () => "Timber Cup", open() {}, page: () => { const b = document.createElement("button"); b.setAttribute("id", "prix-start"); return [b]; }, leave() {} }, kinds: (): Scheme[] => s.players === 2 ? ["pad", "keys"] : ["keys"], device: () => d }) as unknown as Bit;
  page.append(root);
  const get = (id: string) => root.all.find(e => e.id === id), has = (...ids: string[]) => ids.filter(id => get(id));
  const click = (id: string) => { const e = get(id); if (!e) throw new Error(`no #${id}`); e.focus(); e.on.get("click")!({ target: e }); };
  const pick = (id: string, checked = true) => { const e = get(id); if (!e) throw new Error(`no #${id}`); e.focus(); e.checked = checked; e.on.get("change")!({ target: e }); };
  const off = (id: string) => { for (let e = get(id) ?? null; e; e = e.parent) if (e.attrs.has("disabled")) return true; return false; };
  return { s, d, root, played, riders, get, has, click, pick, off, text: (id: string) => get(id)?.textContent ?? "" };
}
const PLAY = ["go-race", "go-ride", "go-quick", "choose-course", "choose-start", "choose-route", "race-setup", "more-modes"];
const MODES = ["go-prix", "go-rings", "go-ski", "go-school", "go-cabin"];
const TABS = ["lobby-play", "rider0", "lobby-logbook", "lobby-settings"];

test("the main menu points riders to Wildlife before they open the logbook", () => {
  const g = lobby({ players: 2 });
  expect(g.text("lobby-logbook")).toContain("Wildlife");
  g.click("lobby-logbook");
  expect(g.get("book-1")).toBeDefined();
});

test("Play starts in one click and each page has its own controls and back target", () => {
  const g = lobby({ track: "real", players: 2 }), WHERE = {
    "": PLAY, "choose-course": ["track-canyon"], "choose-start": ["start-cabin"], "choose-route": ["route-road"],
    "more-modes": [...MODES, "go-pvp", "players-1", "players-2"],
    "race-setup": ["fast", "horses-1", "assist0-1", "assist1-1", "rivals-5", "level-1", "weather-fair", "night-1", "boom-1"],
    "lobby-logbook": ["book-0", "book-1", "book-2", "book-3"], "lobby-settings": ["controls0-pad", "controls1-keys", "split-rows", "swap-1", "audio-options", "how"],
  };
  for (const [door, mine] of Object.entries(WHERE)) {
    if (door) g.click(door);
    expect(g.has(...TABS, ...mine)).toEqual([...TABS, ...mine]);
    for (const [other, ids] of Object.entries(WHERE)) if (other !== door) expect(g.has(...ids)).toEqual([]);
    const ids = g.root.all.map(e => e.id).filter(Boolean); expect(new Set(ids).size).toBe(ids.length);
    expect(g.root.all.filter(e => e.attrs.get("class") === "back").length).toBe(door ? 1 : 0);
    expect(g.root.all.filter(e => e.attrs.has("aria-current")).map(e => e.id)).toEqual([door.startsWith("lobby") ? door : "lobby-play"]);
    if (door) { expect(focus?.id).toBe(door.startsWith("lobby") ? door : "lobby-back"); g.click("lobby-back"); expect(focus?.id).toBe(door); }
  }
  g.click("more-modes"); g.click("go-prix"); expect(focus?.id).toBe("prix-start");
  g.click("lobby-back"); expect(focus?.id).toBe("go-prix");
  g.click("lobby-back"); expect(focus?.id).toBe("more-modes");
  g.click("race-setup"); g.click("lobby-play"); expect(g.has("go-race", "lobby-back")).toEqual(["go-race"]);
  g.click("go-ride"); g.click("go-race"); g.click("go-quick"); g.click("rider0");
  expect(g.played).toEqual(["ride", "race", "quick"]); expect(g.riders).toEqual([0]);
});

test("a build without music shows no radio and credits no soundtrack, and keeps its volume", () => {
  const g = lobby(); g.click("lobby-settings"); expect(g.has("station-back", "station-next", "song-back", "song-next")).toEqual([]);
  const credits = g.root.all.find(e => e.tag === "details" && e.textContent === "Recording credits")!; credits.on.get("toggle")!({ target: credits });
  expect(credits.textContent).toContain("trimmed"); expect(credits.textContent).not.toMatch(/Epidemic|radio/);
  expect(g.get("audio-options")!.all.filter(e => e.attrs.get("type") === "range").length).toBe(2);
});

test("a controller that comes or goes leaves the page, the focus and unfolded help alone", () => {
  const g = lobby(); g.click("lobby-settings"); const how = g.get("how")!, fold = how.all[0]; how.setAttribute("open", ""); fold.focus();
  g.d.pads = 2; riderRenamed(); expect(g.get("how")).toBe(how); expect(how.attrs.has("open")).toBe(true); expect(focus?.textContent).toBe("How to play");
  g.click("lobby-play"); g.click("race-setup"); g.pick("rivals-0"); riderRenamed(); expect(focus?.id).toBe("rivals-0"); g.click("lobby-back"); expect(g.text("race-setup")).toContain("3 laps · No rivals");
});

test("the setup button and the 500 mph box say what will happen", () => {
  const g = lobby({ track: "valley" }); expect(g.text("race-setup")).toContain("3 laps · 5 rivals");
  g.click("race-setup");
  expect(g.get("fast")!.attrs.has("checked")).toBe(true); expect(g.text("fast-hint")).toBe("Designed for 500 mph");
  g.pick("laps-1"); g.pick("horses-1");
  expect(g.off("fast")).toBe(true); expect(g.get("fast")!.attrs.has("checked")).toBe(false); expect(g.text("fast-hint")).toBe("Designed for 500 mph. Choose Snowmobiles in Race setup to change it.");
  g.pick("horses-0"); expect(g.off("fast")).toBe(false); expect(g.get("fast")!.attrs.has("checked")).toBe(true);
  g.click("lobby-back"); expect(g.text("race-setup")).toContain("1 lap · 5 rivals");
  expect(g.has("choose-route")).toEqual([]);
  g.click("choose-course"); g.pick("track-real"); g.click("lobby-back");
  g.click("choose-route"); g.pick("route-trail"); expect(focus?.id).toBe("route-trail"); g.click("lobby-back");
  expect(g.text("race-setup")).toContain("Point to point");
  g.click("race-setup"); expect(g.has("laps-3")).toEqual([]);
});

test("the 500 mph box follows the design of the map, and a change belongs to that map", () => {
  const g = lobby(), on = () => g.get("fast")!.attrs.has("checked");
  const track = (id: string) => { g.click("choose-course"); g.pick("track-" + id); g.click("lobby-back"); };
  const rings = (speed: string) => {
    g.click("more-modes"); expect(g.text("go-rings")).toContain(`Whole Valley Fantasy · ${speed}`); g.click("lobby-back");
  };
  track("quay"); rings("500 mph"); g.click("race-setup");
  expect(on()).toBe(false); expect(g.text("fast-hint")).toBe("Designed for Standard");
  g.pick("fast", true); expect(focus?.id).toBe("fast"); expect(on()).toBe(true); expect(g.text("fast-hint")).toBe("Designed for Standard · you chose 500 mph");
  g.click("lobby-back"); track("canyon"); g.click("race-setup");
  expect(on()).toBe(true); g.pick("fast", false); expect(g.text("fast-hint")).toBe("Designed for 500 mph · you chose Standard"); expect(g.s.speed).toEqual({ quay: true, canyon: false });
  g.click("lobby-back"); track("valley"); g.click("race-setup");
  expect(on()).toBe(true); g.pick("fast", false); g.click("lobby-back"); track("quay"); rings("Standard");
  g.click("race-setup"); expect(on()).toBe(true);
  g.pick("fast", false); expect(g.text("fast-hint")).toBe("Designed for Standard"); expect(g.s.speed).toEqual({ canyon: false, valley: false });
});

test("a stunt track says that horses and explosions are not for it", () => {
  const g = lobby({ track: "canyon", horses: true, boom: ["canyon"] }); g.click("race-setup");
  expect(g.off("boom-1")).toBe(true); expect(g.get("boom-0")!.checked).toBe(true); expect(g.off("horses-0")).toBe(false);
  expect(g.root.textContent).toContain("Canyon Rush always uses snowmobiles. While Rainbow horses is chosen, 500 mph races stay off."); expect(g.root.textContent).toContain("Snowballs do not explode on Canyon Rush.");
});

test("a button names the map when it starts on another one", () => {
  const g = lobby({ track: "quay" });
  const track = (id: string) => { g.click("choose-course"); g.pick("track-" + id); g.click("lobby-back"); };
  expect(g.text("go-ride")).toBe("Free ride");
  g.click("more-modes"); expect(g.text("go-rings")).toContain("Whole Valley Fantasy");
  expect(g.text("go-ski")).toContain("Whole Valley Realistic"); expect(g.text("go-pvp")).toContain("Two riders · Quay Loop"); g.click("lobby-back");
  track("lake"); expect(g.text("go-ride")).toContain("Whole Valley Fantasy");
  g.click("more-modes"); for (const id of ["go-rings", "go-school", "go-cabin"]) expect(g.text(id)).toContain("Whole Valley Fantasy");
  g.click("lobby-back"); track("real"); g.click("more-modes");
  expect(g.text("go-ski")).toBe("Ski park"); expect(g.text("go-rings")).toBe("Ring race");
  expect(startsAt("race", "lake")).toBe("lake"); expect(startsAt("rider0", "lake")).toBe("lake");
});

test("a phone without two controllers has no split screen and no PvP", () => {
  const g = lobby({ track: "real", players: 2 }, { coarse: true, pads: 1 }); expect(g.has(...PLAY)).toEqual(PLAY);
  g.click("more-modes"); expect(g.has(...MODES)).toEqual(MODES);
  expect(g.has("go-pvp", "players-1", "players-2")).toEqual([]); expect(g.s.players).toBe(1);
  g.d.pads = 2; riderRenamed(); expect(g.has("go-pvp", "players-2")).toEqual(["go-pvp", "players-2"]);
  g.pick("players-2"); g.click("lobby-back"); expect(g.text("more-modes")).toContain("Split screen");
});

test("a Free ride start belongs to Whole Valley Realistic and leaves the race choice alone", () => {
  for (const device of [{coarse:false}, {coarse:true}]) {
    const g = lobby({track:"real"}, device);
    g.click("choose-start"); expect(g.get("start-cabin")?.checked).toBe(true); g.click("lobby-back");
    for (const route of ["circuit","road","trail"] as const) {
      g.click("choose-route"); g.pick("route-" + route); g.click("lobby-back");
      for (const [id, label] of [["sand","Sand Mountain"],["slo","SLO Outpost"]] as const) {
        g.click("choose-start"); g.pick("start-" + id);
        expect(focus?.id).toBe("start-" + id); g.click("lobby-back");
        expect(g.text("go-ride")).toContain(label);
        expect(restore({settings:g.s}).settings.realStart).toBe(id);
        expect(g.s.route).toBe(route);
      }
    }
    g.click("choose-course"); g.pick("track-valley"); g.click("lobby-back");
    expect(g.has("choose-start", "choose-route")).toEqual([]);
    expect(g.text("go-ride")).toBe("Free ride");
  }
  expect(restore({settings:{realStart:"bad"}}).settings.realStart).toBe("cabin");
});

const before = () => restore({ settings: { toured: true, track: "real", route: "trail", players: 2, laps: 5, night: true, steerAssist: [false, false], riders: [{ name: "Cedar" }, { name: "Willow" }] }, best: { lap: 80.5 } });
const kept = (saved: ReturnType<typeof restore>) => restore(JSON.parse(JSON.stringify(saved)));
const isOn = (g: ReturnType<typeof lobby>, id: string) => g.get(id)!.checked || g.get(id)!.attrs.has("checked");

test("opening the game and pressing Race starts on Quay Loop with steer assist on, whatever was saved", () => {
  for (const saved of [restore(null), before()]) {
    const was = structuredClone(saved); arrive(saved.settings, { hash: "", search: "" });
    expect(saved).toEqual({ ...was, settings: { ...was.settings, track: "quay", steerAssist: [true, true] } });
    const g = lobby(saved.settings); expect(g.text("choose-course")).toContain("Quay Loop");
    g.click("race-setup"); for (let i = 0; i < g.s.players; i++) expect(isOn(g, `assist${i}-1`)).toBe(true);
    g.click("lobby-back"); g.click("go-race"); expect(g.played).toEqual(["race"]); expect(g.s).toMatchObject({ track: "quay", steerAssist: [true, true] });
  }
});
test("a course and assist chosen in the menu are raced, saved and still there after the page changes", () => {
  const saved = before(); arrive(saved.settings, { hash: "", search: "" }); const g = lobby(saved.settings);
  g.click("choose-course"); g.pick("track-timber"); g.click("lobby-back"); g.click("race-setup"); g.pick("assist0-0"); g.click("lobby-back"); g.click("go-race");
  expect(g.s).toMatchObject({ track: "timber", steerAssist: [false, true] });
  const next = kept({ ...saved, settings: g.s }); arrive(next.settings, { hash: "#timber", search: "?enter=race&from=1" }); expect(next.settings).toEqual(g.s);
  const again = kept(next); arrive(again.settings, { hash: "#timber", search: "" }); expect(again.settings).toEqual(g.s);
});
test("a link to a course and a continued game keep the saved choices", () => {
  for (const [hash, search, track] of [["#creek", "", "creek"], ["#real", "?enter=ride&start=slo", "real"], ["", "?enter=race", "real"], ["", "?enter=prix&leg=creek", "real"]] as const) {
    const saved = before(), was = structuredClone(saved); arrive(saved.settings, { hash, search }); expect(saved).toEqual({ ...was, settings: { ...was.settings, track } });
  }
});
test("Quick Play after a normal opening keeps its own rules and leaves the opening choices alone", () => {
  const saved = before(); arrive(saved.settings, { hash: "", search: "" }); const quick = detached(saved.settings, QUICK);
  expect(quick.steerAssist).toEqual([true, false]); quick.steerAssist[0] = false;
  expect(quick).toMatchObject({ track: "lake", steerAssist: [false, false] }); expect(saved.settings).toMatchObject({ track: "quay", steerAssist: [true, true] });
});
