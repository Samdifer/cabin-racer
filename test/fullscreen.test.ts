import { afterEach, beforeEach, expect, test } from "bun:test";
import type { Device } from "../src/input";
import { menu, pauseSheet, restore, riderRenamed } from "../src/ui";

let page: Bit;
class Bit {
  parent: Bit | null = null; kids: (Bit | string)[] = []; attrs = new Map<string, string>(); on = new Map<string, (e: { target: Bit }) => void>(); dataset: Record<string, string> = {}; hidden = false; scrollTop = 0; title = "";
  classList = { toggle() {} };
  constructor(readonly tag: string) {}
  get id() { return this.attrs.get("id") ?? ""; }
  get all(): Bit[] { return this.kids.flatMap(k => typeof k === "string" ? [] : [k, ...k.all]); }
  get shown(): boolean { return !this.hidden && (!this.parent || this.parent.shown); }
  get textContent(): string { return this.kids.map(k => typeof k === "string" ? k : k.textContent).join(" "); } set textContent(t: string) { this.kids = [t]; }
  get isConnected(): boolean { return this === page || !!this.parent?.isConnected; }
  setAttribute(k: string, v: string) { this.attrs.set(k, v); }
  toggleAttribute(k: string, v: boolean) { if (v) this.attrs.set(k, ""); else this.attrs.delete(k); }
  addEventListener(k: string, f: (e: { target: Bit }) => void) { this.on.set(k, f); }
  append(...kids: (Bit | string)[]) { for (const k of kids) if (typeof k !== "string") k.parent = this; this.kids.push(...kids); }
  replaceChildren(...kids: (Bit | string)[]) { for (const k of this.kids) if (typeof k !== "string") k.parent = null; this.kids = []; this.append(...kids); }
  contains(o: Bit) { return o === this || this.all.includes(o); }
  focus() {}
}

type Api = "standard" | "webkit" | "none";
const NAMES = ["document", "HTMLElement", "matchMedia"] as const, had = NAMES.map(k => [k, Object.getOwnPropertyDescriptor(globalThis, k)] as const), nav = ["standalone", "userAgent"].map(k => [k, Object.getOwnPropertyDescriptor(navigator, k)] as const);
const settle = () => new Promise(done => setTimeout(done, 0));
const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X) AppleWebKit/605.1.15 Version/26.0 Mobile/15E148 Safari/604.1", ANDROID = "Mozilla/5.0 (Linux; Android 16; Pixel 10) AppleWebKit/537.36 Chrome/143.0.0.0 Mobile Safari/537.36";

function browser({ api = "standard" as Api, installed = "", denies = false, agent = ANDROID } = {}) {
  const state = { installed, denies, asked: [] as unknown[], left: 0, queries: [] as { matches: boolean; onchange: (() => void) | null }[] };
  const heard = new Map<string, Set<() => void>>(), slots = new Map<string, (() => void) | null>();
  const prefix = api === "webkit" ? "webkit" : "", elementKey = prefix ? "webkitFullscreenElement" : "fullscreenElement";
  const fire = (event: string) => { slots.get(`on${prefix}${event}`)?.(); heard.get(prefix + event)?.forEach(f => f()); };
  const doc: Record<string, unknown> = {
    createElement: (t: string) => new Bit(t), getElementById: (id: string) => page.all.find(e => e.id === id) ?? null, activeElement: null,
    addEventListener: (k: string, f: () => void) => { heard.set(k, (heard.get(k) ?? new Set()).add(f)); },
  };
  for (const k of ["fullscreenchange", "fullscreenerror"].flatMap(k => [`on${k}`, `onwebkit${k}`])) Object.defineProperty(doc, k, { set: (f: (() => void) | null) => { slots.set(k, f); } });
  const put = (on: boolean) => { doc[elementKey] = on ? doc.documentElement : null; fire("fullscreenchange"); };
  const enter = (options?: unknown) => { state.asked.push(options); if (state.denies) { fire("fullscreenerror"); return prefix ? undefined : Promise.reject(new TypeError("denied")); } put(true); return prefix ? undefined : Promise.resolve(); };
  const exit = () => { state.left++; put(false); return prefix ? undefined : Promise.resolve(); };
  doc.documentElement = api === "none" ? {} : { [prefix ? "webkitRequestFullscreen" : "requestFullscreen"]: enter };
  if (api !== "none") Object.assign(doc, { [elementKey]: null, [prefix ? "webkitFullscreenEnabled" : "fullscreenEnabled"]: true, [prefix ? "webkitExitFullscreen" : "exitFullscreen"]: exit });
  Object.assign(globalThis, { HTMLElement: Bit, document: doc, matchMedia: (q: string) => { const m = { get matches() { return !!state.installed && q.includes(`display-mode: ${state.installed}`); }, onchange: null }; state.queries.push(m); return m; } });
  Object.defineProperty(navigator, "userAgent", { configurable: true, value: agent });
  return { state, systemExit: () => put(false), listeners: () => [...heard.values()].reduce((n, s) => n + s.size, 0) + state.queries.filter(q => q.onchange).length, display: (mode: string) => { state.installed = mode; for (const q of state.queries) q.onchange?.(); } };
}
beforeEach(() => { page = new Bit("body"); });
afterEach(() => {
  for (const [k, d] of had) if (d) Object.defineProperty(globalThis, k, d); else Reflect.deleteProperty(globalThis, k);
  for (const [k, d] of nav) if (d) Object.defineProperty(navigator, k, d); else Reflect.deleteProperty(navigator, k);
});

