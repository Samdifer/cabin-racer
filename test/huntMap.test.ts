import { afterEach, beforeEach, expect, test } from "bun:test";
import { GROUNDS } from "../src/grounds";
import type { HuntStop } from "../src/huntMap";
import { Controls } from "../src/input";
import { Logbook } from "../src/logbook";
import { butcher, dress, harvest, loadGame, type Species, tag } from "../src/pantry";
import { riderPanel, type RiderPanelParts } from "../src/panel";
import type { Pinned } from "../src/ui";

let page: Bit, focus: Bit | null = null;
class Bit {
  parentElement: Bit | null = null; kids: (Bit | string)[] = []; attrs = new Map<string, string>(); heard = new Map<string, ((e: object) => void)[]>();
  hidden = false; scrollTop = 0; scrollLeft = 0; clientWidth = 400; clientHeight = 400; width = 0; height = 0;
  style: Record<string, unknown> = { setProperty(k: string, v: string) { (this as Record<string, unknown>)[k] = v; } };
  constructor(readonly tag: string) {}
  get id() { return this.attrs.get("id") ?? ""; }
  get names() { return new Set((this.attrs.get("class") ?? "").split(" ").filter(Boolean)); }
  get classList() { const put = (k: string, on: boolean) => { const n = this.names; if (on) n.add(k); else n.delete(k); this.attrs.set("class", [...n].join(" ")); }; return { add: (k: string) => put(k, true), remove: (k: string) => put(k, false), contains: (k: string) => this.names.has(k), toggle: put }; }
  get children() { return this.kids.filter(k => k instanceof Bit); }
  get all(): Bit[] { return this.children.flatMap(k => [k, ...k.all]); }
  get textContent(): string { return this.kids.map(k => typeof k === "string" ? k : k.textContent).join(""); } set textContent(t: string) { this.kids = t ? [t] : []; }
  get isConnected(): boolean { return this === page || !!this.parentElement?.isConnected; }
  setAttribute(k: string, v: string) { this.attrs.set(k, v); } removeAttribute(k: string) { this.attrs.delete(k); } toggleAttribute(k: string, on: boolean) { if (on) this.attrs.set(k, ""); else this.attrs.delete(k); }
  addEventListener(k: string, f: (e: object) => void) { this.heard.set(k, [...this.heard.get(k) ?? [], f]); }
  append(...kids: (Bit | string)[]) { for (const k of kids) if (k instanceof Bit) k.parentElement = this; this.kids.push(...kids); }
  replaceChildren(...kids: (Bit | string)[]) { for (const k of this.children) k.parentElement = null; this.kids = []; this.append(...kids); }
  after(k: Bit) { const p = this.parentElement!; k.parentElement = p; p.kids.splice(p.kids.indexOf(this) + 1, 0, k); }
  remove() { const p = this.parentElement; if (p) p.kids = p.kids.filter(k => k !== this); this.parentElement = null; }
  contains(o: Bit | null) { return !!o && (o === this || this.all.includes(o)); }
  matches(q: string) { return q.split(",").some(p => (p.trim().match(/^[a-z]+|[.#:][\w-]+|\[[^\]]+\]/g) ?? []).every(t => t[0] === "." ? this.names.has(t.slice(1)) : t[0] === "#" ? this.id === t.slice(1) : t === ":enabled" ? !this.attrs.has("disabled") : t[0] === "[" ? t === `[data-pad="${this.attrs.get("data-pad")}"]` : this.tag === t)); }
  querySelectorAll(q: string) { return this.all.filter(e => e.matches(q)); } querySelector(q: string) { return this.querySelectorAll(q)[0] ?? null; }
  closest(q: string): Bit | null { return this.matches(q) ? this : this.parentElement?.closest(q) ?? null; }
  getClientRects(): number[] { return this.hidden || (this.parentElement && !this.parentElement.getClientRects().length) ? [] : [1]; }
  getBoundingClientRect() { const y = page.all.indexOf(this) * 40; return { x: 0, y, width: 30, height: 30, left: 0, top: y, right: 30, bottom: y + 30 }; }
  send(k: string, e: object = {}) { for (const f of this.heard.get(k) ?? []) f(e); }
  click() { if (!this.attrs.has("disabled")) this.send("click"); } focus() { focus = this; } blur() { focus = null; } getContext() { return null; }
}
const NAMES = ["window", "document", "HTMLElement", "HTMLInputElement", "matchMedia"] as const, had = NAMES.map(k => [k, Object.getOwnPropertyDescriptor(globalThis, k)] as const), pads0 = Object.getOwnPropertyDescriptor(navigator, "getGamepads");
beforeEach(() => {
  page = new Bit("body"); focus = null;
  Object.assign(globalThis, { window: { addEventListener() {} }, HTMLElement: Bit, HTMLInputElement: class extends Bit {}, matchMedia: () => ({ matches: false }), document: { body: page, createElement: (t: string) => new Bit(t), createElementNS: (_: string, t: string) => new Bit(t), getElementById: () => page, querySelectorAll: () => [], get activeElement() { return focus; } } });
});
afterEach(() => {
  for (const [k, d] of had) if (d) Object.defineProperty(globalThis, k, d); else Reflect.deleteProperty(globalThis, k);
  if (pads0) Object.defineProperty(navigator, "getGamepads", pads0); else Reflect.deleteProperty(navigator, "getGamepads");
});

const BOUNDS = { x: -8000, z: -8000, width: 16000, depth: 16000 }, VISITOR = { x: 1979, z: -2622 }, BUTCHER = { x: 3300, z: -3200 }, ME = { x: 500, z: 700 };
function ride(hunting = true) {
  const pads = [0, 1].map(index => ({ index, id: "DualSense", connected: true, mapping: "standard", axes: [0, 0, 0, 0], buttons: Array.from({ length: 18 }, () => ({ value: 0, pressed: false })) }));
  Object.defineProperty(navigator, "getGamepads", { configurable: true, value: () => pads });
  const c = new Controls(), book = new Logbook(null); c.playing = true; c.plan(2);
  const frame = () => { c.plan(2); c.pollStart(); c.menus(.05); };
  const tap = (seat: number, k: number) => { for (const down of [true, false]) { Object.assign(pads[seat].buttons[k], { pressed: down, value: +down }); frame(); } };
  const open = (seat: number) => {
    const host = new Bit("section"), guided: HuntStop[] = [], rider: Pinned = {}; page.append(host); let now = 0;
    const bag = { book, set: { riders: [], players: 2, track: "real" }, photo: () => new Bit("img"), carried: () => null } as unknown as RiderPanelParts["bag"];
    const p = riderPanel({ seat, real: true, guide: rider, name: "Ann", color: "#fff", viewOnly: false, map: { bounds: BOUNDS, live() {} }, bag, at: () => ME, kind: () => "pad", hint: () => "", bind: pane => c.pane(seat, pane), closed() {}, ...(hunting ? { hunting: { visitor: VISITOR, butcher: BUTCHER, guide: where => { guided.push(where); } } } : {}) }, host as unknown as HTMLElement); frame();
    const get = (id: string) => host.querySelector(`#rider-${seat}-${id}`), layer = () => host.querySelector(".hunt-map")!, paper = host.querySelector(".map-paper")!;
    const scale = () => parseFloat(host.querySelector(".whole")!.style.width as string) / 100;
    return { get, layer, paper, scale, guided, rider, tick: () => { p.tick(now += 1); frame(); },
      root: p.root as unknown as Bit, lit: () => host.querySelector(".seat-focus")?.id.replace(`rider-${seat}-`, ""),
      picks: () => host.querySelectorAll("button").filter(b => /hunt-\d/.test(b.id)).map(b => b.textContent),
      circles: () => layer().querySelectorAll("circle").map(e => ["cx", "cy", "r"].map(k => Number(e.attrs.get(k)))),
      texts: () => layer().querySelectorAll("text").map(e => e.textContent),
      middle: () => { const k = 400 / 16000 * scale(); return { x: BOUNDS.x + (paper.scrollLeft + 200) / k, z: BOUNDS.z + (paper.scrollTop + 200) / k }; } };
  };
  return { book, open, tap };
}
const near = (a: { x: number; z: number }, b: { x: number; z: number }) => { expect(a.x).toBeCloseTo(b.x, 4); expect(a.z).toBeCloseTo(b.z, 4); };
const areas = (s?: Species) => GROUNDS.filter(g => !s || g.species === s).map(g => [g.x, g.z, g.radius]);

test("without a hunt in the ride the map has no Hunt button and no hunt drawing", () => {
  const a = ride(false).open(0); expect(a.get("hunt")).toBeNull(); expect(a.layer()).toBeNull(); expect(a.get("cabin")!.hidden).toBe(false);
});
test("Hunt first offers the tag, guides to the visitor center and centres the map on it", () => {
  const g = ride(), a = g.open(0); expect(a.layer().kids).toEqual([]); expect(a.picks()).toEqual([]);
  a.get("plus")!.click(); a.get("hunt")!.click(); expect(a.scale()).toBe(1); expect(a.picks()).toEqual(["Get a tag"]); expect(a.root.querySelector(".hunt-note")!.textContent).toContain("game tag at the park visitor center");
  expect(a.circles()).toEqual(areas()); expect(a.texts()).toEqual(expect.arrayContaining(["Tags", "Butcher", "441"]));
  a.get("hunt-0")!.click(); expect(a.guided).toEqual(["visitor"]); near(a.middle(), VISITOR); expect(a.scale()).toBeGreaterThan(1);
});
test("the drawing lies on the map in metres at every zoom", () => {
  const g = ride(), a = g.open(0); a.get("hunt")!.click(); const { layer } = a;
  expect(layer().attrs.get("viewBox")).toBe("-8000 -8000 16000 16000");
  for (const id of ["plus", "plus", "minus", "fit"]) { a.get(id)!.click(); expect(layer().style.width).toBe(a.root.querySelector(".whole")!.style.width); expect(layer().style.height).toBe(layer().style.width); expect(Number(layer().style["--metres"])).toBeCloseTo(40 / a.scale(), 6); expect(a.circles()).toEqual(areas()); }
});
test("a tag marks its own areas before Hunt is opened, for that rider only", () => {
  const g = ride(); tag(g.book.packs[0], "bear"); const a = g.open(0), b = g.open(1);
  expect(a.circles()).toEqual(areas("bear")); expect(a.texts()).not.toContain("Tags"); expect(b.circles()).toEqual([]);
  tag(g.book.packs[0], "elk"); a.tick(); expect(a.circles()).toEqual(areas("elk"));
  a.get("hunt")!.click(); expect(a.circles()).toEqual(areas()); expect(a.layer().querySelectorAll("circle").filter(e => e.names.has("allowed")).length).toBe(areas("elk").length);
});
test("an area of the tag is named with its unit and guided to", () => {
  const g = ride(); tag(g.book.packs[0], "antelope"); const a = g.open(0); a.get("hunt")!.click();
  expect(a.picks()).toEqual(["Bob’s rifle", "South Meadow", "Open Range", "Swap tag"]);
  a.get("hunt-0")!.click(); expect(a.guided).toEqual(["cabin"]); a.guided.length = 0;
  g.book.packs[0].rifle = true; a.tick();
  expect(a.picks()).toEqual(["South Meadow", "Open Range", "Swap tag"]); a.get("hunt-1")!.click();
  const range = GROUNDS.find(q => q.name === "Open Range")!; expect(a.guided).toEqual([range]); near(a.middle(), range); expect(a.texts()).toEqual(expect.arrayContaining(["Open Range", "Pronghorn · Unit 214"]));
});
test("each step of the hunt offers only the next stop, also while the map stays open", () => {
  const g = ride(), p = g.book.packs[0], a = g.open(0); a.get("hunt")!.click();
  const step = (picks: string[], where: HuntStop[], at: { x: number; z: number }) => { a.tick(); expect(a.picks()).toEqual(picks); a.guided.length = 0; a.get(`hunt-${picks.length - 1}`)!.click(); expect(a.guided).toEqual(where); near(a.middle(), at); };
  tag(p, "elk"); a.tick(); harvest(p, "elk", 1200, -4200); step(["Field dress"], ["harvest"], { x: 1200, z: -4200 }); expect(a.texts()).toContain("Your elk");
  a.get("hunt")!.click(); expect(a.texts()).toEqual(["Your elk"]); a.get("hunt")!.click();
  dress(p); step(["Load sled"], ["sled"], ME); expect(a.texts()).not.toContain("Your elk");
  loadGame(p); step(["Butcher"], ["butcher"], BUTCHER);
  butcher(p); step(["Get a tag", "Cook cuts"], ["cabin"], { x: 0, z: 0 });
});
test("a button from an earlier step guides nowhere", () => {
  const g = ride(), a = g.open(0); a.get("hunt")!.click(); const old = a.get("hunt-0")!; tag(g.book.packs[0], "elk"); old.click();
  expect(a.guided).toEqual([]); expect(a.picks()).toContain("Spruce Bench");
});
test("a controller opens Hunt, picks a stop, and keeps a cursor when the step changes", () => {
  const g = ride(), a = g.open(0), b = g.open(1); for (let k = 0; k < 30 && a.lit() !== "hunt"; k++) g.tap(0, 13);
  expect(a.lit()).toBe("hunt"); g.tap(0, 0); expect(a.lit()).toBe("hunt"); expect(b.picks()).toEqual([]);
  g.tap(0, 13); expect(a.lit()).toBe("hunt-0"); g.tap(0, 0); expect(a.guided).toEqual(["visitor"]); expect(focus).toBeNull();
  tag(g.book.packs[0], "elk"); a.tick(); expect(a.lit()).toBe("hunt");
});
test("a keyboard keeps its focus on Hunt when the step changes", () => {
  const g = ride(), a = g.open(0); a.get("hunt")!.click(); a.get("hunt-0")!.focus(); tag(g.book.packs[0], "elk"); a.tick(); expect(focus).toBe(a.get("hunt"));
});
test("Hunt makes room among the guide buttons and gives them back, and leaves the pin alone", () => {
  const g = ride(), a = g.open(0), stops = ["cabin", "sand", "fork", "slo"], away = () => stops.map(k => a.get(k)!.hidden); a.rider.pin = { x: 40, z: 60 };
  a.get("hunt")!.click(); expect(away()).toEqual([true, true, true, true]); expect(a.get("hunt")!.attrs.get("aria-expanded")).toBe("true"); a.get("hunt-0")!.click();
  a.get("hunt")!.click(); expect(away()).toEqual([false, false, false, false]); expect(a.picks()).toEqual([]); expect(a.layer().kids).toEqual([]); expect(a.rider.pin).toEqual({ x: 40, z: 60 });
  a.get("pin")!.click(); a.get("hunt")!.click(); a.get("hunt-0")!.click(); expect(a.get("pin")!.textContent).toBe("Pin here"); expect(a.rider.pin).toEqual({ x: 40, z: 60 }); a.get("unpin")!.click(); expect(a.rider.pin).toEqual({ x: 40, z: 60 }); expect(a.guided).toEqual(["visitor", "visitor"]);
});
