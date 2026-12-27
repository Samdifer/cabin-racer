import { afterEach, beforeEach, expect, test } from "bun:test";
import { Controls } from "../src/input";
import { type Rider, STARTERS } from "../src/rider";
import { setup } from "../src/setup";
import { builder, type Mode, restore } from "../src/ui";

interface Happening { type: string; target: Bit; stopped: boolean; stopPropagation(): void; preventDefault(): void }
let focus: Bit | null = null, focused = 0, page: Bit, keys: Map<string, (e: unknown) => void>;
class Bit {
  parent: Bit | null = null; kids: (Bit | string)[] = []; attrs = new Map<string, string>(); on = new Map<string, (e: Happening) => void>(); names = new Set<string>(); hidden = false; checked = false; scrollTop = 0; scrollLeft = 0; clientWidth = 400; clientHeight = 300; scrollWidth = 400; scrollHeight = 300; private typed: string | null = null;
  constructor(readonly tag: string) {}
  get id() { return this.attrs.get("id") ?? ""; } get type() { return this.attrs.get("type") ?? ""; } get maxLength() { return Number(this.attrs.get("maxlength")); }
  get value() { return this.typed ?? this.attrs.get("value") ?? ""; } set value(v: string) { this.typed = v; }
  get all(): Bit[] { return this.kids.flatMap(k => typeof k === "string" ? [] : [k, ...k.all]); }
  get textContent(): string { return this.kids.map(k => typeof k === "string" ? k : k.textContent).join(" "); } set textContent(t: string) { this.kids = [t]; }
  get parentElement() { return this.parent; } get isConnected(): boolean { return this === page || !!this.parent?.isConnected; }
  get classList() { const c = this.names; return { add: (k: string) => { c.add(k); }, remove: (k: string) => { c.delete(k); }, contains: (k: string) => c.has(k), toggle: (k: string, v: boolean) => { if (v) c.add(k); else c.delete(k); } }; }
  setAttribute(k: string, v: string) { if (k === "class") this.names = new Set(v.split(" ")); else this.attrs.set(k, v); }
  addEventListener(k: string, f: (e: Happening) => void) { this.on.set(k, f); }
  append(...kids: (Bit | string)[]) { for (const k of kids) if (typeof k !== "string") k.parent = this; this.kids.push(...kids); }
  replaceChildren(...kids: (Bit | string)[]) { for (const k of this.kids) if (typeof k !== "string") { if (focus && (k === focus || k.contains(focus))) focus = null; k.parent = null; } this.kids = []; this.append(...kids); }
  remove() { if (this.parent) this.parent.kids = this.parent.kids.filter(k => k !== this); this.parent = null; }
  contains(o: Bit | null) { return !!o && (o === this || this.all.includes(o)); }
  matches(q: string) { return q.split(",").some(p => (p.trim().match(/^[a-z]+|[.#:][\w-]+|\[[^\]]+\]/g) ?? []).every(t => t[0] === "." ? this.names.has(t.slice(1)) : t[0] === "#" ? this.id === t.slice(1) : t === ":enabled" ? true : t === ":focus-visible" ? focus === this : t[0] === "[" ? t === `[data-pad="${this.attrs.get("data-pad")}"]` : this.tag === t)); }
  querySelectorAll(q: string) { return this.all.filter(e => e.matches(q)); } querySelector(q: string) { return this.querySelectorAll(q)[0] ?? null; }
  closest(q: string): Bit | null { return this.matches(q) ? this : this.parent?.closest(q) ?? null; }
  getClientRects(): number[] { return this.hidden || (this.parent && !this.parent.getClientRects().length) ? [] : [1]; }
  getBoundingClientRect() { const y = page.all.indexOf(this) * 40; return { x: 0, y, width: 30, height: 30, left: 0, top: y, right: 30, bottom: y + 30 }; }
  fire(type: string) { const e: Happening = { type, target: this, stopped: false, stopPropagation() { e.stopped = true; }, preventDefault() {} }; for (let b: Bit | null = this; b && !e.stopped; b = b.parent) b.on.get(type)?.(e); }
  dispatchEvent(e: Event) { this.fire(e.type); }
  click() {
    this.fire("click");
    if (this.type === "radio" && !this.checked) { for (const o of page.all) if (o.attrs.get("name") === this.attrs.get("name")) o.checked = false; this.checked = true; this.fire("change"); }
    if (this.tag === "button" && !this.type) this.closest("form")?.fire("submit");
  }
  focus() { focus = this; focused++; } blur() { focus = null; }
}
class Input extends Bit {}
const NAMES = ["window", "document", "HTMLElement", "HTMLInputElement", "matchMedia"] as const, had = NAMES.map(k => [k, Object.getOwnPropertyDescriptor(globalThis, k)] as const), pads0 = Object.getOwnPropertyDescriptor(navigator, "getGamepads");
beforeEach(() => {
  page = new Bit("body"); focus = null; keys = new Map();
  Object.assign(globalThis, { window: { addEventListener(k: string, f: (e: unknown) => void) { keys.set(k, f); } }, HTMLElement: Bit, HTMLInputElement: Input, matchMedia: () => ({ matches: false }), document: { body: page, createElement: (t: string) => t === "input" ? new Input(t) : new Bit(t), getElementById: (id: string) => page.all.find(e => e.id === id) ?? null, querySelectorAll: () => [], get activeElement() { return focus; } } });
});
afterEach(() => {
  for (const [k, d] of had) if (d) Object.defineProperty(globalThis, k, d); else Reflect.deleteProperty(globalThis, k);
  if (pads0) Object.defineProperty(navigator, "getGamepads", pads0); else Reflect.deleteProperty(navigator, "getGamepads");
});

interface Lodge { pads?: number; built?: boolean; horses?: boolean; xbox?: number; to?: Mode | null; online?: boolean; disk?: string }
function lodge({ pads = 2, built = false, horses = false, xbox = -1, to = "race", online = false, disk }: Lodge = {}) {
  const all = Array.from({ length: pads }, (_, index) => ({ index, id: "DualSense", connected: true, mapping: "standard", axes: [0, 0, 0, 0], buttons: Array.from({ length: 18 }, () => ({ value: 0, pressed: false })) }));
  Object.defineProperty(navigator, "getGamepads", { configurable: true, value: () => all });
  const c = new Controls(), drafts: Rider[] = [], turned = [0, 0], drawn = [0, 0], tabs: string[][] = [[], []], done: number[] = [], left: number[] = [], published: string[] = [], body = new Bit("div");
  const settings = restore(disk ? JSON.parse(disk) : null).settings, { riders, typed } = settings, store = { full: false, writes: 0, disk: disk ?? "" };
  if (!disk) riders.forEach((r, i) => { r.built = built; r.name = `Player ${i + 1}`; }); page.append(body);
  c.want = [pads ? "pad" : "keys", pads > 1 ? "pad" : "keys"]; c.seat(2);
  const s = setup({ to, riders, typed, swap: false, horses, kind: i => c.kinds[i], xbox: i => i === xbox, missing: i => c.missing(i), half: i => c.half(i), bind: (i, pane) => c.pane(i, pane), click() {},
    model: (i, r) => { drafts[i] = r; return { changed: () => { drawn[i]++; }, tab: t => { tabs[i].push(t); }, turn: by => { turned[i] += by; } }; }, save: () => { store.writes++; if (!store.full) store.disk = JSON.stringify({ settings }); return !store.full; }, publish: online ? i => { published.push(`${i} ${riders[i].name}`); } : null, done: () => { done.push(1); }, leave: () => { left.push(1); } }, body as unknown as HTMLElement);
  const pane = (i: number) => page.all.find(e => e.attrs.get("data-seat") === String(i))!, get = (id: string) => page.all.find(e => e.id === id) ?? null, lit = (i: number) => pane(i).querySelector(".seat-focus")?.id ?? "";
  const frame = () => { c.plan(2); c.pollStart(); c.menus(.05); s.tick(); };
  const press = (pad: number, ...down: number[]) => all[pad].buttons.forEach((b, k) => { b.pressed = down.includes(k); b.value = +b.pressed; });
  const both = (a: number | null, b: number | null) => { [a, b].forEach((k, i) => { if (k !== null) press(i, k); }); frame(); all.forEach((_, i) => press(i)); frame(); };
  const tap = (pad: number, k: number) => pad ? both(null, k) : both(k, null);
  const aim = (i: number, id: string) => { for (const k of [13, 12]) for (let n = 0; n < 90 && lit(i) !== id; n++) tap(i, k); expect(lit(i)).toBe(id); };
  const type = (code: string, target: Bit | null = focus) => { const e = { code, target, repeat: false, metaKey: false, ctrlKey: false, altKey: false, preventDefault() {} }; keys.get("keydown")!(e); frame(); keys.get("keyup")!(e); frame(); };
  const reloaded = () => restore(JSON.parse(store.disk)).settings;
  const write = (i: number, name: string) => { const e = get(`p${i}-name`)!; e.value = name; e.fire("input"); };
  frame(); return { c, s, all, store, reloaded, write, published, typed, riders, drafts, turned, drawn, tabs, done, left, pane, get, lit, frame, press, both, tap, aim, type };
}
const CROSS = 0, CIRCLE = 1, SQUARE = 2, OPTIONS = 9, UP = 12, DOWN = 13;

test("both forms are on the page without an id or a radio group in common, and every label finds its own radio", () => {
  const g = lodge(); for (const i of [0, 1]) g.get(`p${i}-tab-sled`)!.click();
  for (const i of [0, 1]) expect(g.pane(i).all.filter(e => e.attrs.get("name") === `p${i}-sled`).map(e => e.id)).toEqual(["Aspen", "Summit", "Comet", "Drifter"].map(s => `p${i}-sled-${s}`));
  const ids = page.all.map(e => e.id).filter(Boolean); expect(ids.length).toBeGreaterThan(40); expect(new Set(ids).size).toBe(ids.length);
  const groups = [0, 1].map(i => new Set(g.pane(i).all.filter(e => e.type === "radio").map(e => e.attrs.get("name")))); expect(groups[0].size).toBeGreaterThan(1); expect([...groups[0]].filter(n => groups[1].has(n))).toEqual([]);
  for (const i of [0, 1]) for (const l of g.pane(i).all.filter(e => e.attrs.has("for"))) expect(g.pane(i).contains(g.get(l.attrs.get("for")!))).toBe(true);
});
test("two controllers pick in the same frames, and each changes only its own rider", () => {
  const g = lodge(); expect([g.lit(0), g.lit(1)]).toEqual(["p0-name", "p1-name"]);
  g.aim(0, "p0-figure-robot"); g.aim(1, "p1-figure-bones"); expect(g.lit(0)).toBe("p0-figure-robot"); g.both(CROSS, CROSS);
  expect(g.drafts.map(d => d.look.figure)).toEqual(["robot", "bones"]); expect([g.lit(0), g.lit(1)]).toEqual(["p0-figure-robot", "p1-figure-bones"]);
  g.aim(0, "p0-tab-sled"); g.tap(0, CROSS); g.aim(0, "p0-sled-Comet"); const mine = JSON.stringify(g.drafts[1]); g.tap(0, CROSS); expect(g.drafts[0].sled).toBe("Comet"); expect(JSON.stringify(g.drafts[1])).toBe(mine); expect(g.tabs).toEqual([["sled"], []]);
  g.both(DOWN, UP); expect(g.lit(0)).not.toBe("p0-sled-Comet"); expect(g.lit(1)).not.toBe("p1-figure-bones"); expect(focus).toBeNull();
});
test("a mouse in the other half is not a way in for a controller", () => {
  const g = lodge(), box = g.get("p1-name")!; let shared = 0; page.addEventListener("padtype", () => { shared++; }); box.focus(); focused = 0; g.aim(0, "p0-hat-cowboy"); g.tap(0, CROSS); g.aim(0, "p0-name"); g.tap(0, CROSS); g.tap(0, CROSS);
  expect(focus).toBe(box); expect([focused, shared]).toEqual([0, 0]); expect(g.drafts[1]).toEqual({ ...STARTERS[1], name: "Player 2" }); expect(g.drafts[0].look.hat).toBe("cowboy"); expect(g.drafts[0].name).toBe("Player 11"); expect(g.pane(1).querySelector(".board")).toBeNull();
});
test("both name keyboards are up at once and type different names in the same frames", () => {
  const g = lodge(); g.both(CROSS, CROSS); expect([g.get("p0-board"), g.get("p1-board")].every(Boolean)).toBe(true); expect(g.get("board")).toBeNull();
  for (let n = 0; n < 8; n++) g.both(SQUARE, SQUARE); expect(g.drafts.map(d => d.name)).toEqual(["", ""]);
  g.both(CROSS, DOWN); g.both(DOWN, CROSS); g.both(CROSS, CROSS); expect(g.drafts.map(d => d.name)).toEqual(["12", "22"]);
  g.tap(0, CIRCLE); expect(g.get("p0-board")).toBeNull(); expect(g.get("p1-board")).not.toBeNull(); expect(g.lit(0)).toBe("p0-name"); expect(g.get("p0-name")!.value).toBe("12"); expect(focus).toBeNull();
  g.tap(1, OPTIONS); expect(g.get("p1-board")).toBeNull(); expect(g.pane(1).attrs.get("data-want")).toBe("edit");
});
test("a saved rider is one press away from ready, and both at once start one time", () => {
  const g = lodge({ built: true }), saved = structuredClone(g.riders); expect([g.lit(0), g.lit(1)]).toEqual(["p0-ready", "p1-ready"]); g.both(CROSS, CROSS);
  expect(g.done.length).toBe(1); expect(g.riders).toEqual(saved); g.both(CROSS, CROSS); g.get("p0-change")?.click(); g.get("p0-ready")?.click(); g.get("p0-alone")?.click(); expect(g.done.length).toBe(1); expect(g.left).toEqual([]);
});
test("ready waits for the other rider and can be taken back", () => {
  const g = lodge(); g.aim(0, "p0-figure-kid"); g.tap(0, CROSS); g.aim(0, "p0-ready"); g.tap(0, CROSS); expect(g.done).toEqual([]); expect(g.reloaded().riders.map(r => r.built)).toEqual([false, false]);
  expect(g.pane(0).textContent).toContain("Player 2 is still choosing."); expect(g.pane(1).textContent).toContain("Player 1 is waiting."); expect(g.pane(1).attrs.get("data-want")).toBe("edit"); g.tap(0, CIRCLE); expect(g.pane(0).attrs.get("data-want")).toBe("edit"); expect(g.drafts[0].look.figure).toBe("kid");
  g.aim(1, "p1-ready"); g.tap(1, CROSS); expect(g.done).toEqual([]); g.tap(0, CROSS); expect(g.done.length).toBe(1); expect(g.reloaded().riders.map(r => [r.look.figure, r.built])).toEqual([["kid", true], ["classic", true]]);
});
test("nobody is taken out of an edit: one rider's Circle only waits, and the second one's ends it", () => {
  const g = lodge(); g.aim(1, "p1-hat-bun"); g.tap(1, CROSS); g.tap(0, CIRCLE); expect(g.left).toEqual([]); expect(g.get("p0-alone")!.hidden).toBe(true); expect(g.pane(1).attrs.get("data-want")).toBe("edit"); expect(g.lit(1)).toBe("p1-hat-bun");
  g.aim(1, "p1-hat-cap"); g.tap(1, CROSS); expect(g.left).toEqual([]); g.tap(1, CIRCLE); expect(g.left).toEqual([1]); expect(g.done).toEqual([]); expect(g.reloaded().riders.map(r => [r.look.hat, r.built])).toEqual([["helmet", false], ["cap", false]]);
});
test("one ready and one leaving go back to Play together, and Ready says so before it is pressed", () => {
  const g = lodge(); g.tap(0, CIRCLE); expect(g.get("p1-ready")!.textContent).toBe("Done · Play menu"); g.aim(1, "p1-figure-kid"); g.tap(1, CROSS); expect(g.get("p1-ready")!.textContent).toBe("Done · Play menu");
  g.tap(0, CIRCLE); expect(g.get("p1-ready")!.textContent).toBe("Ready to race"); g.tap(0, CIRCLE); g.aim(1, "p1-ready"); g.tap(1, CROSS); expect([g.left, g.done]).toEqual([[1], []]);
  page = new Bit("body"); Object.assign(document, { body: page }); const h = lodge({ built: true }); h.tap(0, CROSS); h.tap(1, CIRCLE); expect([h.left, h.done]).toEqual([[1], []]);
});
test("the buttons name where they lead", () => {
  const names = (to: Mode | null) => { page = new Bit("body"); Object.assign(document, { body: page }); const g = lodge({ to }); return ["p0-ready", "p1-ready", "p0-back"].map(id => g.get(id)?.textContent ?? null); };
  expect(names("race")).toEqual(["Ready to race", "Ready to race", "Back to Play"]); expect(names("ride")[0]).toBe("Ready to ride"); expect(names("pvp")[0]).toBe("Ready for PvP");
  expect(names(null)).toEqual(["Done · Play menu", "Done · Play menu", null]);
});
test("from the Riders menu Circle is Done, and both go back once", () => {
  const g = lodge({ to: null }); g.tap(0, CIRCLE); expect(g.pane(0).attrs.get("data-want")).toBe("ready"); expect(g.pane(1).attrs.get("data-want")).toBe("edit"); expect(g.done).toEqual([]); expect(g.get("p0-leave")).toBeNull();
  g.tap(1, CIRCLE); expect([g.done, g.left]).toEqual([[1], []]);
});
test("Options takes a wish to leave back", () => {
  const g = lodge(); g.tap(0, OPTIONS); expect(g.pane(0).attrs.get("data-want")).toBe("leave"); g.tap(0, OPTIONS); expect(g.pane(0).attrs.get("data-want")).toBe("edit"); expect(g.left).toEqual([]);
});
test("a name that came over the network meanwhile stays, unless this rider typed another", () => {
  const g = lodge({ built: true, online: true }); g.write(1, "Kit"); g.aim(1, "p1-ready"); g.tap(1, CROSS);
  g.riders[0].name = "Robin"; g.riders[1].name = "Kim"; g.get("p0-hat-cap")!.click(); expect(g.reloaded().riders.map(r => r.name)).toEqual(["Robin", "Kim"]); g.tap(0, CROSS); expect(g.done.length).toBe(1); expect(g.riders.map(r => r.name)).toEqual(["Robin", "Kit"]); expect(g.published).toEqual(["1 Kit"]);
});
test("every change is kept at once, for its own rider, without Ready and without building anybody", () => {
  const g = lodge(); g.write(0, "Blue Bird"); expect(g.reloaded().riders.map(r => r.name)).toEqual(["Blue Bird", "Player 2"]); g.write(1, " Meadow "); g.get("p1-figure-kid")!.click(); g.get("p0-figure-robot")!.click(); g.get("p1-hat-trapper")!.click();
  for (const [i, sled, color] of [[0, "Summit", "#eeb219"], [1, "Drifter", "#ddf5f0"]] as const) { g.get(`p${i}-tab-sled`)!.click(); g.get(`p${i}-sled-${sled}`)!.click(); const own = g.get(`p${i}-own`)!; own.value = color; own.fire("input"); g.get(`p${i}-paint-trim`)!.click(); g.get(`p${i}-c-${STARTERS[1 - i].trim}`)!.click(); }
  const kept = g.reloaded().riders; expect(kept.map(r => [r.name, r.look.figure, r.sled, r.hull, r.trim, r.built])).toEqual([["Blue Bird", "robot", "Summit", 0xeeb219, STARTERS[1].trim, false], ["Meadow", "kid", "Drifter", 0xddf5f0, STARTERS[0].trim, false]]); expect(kept[1].look.hat).toBe("trapper");
  g.get("p0-surprise")!.click(); expect(g.reloaded().riders[0]).toEqual({ ...g.drafts[0], built: false }); expect(g.reloaded().riders[1]).toEqual(kept[1]);
  page = new Bit("body"); Object.assign(document, { body: page }); const again = lodge({ disk: g.store.disk }); expect(again.get("p0-name")!.value).toBe("Blue Bird"); expect(again.get("p1-figure-kid")!.checked).toBe(true); expect(again.drafts).toEqual(g.reloaded().riders);
});
test("looking around writes nothing: moving, tabs, turning, waiting and the same choice again", () => {
  const g = lodge(), { writes, disk } = g.store; g.tap(0, DOWN); g.aim(0, "p0-hat-cowboy"); for (const id of ["p1-tab-sled", "p1-paint-trim", "p1-tab-rider", "p0-figure-classic"]) g.get(id)!.click(); g.all[1].axes[2] = 1; for (let n = 0; n < 30; n++) g.frame();
  expect(g.store).toEqual({ full: false, writes, disk }); g.get("p0-hat-cowboy")!.click(); expect(g.store.writes).toBe(writes + 1);
});
test("typing a name keeps the text box, its raw text and the cursor", () => {
  const g = lodge(), box = g.get("p1-name"); g.write(1, "Snow "); g.frame(); expect(g.get("p1-name")).toBe(box); expect(box!.value).toBe("Snow "); expect(g.reloaded().riders[1].name).toBe("Snow"); expect(g.lit(1)).toBe("p1-name"); expect(g.lit(0)).toBe("p0-name");
});
test("the sign in both halves never says saved when the browser kept nothing", () => {
  const g = lodge(), signs = () => [0, 1].map(i => g.get(`p${i}-kept`)!.textContent); expect(signs()).toEqual(["Auto-saved", "Auto-saved"]);
  g.store.full = true; g.get("p1-figure-robot")!.click(); expect(signs()).toEqual(Array(2).fill("Can't save · This session only")); expect(g.riders[1].look.figure).toBe("robot"); expect(g.reloaded().riders[1].look.figure).toBe("classic");
  g.store.full = false; g.get("p0-figure-kid")!.click(); expect(signs()).toEqual(["Auto-saved", "Auto-saved"]); expect(g.reloaded().riders.map(r => r.look.figure)).toEqual(["kid", "robot"]);
});
test("a public name is told once, when its rider is done, and a reload in between brings the letters back", () => {
  const g = lodge({ online: true }); for (const n of ["B", "Bl", "Blue"]) g.write(0, n); expect(g.published).toEqual([]); expect(g.reloaded().riders[0].name).toBe("Player 1");
  page = new Bit("body"); Object.assign(document, { body: page }); const h = lodge({ online: true, disk: g.store.disk }); expect([0, 1].map(i => h.get(`p${i}-name`)!.value)).toEqual(["Blue", "Player 2"]); h.riders[0].name = "Late"; h.get("p0-hat-cap")!.click();
  h.tap(0, CIRCLE); expect(h.published).toEqual([]); h.tap(1, CIRCLE); expect(h.published).toEqual(["0 Blue"]); expect(h.left).toEqual([1]); expect(h.reloaded().riders.map(r => r.name)).toEqual(["Blue", "Player 2"]); expect(h.reloaded().typed).toEqual([null, null]);
});
test("typing the old name again is no new name", () => {
  const g = lodge({ online: true, built: true }); g.write(0, "Bo"); g.write(0, "Player 1"); g.riders[0].name = "Robin"; g.get("p0-ready")!.click(); g.get("p1-ready")!.click(); expect(g.done.length).toBe(1); expect(g.published).toEqual([]); expect(g.riders[0].name).toBe("Robin");
});
test("a name cut off by a lost controller is not told, but waits for its rider", () => {
  const g = lodge({ online: true }); g.aim(1, "p1-name"); g.tap(1, CROSS); g.tap(1, CROSS); expect(g.get("p1-board")).not.toBeNull(); g.write(0, "Ann"); g.all[1].connected = false; g.frame(); g.tap(0, CIRCLE); g.get("p0-alone")!.click();
  expect(g.left).toEqual([1]); expect(g.published).toEqual(["0 Ann"]); expect(g.reloaded().typed).toEqual([null, "Player 21"]); expect(g.reloaded().riders[1].name).toBe("Player 2");
});
test("a lost controller keeps its draft and seat, and the other rider is not locked in", () => {
  const g = lodge(); g.aim(0, "p0-figure-bear"); g.tap(0, CROSS); g.all[0].connected = false; g.frame(); expect(g.pane(0).textContent).toContain("Reconnect your controller"); g.aim(1, "p1-figure-kid"); g.tap(1, CROSS); expect(g.drafts.map(d => d.look.figure)).toEqual(["bear", "kid"]);
  g.tap(1, CIRCLE); expect(g.get("p1-alone")!.hidden).toBe(false); g.all[0].connected = true; g.frame(); expect(g.get("p1-alone")!.hidden).toBe(true); expect(g.pane(1).textContent).toContain("Player 1 is still choosing."); g.tap(0, DOWN); expect(g.drafts[0].look.figure).toBe("bear");
  g.all[0].connected = false; g.frame(); g.aim(1, "p1-alone"); g.tap(1, CROSS); expect(g.left).toEqual([1]); expect(g.reloaded().riders.map(r => r.look.figure)).toEqual(["bear", "kid"]);
});
test("the right stick turns and scrolls only its owner's half", () => {
  const g = lodge(), list = (i: number) => g.pane(i).querySelector(".opts")!.scrollTop; g.all[1].axes[2] = g.all[1].axes[3] = 1; g.frame(); g.all[1].axes[2] = g.all[1].axes[3] = 0; expect(g.turned[1]).toBeGreaterThan(0); expect(g.turned[0]).toBe(0); const at = list(1); expect(at).toBeGreaterThan(0); expect(list(0)).toBe(0);
  g.get("p1-hat-cap")!.click(); expect(list(1)).toBe(at); expect(g.drawn).toEqual([0, 1]);
});
test("the only rider on the keyboard types on it; two riders on one keyboard both get letters on the screen", () => {
  const one = lodge({ pads: 1 }); one.type("KeyE"); expect(focus).toBe(one.get("p1-name")); expect(one.get("p1-board")).toBeNull(); one.type("KeyD"); expect(one.lit(1)).toBe("p1-name"); one.tap(0, CROSS); expect(one.get("p0-board")).not.toBeNull(); expect(focus).toBe(one.get("p1-name")); one.type("Enter"); expect(focus).toBeNull(); expect(one.done).toEqual([]);
  page = new Bit("body"); Object.assign(document, { body: page }); const two = lodge({ pads: 0 }); two.type("KeyE"); two.type("Period"); expect([two.get("p0-board"), two.get("p1-board")].every(Boolean)).toBe(true); two.type("KeyE"); two.type("ArrowDown"); two.type("Period"); expect(two.drafts.map(d => d.name)).toEqual(["Player 11", "Player 22"]); expect(focus).toBeNull();
});
test("each half names the buttons of its own controller", () => {
  const g = lodge({ xbox: 1 }), named = (i: number, q: string) => g.pane(i).querySelector(q)!.all.map(e => e.attrs.get("data-name")).filter(Boolean);
  expect([0, 1].map(i => named(i, ".hint"))).toEqual([["Cross"], ["A"]]); expect([0, 1].map(i => named(i, ".build-keys"))).toEqual([["Cross", "R", "Circle"], ["A", "R", "B"]]); expect([0, 1].map(i => g.pane(i).classList.contains("xbox"))).toEqual([false, true]);
});
test("horses are offered only where they run", () => {
  expect(lodge({ horses: true }).get("p0-tab-sled")!.textContent).toBe("Horse"); page = new Bit("body"); Object.assign(document, { body: page }); expect(lodge().get("p0-tab-sled")!.textContent).toBe("Sled");
});
test("one rider alone keeps the old ids, heading and focus", () => {
  const f = builder(structuredClone(STARTERS[0]), 0, false, { press: "[Cross]", changed() {}, tab() {}, click() {}, done() {}, back() {} }) as unknown as Bit; page.append(f);
  for (const id of ["name", "tab-rider", "tab-sled", "figure-robot", "ready", "surprise", "back", "own"]) expect(f.all.some(e => e.id === id)).toBe(true); expect(f.textContent).toContain("Your rider"); expect(["ready", "back"].map(id => f.all.find(e => e.id === id)!.textContent)).toEqual(["Ready", "Back"]);
  const hat = f.all.find(e => e.id === "hat-cowboy")!; hat.focus(); hat.click(); expect(focus!.id).toBe("hat-cowboy"); expect(focus).not.toBe(hat);
});
test("the garage tells how far each trait is from stock, for the sled and for the horse", () => {
  const garage = (horses: boolean) => { page = new Bit("body"); Object.assign(document, { body: page }); const f = builder({ ...structuredClone(STARTERS[0]), sled: "Comet" }, 0, false, { press: "[Cross]", changed() {}, tab() {}, click() {}, done() {}, back() {} }, horses) as unknown as Bit; page.append(f); f.all.find(e => e.id === "tab-sled")!.click(); return f.textContent; };
  const sled = garage(false), horse = garage(true); for (const t of ["Top speed +2%", "Launch −7%", "Drift gain stock", "Toughness −25%"]) expect(sled).toContain(t);
  for (const t of ["Top speed +4.5%", "Launch stock", "Turning −6%"]) expect(horse).toContain(t);
});