const bit = () => new Bit("div") as unknown as HTMLElement, find = (id: string) => page.all.find(e => e.id === id && e.shown);
const press = async (id: string) => { const b = find(id); if (!b) throw Error(`no #${id}`); b.on.get("click")!({ target: b }); await settle(); };
const label = () => find("fullscreen")?.textContent ?? null, words = () => page.all.filter(e => e.parent?.attrs.get("class") === "fullscreen" && e.tag === "p" && e.shown).map(e => e.textContent).join();
const phone: Device = { coarse: true, touch: true, pads: 0 }, desktop: Device = { coarse: false, touch: false, pads: 0 };
const common = (device: Device) => ({ chart() {}, journals: bit, map: bit(), volume() {}, radio() {}, changed() {}, kinds: () => ["touch" as const], device: () => device });
function lobby(device = phone) { page.append(menu(restore(null).settings, { ...common(device), play() {}, rider() {}, track() {}, click() {} }) as unknown as Bit); }
async function settings(device = phone) { lobby(device); await press("lobby-settings"); }
function pause(device = phone) { page.append(pauseSheet(restore(null).settings, { ...common(device), resume() {}, restart: null, end: null, menu() {} }) as unknown as Bit); }

for (const api of ["standard", "webkit"] as const) test(`the ${api} methods open fullscreen with one tap and close it with the next`, async () => {
  const b = browser({ api }); await settings(); expect(b.state.asked).toEqual([]); expect(label()).toBe("Play fullscreen");
  await press("fullscreen"); expect(label()).toBe("Exit fullscreen"); expect(b.state.asked).toEqual([api === "standard" ? { navigationUI: "hide" } : undefined]);
  await press("fullscreen"); expect(label()).toBe("Play fullscreen"); expect(b.state.left).toBe(1); expect(words()).toBe("");
});

test("only Settings and the pause sheet hold the control, and a desktop never does", async () => {
  browser(); lobby(); expect(label()).toBeNull(); await press("lobby-settings"); expect(label()).toBe("Play fullscreen");
  page = new Bit("body"); pause(); expect(label()).toBe("Play fullscreen");
  page = new Bit("body"); await settings(desktop); pause(desktop); expect(label()).toBeNull(); expect(words()).toBe("");
});

test("the label follows the system when it closes fullscreen, however often the page was drawn", async () => {
  const b = browser(); await settings(); await press("fullscreen"); const before = b.listeners();
  for (let i = 0; i < 20; i++) riderRenamed();
  expect(b.listeners()).toBe(before); expect(label()).toBe("Exit fullscreen");
  b.systemExit(); expect(label()).toBe("Play fullscreen");
});

for (const api of ["standard", "webkit"] as const) test(`a refused ${api} request says so, and the next tap can still work`, async () => {
  const b = browser({ api, denies: true }); pause(); await press("fullscreen");
  expect(label()).toBe("Play fullscreen"); expect(words()).toContain("did not open"); expect(words()).toContain("Install app");
  b.state.denies = false; await press("fullscreen"); expect(label()).toBe("Exit fullscreen"); expect(words()).toBe("");
});

test("a tap that the system beat to closing fullscreen is no refusal", async () => {
  const b = browser(); await settings(); await press("fullscreen");
  Object.assign(document, { exitFullscreen: () => { b.systemExit(); return Promise.reject(new TypeError("not in fullscreen")); } });
  await press("fullscreen"); expect(label()).toBe("Play fullscreen"); expect(words()).toBe("");
});

test("without fullscreen an iPhone and an Android phone each get their own way to install", async () => {
  browser({ api: "none", agent: IPHONE }); await settings(); expect(label()).toBeNull();
  expect(words()).toMatch(/Safari.*Share.*Add to Home Screen.*Open as Web App.*if shown.*Add.*icon/); expect(words()).not.toContain("Install app");
  page = new Bit("body"); browser({ api: "none" }); pause(); expect(label()).toBeNull();
  expect(words()).toContain("Install app"); expect(words()).not.toContain("Safari");
});

test("an iPhone that can open fullscreen gets the button", async () => { browser({ agent: IPHONE }); await settings(); expect(label()).toBe("Play fullscreen"); expect(words()).toBe(""); });

test("an installed game shows neither a button nor a way to install", async () => {
  for (const installed of ["standalone", "fullscreen"]) for (const api of ["standard", "none"] as const) { page = new Bit("body"); browser({ api, installed }); await settings(); pause(); expect(label()).toBeNull(); expect(words()).toBe(""); }
  page = new Bit("body"); browser({ api: "none", agent: IPHONE }); Object.defineProperty(navigator, "standalone", { configurable: true, value: true }); await settings(); expect(words()).toBe("");
});

test("the button comes back when the display mode settles after fullscreen closes", async () => {
  const b = browser(); await settings(); await press("fullscreen"); b.state.installed = "fullscreen"; riderRenamed(); expect(label()).toBe("Exit fullscreen");
  b.systemExit(); b.display(""); expect(label()).toBe("Play fullscreen");
});
