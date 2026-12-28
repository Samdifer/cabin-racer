import { afterEach, beforeEach, expect, test } from "bun:test";
import type { Device, Scheme } from "../src/input";
import { menu, type Mode, restore, riderRenamed, startsAt } from "../src/ui";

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
  const root = menu(s, { chart() {}, journals, map: new Bit("canvas") as unknown as HTMLElement, volume() {}, radio() {}, play: m => { played.push(m); }, rider: i => { riders.push(i); }, track: id => { s.track = id as typeof s.track; }, changed() {}, click() {}, kinds: (): Scheme[] => s.players === 2 ? ["pad", "keys"] : ["keys"], device: () => d }) as unknown as Bit;
  page.append(root);
  const get = (id: string) => root.all.find(e => e.id === id), has = (...ids: string[]) => ids.filter(id => get(id));
  const click = (id: string) => { const e = get(id); if (!e) throw new Error(`no #${id}`); e.focus(); e.on.get("click")!({ target: e }); };
  const pick = (id: string, checked = true) => { const e = get(id); if (!e) throw new Error(`no #${id}`); e.focus(); e.checked = checked; e.on.get("change")!({ target: e }); };
  const off = (id: string) => { for (let e = get(id) ?? null; e; e = e.parent) if (e.attrs.has("disabled")) return true; return false; };
  return { s, d, root, played, riders, get, has, click, pick, off, text: (id: string) => get(id)?.textContent ?? "" };
}
const PLAY = ["go-race", "go-quick", "go-rings", "go-ride", "go-ski", "go-school", "go-cabin", "race-setup", "fast", "track-canyon"], TABS = ["lobby-play", "rider0", "lobby-logbook", "lobby-settings"];

test("each page has its own controls, no id twice, one way back, and Play starts in one click", () => {
  const g = lobby({ players: 2 }), WHERE = {
    "": [...PLAY, "go-pvp", "players-1", "players-2"], "race-setup": ["horses-1", "assist0-1", "assist1-1", "laps-3", "rivals-5", "level-1", "weather-fair", "night-1", "boom-1"],
    "lobby-logbook": ["book-0", "book-1", "book-2", "book-3"], "lobby-settings": ["controls0-pad", "controls1-keys", "split-rows", "swap-1", "audio-options", "how"],
  };
  for (const [door, mine] of Object.entries(WHERE)) {
    if (door) g.click(door);
    expect(g.has(...TABS, ...mine)).toEqual([...TABS, ...mine]);
    for (const [other, ids] of Object.entries(WHERE)) if (other !== door) expect(g.has(...ids)).toEqual([]);
    const ids = g.root.all.map(e => e.id).filter(Boolean); expect(new Set(ids).size).toBe(ids.length);
    expect(g.root.all.filter(e => e.attrs.get("class") === "back").length).toBe(door ? 1 : 0);
    expect(g.root.all.filter(e => e.attrs.has("aria-current")).map(e => e.id)).toEqual([door.startsWith("lobby") ? door : "lobby-play"]);
    if (door) { expect(focus?.id).toBe(door === "race-setup" ? "lobby-back" : door); g.click("lobby-back"); expect(focus?.id).toBe(door); }
  }
  g.click("race-setup"); g.click("lobby-play"); expect(g.has("go-race", "lobby-back")).toEqual(["go-race"]);
  g.click("go-race"); g.click("go-quick"); g.click("rider0"); expect(g.played).toEqual(["race", "quick"]); expect(g.riders).toEqual([0]);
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
  const g = lobby(); expect(g.text("race-setup")).toContain("3 laps · 5 rivals");
  expect(g.get("fast")!.attrs.has("checked")).toBe(true); expect(g.text("fast-hint")).toBe("Designed for 500 mph");
  g.click("race-setup"); g.pick("laps-1"); g.pick("horses-1"); g.click("lobby-back");
  expect(g.text("race-setup")).toContain("1 lap · 5 rivals"); expect(g.off("fast")).toBe(true); expect(g.get("fast")!.attrs.has("checked")).toBe(false); expect(g.text("fast-hint")).toBe("Designed for 500 mph. Choose Snowmobiles in Race setup to change it.");
  g.click("race-setup"); g.pick("horses-0"); g.click("lobby-back"); expect(g.off("fast")).toBe(false); expect(g.get("fast")!.attrs.has("checked")).toBe(true);
  expect(g.has("route-trail")).toEqual([]); g.pick("track-real"); g.pick("route-trail"); expect(focus?.id).toBe("route-trail"); expect(g.text("race-setup")).toContain("Point to point");
  g.click("race-setup"); expect(g.has("laps-3")).toEqual([]);
});

