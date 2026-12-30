import { afterEach, beforeEach, expect, test } from "bun:test";
import { Controls } from "../src/input";
import { inventory, type Loadout, logButtons } from "../src/journal";
import { DRINK, drinkCocoa, Logbook, markBreed } from "../src/logbook";
import { riderPanel } from "../src/panel";
import type { Destination } from "../src/real";
import { STARTERS } from "../src/rider";
import { ACTION_GAP, type Dot, Hud, Map2, type Pinned, type Settings } from "../src/ui";
import type { World } from "../src/world";
import { PerspectiveCamera } from "three";
import { mark } from "../src/spots";

let focus: Bit | null = null, page: Bit;
class Bit {
  parent: Bit | null = null; kids: (Bit | string)[] = []; attrs = new Map<string, string>(); on = new Map<string, (e: unknown) => void>(); names = new Set<string>(); hidden = false; scrollTop = 0; scrollLeft = 0; clientWidth = 400; clientHeight = 300; scrollWidth = 400; scrollHeight = 300; width = 0; height = 0; style = { setProperty() {} }; drawn: [number, number][] = [];
  constructor(readonly tag: string) {}
  get id() { return this.attrs.get("id") ?? ""; } get type() { return this.attrs.get("type") ?? ""; }
  get off() { return this.attrs.has("disabled"); }
  get all(): Bit[] { return this.kids.flatMap(k => typeof k === "string" ? [] : [k, ...k.all]); }
  get textContent(): string { return this.kids.map(k => typeof k === "string" ? k : k.textContent).join(" "); } set textContent(t: string) { this.kids = [t]; }
  get parentElement() { return this.parent; } get isConnected(): boolean { return this === page || !!this.parent?.isConnected; }
  get childElementCount() { return this.kids.length; }
  get classList() { const c = this.names; return { add: (k: string) => { c.add(k); }, remove: (k: string) => { c.delete(k); }, contains: (k: string) => c.has(k), toggle: (k: string, v: boolean) => { if (v) c.add(k); else c.delete(k); } }; }
  set className(v: string) { this.names = new Set(v.split(" ")); }
  setAttribute(k: string, v: string) { if (k === "class") this.className = v; else this.attrs.set(k, v); } removeAttribute(k: string) { this.attrs.delete(k); } toggleAttribute(k: string, v: boolean) { if (v) this.attrs.set(k, ""); else this.attrs.delete(k); }
  addEventListener(k: string, f: (e: unknown) => void) { this.on.set(k, f); }
  append(...kids: (Bit | string)[]) { for (const k of kids) if (typeof k !== "string") k.parent = this; this.kids.push(...kids); }
  replaceChildren(...kids: (Bit | string)[]) { for (const k of this.kids) if (typeof k !== "string") k.parent = null; this.kids = []; this.scrollTop = 0; this.append(...kids); }
  remove() { if (this.parent) this.parent.kids = this.parent.kids.filter(k => k !== this); this.parent = null; }
  contains(o: Bit | null) { return !!o && (o === this || this.all.includes(o)); }
  matches(q: string) { return q.split(",").some(p => (p.trim().match(/^[a-z]+|[.#:][\w-]+|\[[^\]]+\]/g) ?? []).every(t => t[0] === "." ? this.names.has(t.slice(1)) : t[0] === "#" ? this.id === t.slice(1) : t === ":enabled" ? !this.off : t === ":focus-visible" ? false : t[0] === "[" ? t === `[data-pad="${this.attrs.get("data-pad")}"]` : this.tag === t)); }
  querySelectorAll(q: string) { return this.all.filter(e => e.matches(q)); } querySelector(q: string) { return this.querySelectorAll(q)[0] ?? null; }
  closest(q: string): Bit | null { return this.matches(q) ? this : this.parent?.closest(q) ?? null; }
  getClientRects(): number[] { return this.hidden || (this.parent && !this.parent.getClientRects().length) ? [] : [1]; }
  getBoundingClientRect() { const y = page.all.indexOf(this) * 40; return { x: 0, y, width: 30, height: 30, left: 0, top: y, right: 30, bottom: y + 30 }; }
  click() { if (!this.off) this.on.get("click")?.({}); } focus() { focus = this; } blur() { focus = null; } scrollIntoView() {}
  getContext() { return this.tag !== "canvas" || !this.names.size ? null : new Proxy({}, { get: (_, k) => k === "measureText" ? () => ({ width: 1 }) : k === "translate" ? (x: number, y: number) => { this.drawn.push([x, y]); } : () => {}, set: () => true }); }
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

function ride(viewOnly = false) {
  const all = [0, 1].map(index => ({ index, id: "DualSense", connected: true, mapping: "standard", axes: [0, 0, 0, 0], buttons: Array.from({ length: 18 }, () => ({ value: 0, pressed: false })) }));
  Object.defineProperty(navigator, "getGamepads", { configurable: true, value: () => all });
  const c = new Controls(), book = new Logbook({ packs: [{ balance: 800, cocoa: true }, { balance: 5000 }] }), sleds = [{ drink: 0 }, { drink: 0 }], ski = { on: false, ready: true, turns: 0 }, balls = [2, 7], arms = [0, 1].map(() => ({ rifle: false, mounts: false, ready: true })), seen: number[] = [], shut: number[] = [];
  const set = { riders: STARTERS, players: 2, track: "valley" } as unknown as Settings;
  const carried = (i: number): Loadout => ({ balls: balls[i], logs: 0, tree: false, skis: ski.on, changeSkis: ski.ready ? () => { ski.on = !ski.on; ski.turns++; } : undefined, drink: sleds[i].drink, sip: () => { drinkCocoa(book.packs[i], sleds[i]); }, rifleOut: arms[i].rifle, mountsOn: arms[i].mounts, ...(arms[i].ready ? { toggleRifle: () => { arms[i].rifle = !arms[i].rifle; }, toggleMounts: () => { arms[i].mounts = !arms[i].mounts; } } : {}) });
  c.playing = true; c.plan(2);
  const open = (seat: number, guide?: Pinned & { destination?: Destination }) => { const host = new Bit("section"); page.append(host); const p = riderPanel({ seat, real: !!guide, guide, name: STARTERS[seat].name, color: "#fff", viewOnly, map: { bounds: { x: 0, z: 0, width: 1000, depth: 1000 }, live: player => { seen.push(player); } }, bag: { book, set, photo: () => new Bit("img") as unknown as HTMLImageElement, carried }, at: () => ({ x: 0, z: 0 }), kind: () => "pad", hint: () => "[Cross] Select", bind: pane => c.pane(seat, pane), closed: () => { shut.push(seat); } }, host as unknown as HTMLElement); frame(); return { p, root: p.root as unknown as Bit, get: (id: string) => host.querySelector(`#rider-${seat}-${id}`), lit: () => host.querySelectorAll(".seat-focus").map(e => e.id.replace(`rider-${seat}-`, "")).join() }; };
  const frame = () => { c.plan(2); c.pollStart(); c.menus(.05); return [0, 1].map(i => c.read(i, .05)); };
  const pull = (pad: number, k: number, value: number) => { Object.assign(all[pad].buttons[k], { value, pressed: value > 0 }); };
  const press = (pad: number, ...keys: number[]) => all[pad].buttons.forEach((b, i) => { b.pressed = keys.includes(i); b.value = +b.pressed; });
  return { c, book, set, carried, arms, sleds, ski, balls, seen, shut, open, frame, press, pull, all, tap: (pad: number, k: number) => { press(pad, k); frame(); press(pad); frame(); } };
}

test("one rider looks through their own things while the other keeps the throttle down", () => {
  const g = ride(), a = g.open(0); g.press(1, 7); expect(g.frame().map(h => h.throttle)).toEqual([0, 1]);
  expect(a.root.attrs.get("data-page")).toBe("map"); g.tap(0, 2); g.press(1, 7); expect(a.root.attrs.get("data-page")).toBe("inventory"); expect(g.frame()[1].throttle).toBe(1);
  expect(a.root.textContent).toContain("800 pts"); expect(a.root.textContent).toContain("×2"); expect(a.root.textContent).not.toContain("5,000 pts"); expect(g.c.playing).toBe(true); expect(focus).toBeNull();
  g.tap(0, 2); expect(a.root.attrs.get("data-page")).toBe("map"); g.tap(0, 1); expect(g.shut).toEqual([0]); expect(a.root.isConnected).toBe(false);
  g.press(0, 7); expect(g.frame().map(h => h.throttle)).toEqual([1, 1]);
});
test("both panels are open at once without an id in common, and each draws its own map four times a second", () => {
  const g = ride(), a = g.open(0), b = g.open(1); g.tap(0, 2); g.tap(1, 2); const ids = page.all.map(e => e.id).filter(Boolean); expect(ids.length).toBeGreaterThan(40); expect(new Set(ids).size).toBe(ids.length);
  expect(b.root.textContent).toContain("5,000 pts"); expect(b.root.textContent).toContain("×7"); b.get("rod-1")!.click(); expect(g.book.packs.map(p => [p.balance, p.rod])).toEqual([[800, 0], [4250, 1]]);
  g.tap(1, 2); g.seen.length = 0; for (let t = 100; t < 102; t += 1 / 64) { a.p.tick(t); b.p.tick(t); } expect(new Set(g.seen)).toEqual(new Set([2])); expect(g.seen.length).toBe(8);
});
test("a drink counts down in place, without moving the scroll or the cursor", () => {
  const g = ride(), a = g.open(0); g.tap(0, 2); a.get("gear-cocoa")!.click(); a.get("use-item")!.click(); g.frame(); expect([g.sleds[0].drink, g.sleds[1].drink, g.book.packs[0].cocoa]).toEqual([DRINK, 0, undefined]);
  const body = a.root.querySelector(".rider-bag")!, slot = a.get("gear-cocoa"); a.p.tick(10); body.scrollTop = 77; g.sleds[0].drink = 41.2; a.p.tick(11); expect(a.get("item-status")!.textContent).toBe("2x speed · 42 s left"); expect(a.get("gear-cocoa")).toBe(slot); expect(a.lit()).toBe("gear-cocoa");
  g.balls[0] = 3; a.p.tick(12); g.frame(); expect(a.root.textContent).toContain("×3"); expect(body.scrollTop).toBe(77); expect(a.lit()).toBe("gear-cocoa");
});
test("what was possible when the inventory was drawn is asked again when the button is pressed", () => {
  const g = ride(), a = g.open(0); g.tap(0, 2); a.get("gear-skis")!.click(); const put = a.get("use-item")!; g.ski.ready = false; put.click(); expect(g.ski.turns).toBe(0);
  g.ski.ready = true; a.p.tick(20); a.get("use-item")!.click(); expect(g.ski.on).toBe(true);
  const buy = a.get("rod-1")!; expect(buy.off).toBe(false); g.book.packs[0].balance = 10; buy.click(); expect([g.book.packs[0].balance, g.book.packs[0].rod]).toEqual([10, 0]);
});
test("a button that goes away under the cursor leaves it on the item, not on something for sale", () => {
  const g = ride(), a = g.open(0); g.tap(0, 2); a.get("gear-skis")!.click(); g.frame(); for (let k = 0; k < 12 && a.lit() !== "use-item"; k++) g.tap(0, 13); expect(a.lit()).toBe("use-item");
  g.ski.ready = false; a.p.tick(30); g.frame(); expect(a.get("use-item")).toBeNull(); expect(a.lit()).toBe("gear-skis");
});
test("a picked item shows what it does, and the cursor waits there for another press", () => {
  const g = ride(), a = g.open(0), b = g.open(1); g.tap(0, 2); g.tap(1, 2); const [left, right] = [a, b].map(r => r.root.querySelector(".rider-bag")!); left.scrollHeight = right.scrollHeight = 4000;
  for (let k = 0; k < 20 && b.lit() !== "gear-flashlight"; k++) g.tap(1, 13); expect(b.lit()).toBe("gear-flashlight"); right.scrollTop = 0;
  g.press(1, 0); for (let k = 0; k < 9; k++) g.frame(); expect(b.lit()).toBe("use-item"); expect(right.scrollTop).toBeGreaterThan(0); expect(g.book.packs[1].light).toBeFalsy(); expect([a.lit(), left.scrollTop, page.scrollTop, focus]).toEqual(["inventory", 0, 0, null]);
  g.press(1); g.frame(); g.tap(1, 0); expect(g.book.packs[1].light).toBe(true); expect(b.get("use-item")!.textContent).toBe("Turn off"); expect(b.lit()).toBe("use-item");
  right.scrollTop = 5; g.balls[1] = 6; b.p.tick(40); g.frame(); expect(b.root.textContent).toContain("×6"); expect([right.scrollTop, b.lit()]).toEqual([5, "use-item"]);
});
test("putting on skis from the boots leaves the cursor on taking them off", () => {
  const g = ride(), a = g.open(0); g.tap(0, 2); a.get("gear-boots")!.click(); g.frame(); g.tap(0, 0); expect(g.ski.on).toBe(true); expect(a.lit()).toBe("use-item"); expect(a.get("use-item")!.textContent).toBe("Take off skis");
});
test("a rod that was bought is named at the top until the next pick, and only for its owner", () => {
  const g = ride(), a = g.open(0), b = g.open(1), said = (r: typeof a) => r.root.querySelector(".rider-live")!.textContent; g.tap(0, 2); g.tap(1, 2); b.get("rod-1")!.click(); g.frame();
  expect([said(a), said(b), b.lit()]).toEqual(["Game live", "Bought Lake rod", "gear-lake"]); g.balls[1] = 1; b.p.tick(50); expect(said(b)).toBe("Bought Lake rod");
  b.get("rod-0")!.click(); expect(said(b)).toBe("Game live"); expect(g.book.packs[1].balance).toBe(4250); a.get("rod-2")!.click(); expect([said(a), g.book.packs[0].balance]).toEqual(["Game live", 800]);
});
test("in a duel the inventory is only to look at", () => {
  const g = ride(true), b = g.open(1), before = JSON.stringify(g.book.packs); g.tap(1, 2);
  for (const kind of ["skis", "flashlight", "cocoa"]) { b.get("gear-" + kind)?.click(); b.get("use-item")?.click(); } for (const i of [0, 1, 2]) { expect(b.get("rod-" + i)!.off).toBe(true); b.get("rod-" + i)!.on.get("click")!({}); }
  expect([JSON.stringify(g.book.packs), g.ski.turns]).toEqual([before, 0]); expect(b.root.textContent).toContain("Look only");
});
test("a rider without the weapons reads where to get them and has nothing to take out", () => {
  const g = ride(), a = g.open(0); g.tap(0, 2);
  for (const kind of ["rifle", "mounts"]) expect(a.get("gear-" + kind)).toBeNull();
  expect(a.get("find-rifle")!.textContent).toContain("inside Bob's cabin"); expect(a.get("find-mounts")!.textContent).toContain("at the garage"); expect(a.root.textContent).toContain("6 items");
  g.book.packs[0].rifle = true; a.p.tick(10); expect(a.get("gear-rifle")!.textContent).toContain("Rifle"); expect(a.get("find-rifle")).toBeNull(); expect(a.get("gear-mounts")).toBeNull(); expect(a.get("find-mounts")).not.toBeNull();
});
test("each rider takes out the rifle and turns on the vehicle weapons one without the other", () => {
  const g = ride(); for (const p of g.book.packs) { p.rifle = true; p.mounts = true; } const a = g.open(0), b = g.open(1), state = () => g.arms.map(r => [r.rifle, r.mounts]); g.tap(0, 2); g.tap(1, 2);
  a.get("gear-rifle")!.click(); g.frame(); expect(a.get("item-status")!.textContent).toBe("Packed"); expect(a.lit()).toBe("use-item"); expect(a.get("use-item")!.textContent).toBe("Take out");
  g.tap(0, 0); expect(state()).toEqual([[true, false], [false, false]]); expect(a.get("item-status")!.textContent).toBe("In hand"); expect(a.get("use-item")!.textContent).toBe("Pack away"); expect(a.lit()).toBe("use-item");
  b.get("gear-mounts")!.click(); expect(b.get("item-status")!.textContent).toBe("Off"); b.get("use-item")!.click(); expect(state()).toEqual([[true, false], [false, true]]); expect(b.get("item-status")!.textContent).toBe("On");
  a.get("gear-mounts")!.click(); a.get("use-item")!.click(); a.get("gear-rifle")!.click(); a.get("use-item")!.click(); expect(state()).toEqual([[false, true], [false, true]]);
  const art = ["rifle", "mounts"].map(k => (a.get("gear-" + k)!.querySelector(".photo")!.style as { background?: string }).background); expect(art[0]).toStartWith('url("data:image/svg+xml,'); expect(art[0]).not.toBe(art[1]);
  expect(JSON.stringify(g.book.packs)).not.toMatch(/rifleOut|mountsOn/);
});
test("a weapon button drawn earlier does nothing once the ride or the pack no longer allows it", () => {
  const g = ride(); Object.assign(g.book.packs[0], { rifle: true, mounts: true }); const a = g.open(0); g.tap(0, 2);
  for (const kind of ["rifle", "mounts"] as const) {
    g.arms[0].ready = true; a.p.tick(kind === "rifle" ? 10 : 20); a.get("gear-" + kind)!.click(); const old = a.get("use-item")!; g.arms[0].ready = false; old.click(); expect(g.arms[0][kind]).toBe(false); expect(a.get("use-item")).toBeNull();
    g.arms[0].ready = true; a.p.tick(kind === "rifle" ? 15 : 25); const late = a.get("use-item")!; delete g.book.packs[0][kind]; late.click(); expect(g.arms[0][kind]).toBe(false);
  }
});
test("weapons cannot be changed in a duel, from the menu, or for a rider who is not playing", () => {
  const own = (g: ReturnType<typeof ride>) => { for (const p of g.book.packs) { p.rifle = true; p.mounts = true; } return g; }, off = [0, 1].map(() => ({ rifle: false, mounts: false, ready: true }));
  const duel = own(ride(true)), b = duel.open(1); duel.tap(1, 2); for (const kind of ["rifle", "mounts"]) { b.get("gear-" + kind)!.click(); expect(b.get("use-item")).toBeNull(); } expect(duel.arms).toEqual(off);
  const g = own(ride()), photo = () => new Bit("img") as unknown as HTMLImageElement, row = logButtons(g.book, { ...g.set, speed: {} }, { chart: () => new Bit("canvas") as unknown as HTMLCanvasElement }, photo, () => null) as unknown as Bit;
  row.querySelector("#book-0")!.click(); for (const kind of ["rifle", "mounts"]) { page.querySelector("#gear-" + kind)!.click(); expect(page.querySelector("#use-item")).toBeNull(); }
  const alone = new Bit("div"); inventory({ book: g.book, set: { ...g.set, players: 1 }, photo, carried: g.carried }, { player: 1, selection: "rifle", idPrefix: "" }, alone as unknown as HTMLElement, () => {});
  expect(alone.querySelector("#gear-rifle")).not.toBeNull(); expect(alone.querySelector("#use-item")).toBeNull(); expect(g.arms).toEqual(off);
});
test("the right stick moves a map only for its owner, and Fit puts the arrows away", () => {
  const g = ride(), a = g.open(0), b = g.open(1), paper = (r: typeof a) => r.root.querySelector(".map-paper")!; expect(a.get("right")!.off).toBe(true); a.get("plus")!.click(); expect(a.get("right")!.off).toBe(false); expect(b.get("right")!.off).toBe(true);
  const [x, y] = [paper(a).scrollLeft, paper(b).scrollLeft]; g.all[0].axes[2] = 1; g.frame(); expect(paper(a).scrollLeft).toBeGreaterThan(x); expect(paper(b).scrollLeft).toBe(y); a.get("fit")!.click(); expect(a.get("right")!.off).toBe(true);
});
test("a rider's live map shows both riders but not where only the other one has to go", () => {
  const world = { level: {}, track: { x: [100], z: [0] }, cols: 100, rows: 100, cell: 8.2, x0: 0, z0: 0, roads: [], houses: [] } as unknown as World, map = new Map2(world);
  const dot = (x: number, more: Partial<Dot>): Dot => ({ x: x * 8.2, z: 8.2, color: "#fff", r: 3, ...more }); map.draw([dot(11, { onlyPlayer: 1 }), dot(12, { onlyPlayer: 2 }), dot(13, {}), dot(14, { player: 1 }), dot(15, { player: 2 })], []);
  const shown = (player: 1 | 2) => { const to = new Bit("canvas"); to.setAttribute("class", "x"); map.live(player, to as unknown as HTMLCanvasElement); return to.drawn.map(d => Math.round(d[0])).filter(x => x > 10 && x < 16); };
  expect(shown(1).sort()).toEqual([11, 13, 14, 15]); expect(shown(2).sort()).toEqual([12, 13, 14, 15]);
});
const scaleOf = (root: Bit) => parseFloat((root.querySelector(".whole")!.style as { width?: string }).width ?? "") / 100, L2 = 6, R2 = 7, R3 = 11;
test("R2 and L2 zoom only the map of the rider who pulls them, between 1 and 6, and R3 fits it again", () => {
  const g = ride(), a = g.open(0), b = g.open(1); expect(scaleOf(a.root)).toBe(1);
  g.pull(0, R2, .5); g.frame(); const soft = scaleOf(a.root); expect(soft).toBeGreaterThan(1); g.pull(0, R2, 1); g.frame(); expect(scaleOf(a.root) / soft).toBeGreaterThan(soft);
  for (let k = 0; k < 100; k++) g.frame(); expect(scaleOf(a.root)).toBe(6); expect(scaleOf(b.root)).toBe(1); expect(g.c.playing).toBe(true);
  g.press(0); g.press(1, R2); g.frame(); expect(scaleOf(b.root)).toBeGreaterThan(1); expect(scaleOf(a.root)).toBe(6); g.press(1); g.press(0, L2); g.frame(); expect(scaleOf(a.root)).toBeLessThan(6);
  g.press(0); const theirs = scaleOf(b.root); g.tap(0, R3); expect([scaleOf(a.root), scaleOf(b.root)]).toEqual([1, theirs]);
  g.press(0, L2); for (let k = 0; k < 20; k++) g.frame(); expect(scaleOf(a.root)).toBe(1);
});
test("a trigger that was already down does not zoom: from riding, from the inventory, or after a reconnect", () => {
  const g = ride(); g.press(0, R2); g.frame(); const a = g.open(0), hold = () => { for (let k = 0; k < 5; k++) g.frame(); return scaleOf(a.root); };
  expect(hold()).toBe(1); g.press(0); g.frame(); g.press(0, R2); expect(hold()).toBeGreaterThan(1);
  g.press(0, R2, 2); g.frame(); const zoomed = scaleOf(a.root); expect(a.root.attrs.get("data-page")).toBe("inventory"); g.press(0); g.frame(); g.press(0, L2); expect(hold()).toBe(zoomed); g.press(0); g.frame(); g.tap(0, R3); expect(scaleOf(a.root)).toBe(zoomed);
  g.press(0, L2); g.frame(); g.press(0, L2, 2); g.frame(); expect(a.root.attrs.get("data-page")).toBe("map"); expect(hold()).toBe(zoomed);
  g.press(0); g.frame(); g.all[0].connected = false; g.frame(); g.press(0, L2); g.all[0].connected = true; expect(hold()).toBe(zoomed); g.press(0); g.frame(); g.press(0, L2); expect(hold()).toBeLessThan(zoomed);
});
test("a trigger or stick held while the map closes does not reach the sled or the camera until it is let go", () => {
  const g = ride(), a = g.open(0); g.press(0, R2); g.all[0].axes[2] = 1; g.frame(); g.press(0, R2, 1); g.frame(); expect(a.root.isConnected).toBe(false);
  expect(g.frame()[0]).toMatchObject({ throttle: 0, aimX: 0 }); g.press(0); g.all[0].axes[2] = 0; g.frame(); g.press(0, R2); g.all[0].axes[2] = 1; expect(g.frame()[0]).toMatchObject({ throttle: 1, aimX: 1 });
});
test("where the browser keeps whole pixels, a slow pan still moves both ways and a slow zoom keeps its middle", () => {
  const g = ride(), a = g.open(0), paper = a.root.querySelector(".map-paper")!, middle = () => (paper.scrollLeft + paper.clientWidth / 2) / scaleOf(a.root); let left = 0;
  Object.defineProperty(paper, "scrollLeft", { get: () => left, set: (v: number) => { left = Math.trunc(Math.max(0, Math.min(v, paper.clientWidth * (scaleOf(a.root) - 1)))); } });
  const run = (n: number) => { for (let k = 0; k < n; k++) g.c.menus(1 / 120); };
  g.press(0, R2); run(60); g.press(0); run(1); const from = left;
  g.all[0].axes[2] = .22; run(240); const right = left - from; expect(right).toBeGreaterThan(5); g.all[0].axes[2] = -.22; run(240); g.all[0].axes[2] = 0; expect(Math.abs(left - from)).toBeLessThan(2);
  const was = middle(); g.pull(0, R2, .2); run(240); g.press(0); run(1); expect(Math.abs(middle() - was)).toBeLessThan(1.5);
});
test("the top left shows all saved points: big, or under what else has to be said there", () => {
  const hud = new Hud("Ann", () => {}, 1), root = hud.root as unknown as Bit, part = (k: string) => root.querySelector("." + k)!, shown = () => [part("place").textContent, part("points").textContent];
  hud.wallet(14327); expect(shown()).toEqual(["14,327 pts", ""]); hud.wallet(14827, "Kitty"); expect(shown()).toEqual(["Kitty", "14,827 pts"]);
  const kids = part("points").kids; hud.wallet(14827, "Kitty"); expect(part("points").kids).toBe(kids);
  hud.wallet(0); expect(shown()).toEqual(["0 pts", ""]); hud.wallet(1234567, "1st"); expect(shown()).toEqual(["1st", "1,234,567 pts"]);
});
test("the arrow at the top belongs to one rider: it stays beside the gate and in talk, says the way, and goes at the finish", () => {
  const [a, b] = ([1, 2] as const).map(n => { const hud = new Hud(`Rider ${n}`, () => {}, n), root = hud.root as unknown as Bit, arrow = root.querySelector(".bearing")!, needle = root.querySelector(".needle")!; return { hud, root, arrow, way: () => [arrow.attrs.get("aria-label"), (needle.style as { transform?: string }).transform] }; });
  a.hud.bearing(null); b.hud.bearing(null); expect([a.arrow.hidden, b.arrow.hidden]).toEqual([true, true]);
  a.hud.bearing(0); b.hud.bearing(-Math.PI / 2); expect(a.way()).toEqual(["Next checkpoint ahead", "rotate(0deg)"]); expect(b.way()).toEqual(["Next checkpoint to the left", "rotate(-90deg)"]);
  a.hud.bearing(1.6); expect(a.way()[0]).toBe("Next checkpoint to the right"); a.hud.bearing(-3.1); expect(a.way()).toEqual(["Next checkpoint behind", "rotate(-178deg)"]);
  const sign = a.root.querySelector(".next")!; a.hud.next({ x: 0, y: 0, side: 0, far: 400 }, "Checkpoint 2"); expect(sign.hidden).toBe(false); a.hud.next({ x: 0, y: 0, side: 0, far: 5 }, "Checkpoint 2"); expect(sign.hidden).toBe(true);
  a.hud.tell("Wrong way", 1); a.hud.toast("Go", 1, "big"); expect(a.arrow.hidden).toBe(false);
  a.hud.bearing(null); expect([a.arrow.hidden, b.arrow.hidden]).toEqual([true, false]); expect([a, b].map(p => p.root.classList.contains("guided"))).toEqual([false, true]);
});
test("each rider reads their own jobs while both go on riding", () => {
  const g = ride(); g.book.packs[1].jobs = { paid: ["calf"], tricks: 2 }; const a = g.open(0), b = g.open(1); g.tap(0, 2); a.get("gear-cocoa")!.click(); a.get("jobs")!.click(); b.get("jobs")!.click(); g.frame();
  expect([a, b].map(p => p.root.attrs.get("data-page"))).toEqual(["jobs", "jobs"]); expect(a.root.textContent).toContain("0 of 7 paid"); expect(b.root.textContent).toContain("1 of 7 paid"); expect(b.root.textContent).toContain("2 of 3"); expect(a.root.textContent).toContain("800 pts"); expect(g.c.playing).toBe(true);
  const ids = page.all.map(e => e.id).filter(Boolean); expect(new Set(ids).size).toBe(ids.length);
  b.get("job-trout")!.click(); g.frame(); expect(b.get("job-trout")!.textContent).toContain("Deepwater rod"); expect(b.lit()).toBe("job-trout"); expect(a.get("job-trout")!.textContent).not.toContain("Deepwater rod");
  g.sleds[0].drink = 40; a.p.tick(60); a.p.tick(61); g.book.packs[0].jobs = { paid: ["race"] }; a.p.tick(62); expect(a.root.textContent).toContain("1 of 7 paid"); g.tap(0, 2); expect(a.root.attrs.get("data-page")).toBe("map"); expect(b.root.attrs.get("data-page")).toBe("jobs");
});

test("the board shows a rider's own two legends, also after the job is paid", () => {
  const url = (s: string) => "data:image/jpeg;base64," + s, saved = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  Object.defineProperty(globalThis, "localStorage", { configurable: true, value: { getItem: (k: string) => k === "cabin-racer-photos" ? JSON.stringify([{ yeti: url("AAAA"), bigfoot: url("BBBB") }, { yeti: url("CCCC") }]) : null, setItem() {} } });
  try {
    const g = ride(); g.book.packs[0].jobs = { paid: ["legends"], legends: ["yeti", "bigfoot"] }; g.book.packs[1].jobs = { legends: ["yeti"] };
    const pictures = [0, 1].map(i => { const p = g.open(i); p.get("jobs")!.click(); return p.get("job-legends")!.querySelectorAll("img").map(e => [e.attrs.get("alt"), e.attrs.get("src")]); });
    expect(pictures).toEqual([[["Yeti", url("AAAA")], ["Bigfoot", url("BBBB")]], [["Yeti", url("CCCC")]]]);
  } finally { if (saved) Object.defineProperty(globalThis, "localStorage", saved); else Reflect.deleteProperty(globalThis, "localStorage"); }
});

test("each live valley map follows its own guide, including arrival while open", () => {
  const game = ride(), left: { destination?: Destination } = {}, right: { destination?: Destination } = {};
  const a = game.open(0, left), b = game.open(1, right);
  a.get("sand")!.click(); b.get("slo")!.click();
  expect(left.destination).toBe("sand");
  expect(right.destination).toBe("slo");
  expect(a.get("sand")!.attrs.get("aria-pressed")).toBe("true");
  a.get("fork")!.click();
  expect(a.get("sand")!.attrs.get("aria-pressed")).toBe("false");
  expect(left.destination).toBe("fork");
  a.get("fork")!.click();
  expect(left.destination).toBeUndefined();
  right.destination = undefined;
  b.p.tick(1);
  expect(b.get("slo")!.attrs.get("aria-pressed")).toBe("false");
});
test("Triangle places a pin for the rider who presses it only, and it stays off the other rider's minimap", () => {
  const g = ride(), one: Pinned = {}, two: Pinned = {}, a = g.open(0, one), b = g.open(1, two), TRIANGLE = 3;
  for (const { root } of [a, b]) for (const k of [".whole", ".map-paper"]) root.querySelector(k)!.getBoundingClientRect = () => ({ x: 0, y: 0, width: 300, height: 300, left: 0, top: 0, right: 300, bottom: 300 });
  g.tap(0, TRIANGLE); expect(a.get("pin")!.textContent).toBe("Pin here"); expect(b.get("pin")!.textContent).toBe("Place pin"); expect(one.pin).toBeUndefined();
  expect([a.get("right")!.off, b.get("right")!.off]).toEqual([false, true]); a.get("right")!.click(); a.get("down")!.click();
  g.tap(0, TRIANGLE); expect(one.pin!.x).toBeCloseTo(400 * .05 / .3); expect(one.pin!.z).toBeCloseTo(300 * .05 / .3); expect(two.pin).toBeUndefined(); expect([a.get("pin")!.textContent, a.get("unpin")!.hidden, b.get("unpin")!.hidden]).toEqual(["Move pin", false, true]);
});
test("a pin is on its own rider's minimap, on the rim when far, and on the whole map but not twice on the live one", () => {
  const world = { level: {}, track: { x: [100], z: [0] }, cols: 100, rows: 100, cell: 8.2, x0: 0, z0: 0, roads: [], houses: [] } as unknown as World, map = new Map2(world), DOT = 8.2;
  const canvas = () => { const c = new Bit("canvas"); c.setAttribute("class", "x"); return c; }, minis = [canvas(), canvas()], me = (player: 1 | 2): Dot => ({ x: 0, z: 0, color: "#fff", r: 11, player });
  map.pins = [{ pin: { x: 30 * DOT, z: 0 } }, {}]; const draw = () => { for (const m of minis) m.drawn = []; map.draw([me(1), me(2)], ([1, 2] as const).map(player => ({ player, map: minis[player - 1] as unknown as HTMLCanvasElement }))); return minis.map(m => m.drawn.map(d => Math.round(d[0]))); };
  let [first, second] = draw(); expect(first).toContain(140); expect(second).not.toContain(140);
  map.pins[0].pin = { x: 5000 * DOT, z: 0 }; [first, second] = draw(); expect(first).toContain(207); expect(second).not.toContain(207);
  map.pins[0].pin = { x: 37 * DOT, z: 9 }; const whole = canvas(), live = canvas(); map.full(undefined, whole as unknown as HTMLCanvasElement); map.live(1, live as unknown as HTMLCanvasElement);
  expect(whole.drawn.map(d => Math.round(d[0]))).toContain(37); expect(live.drawn.map(d => Math.round(d[0]))).not.toContain(37);
});
test("the pin sign stays up close, far, behind and beside the destination sign, and goes only with the pin", () => {
  const hud = new Hud("Ann", () => {}, 1), [guide, pin] = (hud.root as unknown as Bit).querySelectorAll(".next"), at = (far: number, side = 0, x = side * .84) => ({ x, y: .2, side, far }), has = (k: string) => pin.classList.contains(k), text = (e: Bit) => e.textContent.trim();
  hud.next(null, "", 30, at(3)); expect([pin.hidden, text(pin)]).toEqual([false, "3 yd Pin"]); expect(guide.hidden).toBe(true); expect(has("under")).toBe(false);
  hud.next(null, "", 30, at(8000, -1)); expect([pin.hidden, has("left"), text(pin)]).toEqual([false, true, "5.0 mi Pin"]);
  hud.next(at(400, -1), "Cabin", 30, at(8000, -1)); expect([guide.hidden, text(guide), has("under"), has("left")]).toEqual([false, "440 yd Cabin", true, true]);
  hud.next(at(400, -1), "Cabin", 30, at(8000, 1)); expect([has("under"), has("right")]).toEqual([false, true]); hud.next(at(400, -1), "Cabin"); expect([pin.hidden, guide.hidden]).toEqual([true, false]);
});
test("from the flight ceiling straight above, or facing away, the pin still has a place inside the picture", () => {
  const cam = new PerspectiveCamera(60, 568 / 320, .1, 9000);
  for (const [px, py, pz, tx, tz] of [[0, 330, 0, 0, -100], [0, 330, 40, 0, -100], [0, 2, 50, 0, 100], [900, 330, 0, 1000, 0]]) {
    cam.position.set(px, py, pz); cam.lookAt(tx, py, tz); cam.updateMatrixWorld(); const m = mark(0, 3, 0, { x: px, z: pz }, cam);
    expect(Math.abs(m.x)).toBeLessThanOrEqual(.84); expect(m.y).toBeGreaterThanOrEqual(-.1); expect(m.y).toBeLessThanOrEqual(.62); expect(m.far).toBeCloseTo(Math.hypot(px, pz), 6);
  }
});
test("a saved catch can be opened from either rider's live panel", () => {
  const g = ride(); g.book.discover({ track: "valley", name: "Rainbow trout", x: 1, z: 2, inches: 17 });
  for (const p of [g.open(0), g.open(1)]) {
    expect(p.get("guide")?.textContent).toBe("Wildlife"); p.get("guide")!.click(); expect(p.root.attrs.get("data-page")).toBe("guide");
    p.root.querySelectorAll("button").find(e => e.textContent === "Fish")!.click(); expect(p.root.textContent).toContain("Rainbow trout"); expect(p.root.textContent).toContain("17 in");
  }
});
test("each rider browses the wildlife on their own, from the one shared log, while the other rides", () => {
  const g = ride(), a = g.open(0), b = g.open(1), marked = (p: typeof a) => p.root.querySelectorAll(".animal").filter(e => e.attrs.get("aria-pressed") === "true").map(e => e.id.split("-").at(-1));
  g.book.discover({ track: "valley", name: "Lake trout", x: 1, z: 2, inches: 17 }); g.book.discover({ track: "real", name: "Lake trout", x: 1, z: 2, inches: 31 });
  a.get("guide")!.click(); b.get("guide")!.click(); g.frame(); expect(a.lit()).toBe("guide");
  a.get("family-2")!.click(); a.get("animal-3")!.click(); g.frame(); expect(a.lit()).toBe("animal-3");
  expect(a.root.textContent).toContain("1 / 4 found"); expect(a.get("animal-3")!.textContent).toContain("✓ Found"); expect(a.get("animal-0")!.textContent).toContain("Not seen");
  const note = a.get("animal-note")!.textContent; for (const s of ["Lake trout", "Use the Deepwater rod.", "Best catch · 31 in", "Whole Valley Fantasy · 17 in", "Whole Valley Realistic · 31 in"]) expect(note).toContain(s);
  expect(b.get("animal-note")!.textContent).toContain("Moose"); expect(marked(b)).toEqual(["0"]); b.get("family-1")!.click(); b.get("animal-4")!.click(); expect(b.get("animal-note")!.textContent).toContain("Common raven"); expect(b.root.textContent).toContain("0 / 10 found"); expect(marked(a)).toEqual(["3"]);
  const ids = page.all.map(e => e.id).filter(Boolean); expect(new Set(ids).size).toBe(ids.length); expect(focus).toBeNull();
  g.tap(0, 2); expect([a, b].map(p => p.root.attrs.get("data-page"))).toEqual(["map", "guide"]); g.tap(0, 2); expect(a.root.attrs.get("data-page")).toBe("inventory"); expect(a.root.textContent).toContain("800 pts");
  a.get("jobs")!.click(); expect(a.root.textContent).toContain("0 of 7 paid"); a.get("guide")!.click(); expect(a.get("animal-note")!.textContent).toContain("Best catch · 31 in");
  g.tap(0, 1); g.press(0, 7); expect(g.frame()[0].throttle).toBe(1); expect(b.root.isConnected).toBe(true);
});
test("a discovery by either rider shows in both open guides without moving the scroll, the pick or the cursor", () => {
  const g = ride(), open = [g.open(0), g.open(1)], bags = open.map(p => p.root.querySelector(".rider-bag")!);
  for (const p of open) { p.get("guide")!.click(); p.get("family-2")!.click(); p.get("animal-1")!.click(); p.p.tick(10); } g.frame(); bags.forEach((e, i) => { e.scrollTop = 40 + i; });
  const cards = open.map(p => p.get("animal-1")); g.sleds[0].drink = 40; for (const p of open) p.p.tick(20); expect(open.map(p => p.get("animal-1"))).toEqual(cards);
  g.book.discover({ track: "valley", name: "Cutthroat trout", x: 1, z: 2, inches: 12 }); for (const p of open) p.p.tick(30); g.frame();
  for (const p of open) { expect(p.get("animal-note")!.textContent).toContain("Best catch · 12 in"); expect(p.lit()).toBe("animal-1"); } expect(bags.map(e => e.scrollTop)).toEqual([40, 41]);
  g.book.discover({ track: "valley", name: "Cutthroat trout", x: 1, z: 2, inches: 19 }); for (const p of open) { p.p.tick(40); expect(p.get("animal-note")!.textContent).toContain("Best catch · 19 in"); }
  open[0].get("inventory")!.click(); expect(bags[0].scrollTop).toBe(0); open[0].get("guide")!.click(); expect(bags[0].scrollTop).toBe(40);
  g.all[1].axes[3] = 1; g.frame(); expect(bags[1].scrollTop).toBeGreaterThan(41); expect(bags[0].scrollTop).toBe(40);
});
test("the horse page lists only the breeds this rider marked, also when one is marked while it is open", () => {
  const g = ride(), open = [g.open(0), g.open(1)]; markBreed(g.book.packs[0], "paint", { track: "valley", x: 1, z: 2 });
  for (const p of open) { p.get("guide")!.click(); p.get("animal-4")!.click(); p.p.tick(10); } const done = () => open.map(p => p.root.querySelectorAll(".done").map(e => e.kids[0]));
  expect(done()).toEqual([["✓ Paint horse"], []]); markBreed(g.book.packs[1], "draft", { track: "valley", x: 1, z: 2 }); for (const p of open) p.p.tick(20);
  expect(done()).toEqual([["✓ Paint horse"], ["✓ Draft horse"]]); expect(open[1].root.textContent).toContain("1 of 4"); expect(g.book.finds).toEqual([]);
});

test("the two numbers stay legible at one fishing hole without moving either rider", () => {
  const world = { level: {}, track: { x: [100], z: [0] }, cols: 460, rows: 460, cell: 8.2, x0: 0, z0: 0, roads: [], houses: [] } as unknown as World;
  const map = new Map2(world);
  const riders: Dot[] = ([1, 2] as const).map(player => ({ player, x: 1640, z: 1640, color: "#fff", r: 11 }));
  const view = (player: 1 | 2, hunt = false) => {
    const labels = new Map<string, number[]>(), stack: number[][] = [];
    let at = [0, 0];
    const draw = {
      save() { stack.push(at); }, restore() { at = stack.pop()!; },
      translate(x: number, y: number) { at = [at[0] + x, at[1] + y]; },
      measureText: () => ({ width: 1 }),
      fillText(t: string) { if (t === "1" || t === "2") labels.set(t, at); },
    };
    const ctx = new Proxy(draw, { get: (o, k) => Reflect.get(o, k) ?? (() => {}) });
    map.draw(riders, []);
    map.live(player, { getContext: () => ctx } as unknown as HTMLCanvasElement, hunt);
    return [labels.get("1")!, labels.get("2")!];
  };
  for (const seat of [1, 2] as const) {
    const [a, b] = view(seat);
    expect(b[0] - a[0]).toBeGreaterThanOrEqual(27);
    expect((a[0] + b[0]) / 2).toBeCloseTo(200);
    expect(view(seat, true)).toEqual([a, b]);
  }
  expect(riders.map(r => [r.x, r.z])).toEqual([[1640, 1640], [1640, 1640]]);
  riders[1].z += 820;
  const [one, two] = view(1);
  expect(one[1]).toBeCloseTo(200); expect(two[1]).toBeCloseTo(300);
  riders[0].x = riders[1].x = 0;
  riders[0].z = riders[1].z = 0;
  for (const [x, y] of view(2)) { expect(x).toBeGreaterThanOrEqual(13.5); expect(y).toBeGreaterThanOrEqual(13.5); }
});

test("each control stays with its own action when fishing instructions wrap", () => {
  const hud = new Hud("Ann", () => {}, 1), panel = hud.root as unknown as Bit;
  hud.kind = "pad";
  hud.prompt(["[Triangle]  Fish", "[Square]  Put on skis", "[L2]  Binoculars", "[R1] + [R2]  Call your sled"].join(ACTION_GAP));
  const actions = panel.querySelectorAll(".prompt-action");
  expect(actions).toHaveLength(4);
  expect(actions[1].textContent).toContain("Put on skis");
  expect(actions[3].textContent).toContain("Call your sled");
  expect(actions[3].querySelectorAll(".cap").map(k => k.attrs.get("data-name"))).toEqual(["R1", "R2"]);
  hud.prompt("");
  expect(panel.querySelectorAll(".prompt-action")).toHaveLength(0);
});