test("the 500 mph box follows the design of the map, and a change belongs to that map", () => {
  const g = lobby(), on = () => g.get("fast")!.attrs.has("checked");
  g.pick("track-quay"); expect(on()).toBe(false); expect(g.text("fast-hint")).toBe("Designed for Standard"); expect(g.text("go-rings")).toContain("Whole Valley Fantasy · 500 mph");
  g.pick("fast", true); expect(focus?.id).toBe("fast"); expect(on()).toBe(true); expect(g.text("fast-hint")).toBe("Designed for Standard · you chose 500 mph");
  g.pick("track-canyon"); expect(on()).toBe(true); g.pick("fast", false); expect(g.text("fast-hint")).toBe("Designed for 500 mph · you chose Standard"); expect(g.s.speed).toEqual({ quay: true, canyon: false });
  g.pick("track-valley"); expect(on()).toBe(true); g.pick("fast", false); g.pick("track-quay"); expect(on()).toBe(true); expect(g.text("go-rings")).toContain("Whole Valley Fantasy · Standard");
  g.pick("fast", false); expect(g.text("fast-hint")).toBe("Designed for Standard"); expect(g.s.speed).toEqual({ canyon: false, valley: false });
});

test("a stunt track says that horses and explosions are not for it", () => {
  const g = lobby({ track: "canyon", horses: true, boom: ["canyon"] }); g.click("race-setup");
  expect(g.off("boom-1")).toBe(true); expect(g.get("boom-0")!.checked).toBe(true); expect(g.off("horses-0")).toBe(false);
  expect(g.root.textContent).toContain("Canyon Rush always uses snowmobiles. While Rainbow horses is chosen, 500 mph races stay off."); expect(g.root.textContent).toContain("Snowballs do not explode on Canyon Rush.");
});

test("a button names the map when it starts on another one", () => {
  const g = lobby({ track: "quay" }); expect(g.text("go-rings")).toContain("Whole Valley Fantasy"); expect(g.text("go-ride")).toBe("Free ride"); expect(g.text("go-ski")).toContain("Whole Valley Realistic"); expect(g.text("go-pvp")).toContain("Two riders · Quay Loop");
  g.pick("track-lake"); for (const id of ["go-rings", "go-ride", "go-school", "go-cabin"]) expect(g.text(id)).toContain("Whole Valley Fantasy");
  g.pick("track-real"); expect(g.text("go-ski")).toBe("Ski park"); expect(g.text("go-rings")).toBe("Ring race");
  expect(startsAt("race", "lake")).toBe("lake"); expect(startsAt("rider0", "lake")).toBe("lake");
});

test("a phone without two controllers has no split screen and no PvP", () => {
  const g = lobby({ players: 2 }, { coarse: true, pads: 1 }); expect(g.has(...PLAY)).toEqual(PLAY); expect(g.has("go-pvp", "players-1", "players-2")).toEqual([]); expect(g.s.players).toBe(1);
  g.d.pads = 2; riderRenamed(); expect(g.has("go-pvp", "players-2")).toEqual(["go-pvp", "players-2"]);
});

test("a Free ride start belongs to Whole Valley Realistic and leaves the race choice alone", () => {
  for (const device of [{coarse:false}, {coarse:true}]) {
    const g = lobby({track:"real"}, device);
    expect(g.get("start-cabin")?.checked).toBe(true);
    for (const route of ["circuit","road","trail"] as const) {
      g.pick("route-" + route);
      for (const [id, label] of [["sand","Sand Mountain"],["slo","SLO Outpost"]] as const) {
        g.pick("start-" + id);
        expect(focus?.id).toBe("start-" + id);
        expect(g.text("go-ride")).toContain(label);
        expect(restore({settings:g.s}).settings.realStart).toBe(id);
        expect(g.s.route).toBe(route);
      }
    }
    g.pick("track-valley");
    expect(g.has("start-slo", "start-sand")).toEqual([]);
    expect(g.text("go-ride")).toBe("Free ride");
  }
  expect(restore({settings:{realStart:"bad"}}).settings.realStart).toBe("cabin");
});
