import { afterEach, beforeEach, expect, spyOn, test } from "bun:test";
import { type Choice, Controls } from "../src/input";
import { connectTouchpad } from "../src/touchpad";

const A = "f20e08b1-3c33-43a2-9985-1172f950fccf", B = "6471413A-A44C-4800-943D-C418CF72BCFB", C = "0d5f1a52-6a5e-4b0e-8f39-6f0f3b1c2d4e", L3 = 10, PS = 16, TOUCH = 17;
const SAFARI = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15";
const NAMES = ["window", "document", "location", "matchMedia", "EventSource"], had = Object.getOwnPropertyDescriptors(globalThis), nav = ["getGamepads", "maxTouchPoints", "userAgent"].map(k => [k, Object.getOwnPropertyDescriptor(navigator, k)] as const);
let heard: Record<string, ((e: unknown) => void)[]> = {}, streams: Stream[] = [], now = 0, focused = true, clock = spyOn(performance, "now");
class Stream {
  onopen: (() => void) | null = null; onmessage: ((e: { data: string; lastEventId: string }) => void) | null = null; closed = false;
  constructor(readonly path: string) { streams.push(this); }
  close() { this.closed = true; }
}
const fire = (k: string) => { for (const f of heard[k] ?? []) f({}); };
beforeEach(() => {
  heard = {}; streams = []; now = 1000; focused = true; clock = spyOn(performance, "now").mockImplementation(() => now);
  const addEventListener = (k: string, f: (e: unknown) => void) => { (heard[k] ??= []).push(f); };
  Object.assign(globalThis, { window: { addEventListener }, matchMedia: () => ({ matches: false }), EventSource: Stream, document: { addEventListener, hidden: false, hasFocus: () => focused, activeElement: null, querySelectorAll: () => [], body: { classList: { add() {}, remove() {}, toggle() {} } } } });
});
afterEach(() => {
  clock.mockRestore();
  for (const k of NAMES) { const d = Reflect.get(had, k) as PropertyDescriptor | undefined; if (d) Object.defineProperty(globalThis, k, d); else Reflect.deleteProperty(globalThis, k); }
  for (const [k, d] of nav) if (d) Object.defineProperty(navigator, k, d); else Reflect.deleteProperty(navigator, k);
});

function game(count: number, { players = 2, want = [null, null] as Choice, agent = SAFARI, origin = "http://localhost:8791", playing = true } = {}) {
  const make = (index: number) => ({ index, id: "DualSense", connected: true, mapping: "standard", axes: [0, 0, 0, 0], buttons: Array.from({ length: 18 }, () => ({ value: 0, pressed: false })) });
  const pads: (ReturnType<typeof make> | null)[] = Array.from({ length: count }, (_, i) => make(i));
  for (const [k, value] of [["getGamepads", () => pads], ["maxTouchPoints", 0], ["userAgent", agent]] as const) Object.defineProperty(navigator, k, { configurable: true, value });
  Object.defineProperty(globalThis, "location", { configurable: true, value: { origin } });
  const c = new Controls(), up = new Set<number>(), log = { shared: 0, hints: 0 }; c.want = want; c.playing = playing;
  const open = (i?: number) => { if (i === undefined) log.shared++; else if (!up.delete(i)) up.add(i); };
  c.onMap = open; connectTouchpad({ controls: c, split: () => players === 2 && c.playing, open, hint: () => { log.hints++; } });
  const frame = (ms = 16) => { now += ms; c.plan(players); c.pollStart(); }; frame();
  const press = (pad: number, k: number, on = true) => { const b = pads[pad]!.buttons[k]; b.pressed = on; b.value = +on; frame(); };
  const native = (id: string) => streams.at(-1)!.onmessage!({ data: "map", lastEventId: id });
  const wait = () => frame(400), click = (id: string) => { native(id); wait(); };
  const link = (pad: number, token: string, tail = "") => { press(pad, L3); native(`${token}.1${tail}`); press(pad, L3, false); wait(); };
  return { c, log, press, native, click, link, wait, frame, open: () => [...up].sort(), pull: (i: number) => { pads[i] = null; frame(); }, put: (i: number) => { pads[i] = make(i); frame(); } };
}

for (const tail of ["", ".multi"]) for (const [order, first, second] of [["the same", A, B], ["the opposite", B, A]] as const) test(`with ${order} order on the Mac and in the browser, each touchpad works only its rider's panel${tail && ", and the Mac counts two"}`, () => {
  const g = game(2), one = `${first}.0${tail}`, two = `${second}.0${tail}`;
  g.click(two); g.click(one); expect(g.open()).toEqual([]); expect(g.log.hints).toBe(2);
  g.link(1, second, tail); expect(g.open()).toEqual([1]); g.click(one); expect(g.open()).toEqual([1]); expect(g.log.hints).toBe(3);
  g.link(0, first, tail); expect(g.open()).toEqual([0, 1]);
  g.click(two); expect(g.open()).toEqual([0]); g.click(two); expect(g.open()).toEqual([0, 1]); g.click(one); expect(g.open()).toEqual([1]);
  g.native(one); g.native(two); expect(g.open()).toEqual([0]); expect(g.log).toEqual({ shared: 0, hints: 3 });
});
test("a click that could be either rider's opens nothing and shows the hint", () => {
  const g = game(2), ask = (id: string) => { const was = g.log.hints, open = g.open(); g.click(id); expect(g.open()).toEqual(open); expect(g.log.hints).toBe(was + 1); };
  for (const id of ["", "1", `${A}`, `${A}.2`, `${A}.1`, `x${A}.0`, `${A}.0 `]) ask(id);
  g.press(0, L3); g.press(1, L3); g.wait(); ask(`${A}.1`); g.press(0, L3, false); g.press(1, L3, false); ask(`${A}.0`);
  g.link(0, A); for (const id of [`x${A}.0`, `${A}.01`, `${A}.0 `, A]) ask(id);
});
test("a third controller cannot borrow a rider's L3, and gets no panel", () => {
  const g = game(3); g.press(2, L3); g.click(`${C}.1`); g.press(0, L3); g.click(`${C}.1`); g.press(0, L3, false); g.press(2, L3, false);
  expect(g.log.hints).toBe(2); expect(g.open()).toEqual([]); g.click(`${C}.0`); expect(g.open()).toEqual([]); g.press(2, TOUCH); expect(g.open()).toEqual([]);
});
test("a controller without a rider cannot link early and open a map after joining", () => {
  const g = game(2, { want: ["pad", "keys"] });
  g.link(1, B, ".multi"); expect(g.open()).toEqual([]);
  g.c.want = ["pad", "pad"]; g.wait();
  g.click(`${B}.0.multi`); expect(g.open()).toEqual([]);
  g.link(1, B, ".multi"); expect(g.open()).toEqual([1]);
});
test("two controllers claiming one rider lose their links until each has been shown again", () => {
  const g = game(2); g.link(0, A); g.link(0, B); expect(g.open()).toEqual([0]); expect(g.log.hints).toBe(1);
  g.click(`${A}.0`); g.click(`${B}.0`); expect(g.open()).toEqual([0]); expect(g.log.hints).toBe(3);
  g.link(1, B); g.link(0, A); g.click(`${B}.0`); expect(g.open()).toEqual([]);
  g.link(1, A); expect(g.open()).toEqual([]); g.click(`${A}.0`); g.click(`${B}.0`); expect(g.open()).toEqual([]); expect(g.log.hints).toBe(6);
});
test("only the click that links toggles the panel, and every later click does, with L3 held or just let go", () => {
  const g = game(2); g.press(1, L3); g.wait(); expect(g.open()).toEqual([]); g.click(`${B}.1`); expect(g.open()).toEqual([1]); g.click(`${B}.1`); expect(g.open()).toEqual([]);
  g.press(1, L3, false); g.click(`${B}.1`); expect(g.open()).toEqual([1]); g.press(1, L3); g.press(1, L3, false); g.wait(); expect(g.open()).toEqual([1]); g.click(`${B}.0`); expect(g.open()).toEqual([]); expect(g.log.hints).toBe(0);
});
test("with L3 held on both controllers a linked click works, and a new one links nothing", () => {
  for (const l3 of [0, 1]) {
    const g = game(2); g.link(0, A, ".multi"); g.press(0, L3); g.press(1, L3); g.wait(); expect(g.open()).toEqual([0]);
    g.click(`${B}.${l3}.multi`); expect(g.open()).toEqual([0]); expect(g.log.hints).toBe(1); g.click(`${A}.${l3}.multi`); expect(g.open()).toEqual([]);
    g.press(0, L3, false); g.press(1, L3, false); g.click(`${B}.0.multi`); expect(g.open()).toEqual([]); expect(g.log.hints).toBe(2);
  }
  const solo = game(2, { players: 1 }); solo.press(0, L3); solo.press(1, L3); solo.click(`${A}.0.multi`); expect(solo.log).toEqual({ shared: 1, hints: 0 });
});
test("a link that L3 contradicts opens nobody's panel and is dropped", () => {
  for (const other of [1, 2]) {
    const g = game(3); g.link(0, A); g.press(other, L3); g.click(`${A}.1`); expect(g.open()).toEqual([0]); g.press(other, L3, false); g.click(`${A}.0`); expect(g.open()).toEqual([0]); expect(g.log.hints).toBe(2);
  }
});
test("the only controller opens its rider's panel even if L3 is let go before the click arrives", () => {
  const g = game(1); g.click(`${A}.1`); expect(g.open()).toEqual([1]); g.click(`${A}.0`); expect(g.open()).toEqual([]); expect(g.log.hints).toBe(0);
});
test("without the helper the touchpad and the PS button work each rider's own panel, and L3 none", () => {
  const g = game(3, { agent: SAFARI.replace("Version/26.0", "Chrome/140.0") }); expect(streams).toEqual([]);
  for (const k of [TOUCH, PS]) for (const i of [0, 1]) { g.press(i, L3); g.press(i, k); g.wait(); expect(g.open()).toEqual([i]); g.press(i, L3, false); g.press(i, k, false); g.press(2, k); g.press(2, k, false); expect(g.open()).toEqual([i]); g.press(i, k); g.press(i, k, false); expect(g.open()).toEqual([]); }
});
test("one press reported by the page and the helper counts once, and the other rider's still counts", () => {
  const g = game(2); g.link(0, A); g.link(1, B); g.click(`${A}.0`); g.click(`${B}.0`); expect(g.open()).toEqual([]);
  g.press(0, TOUCH); g.native(`${A}.0`); g.native(`${B}.0`); g.press(0, TOUCH, false); g.wait(); expect(g.open()).toEqual([0, 1]);
  g.native(`${B}.0`); g.press(1, TOUCH); g.press(1, TOUCH, false); g.wait(); expect(g.open()).toEqual([0]);
});
test("linking counts once when the page reports the touchpad too, before or after the helper", () => {
  for (const early of [true, false]) {
    const g = game(2); g.press(0, L3); g.wait(); if (early) g.press(0, TOUCH); g.native(`${A}.1`); if (!early) g.press(0, TOUCH);
    g.wait(); g.wait(); expect(g.open()).toEqual([0]); g.press(0, TOUCH, false); g.press(0, L3, false); g.wait(); expect(g.open()).toEqual([0]); g.press(0, TOUCH); g.press(0, TOUCH, false); expect(g.open()).toEqual([]);
  }
});
test("L3 and a reported touchpad in the same frame open the panel once", () => {
  const g = game(2), b = navigator.getGamepads()[0]!.buttons; Object.assign(b[L3], { pressed: true }); g.press(0, TOUCH); g.native(`${A}.1`); expect(g.open()).toEqual([0]);
});
test("links end with a controller change, a new stream and a lost focus", () => {
  const g = game(2), gone = () => { g.click(`${A}.0`); expect(g.open()).toEqual([]); g.link(0, A); g.click(`${A}.0`); expect(g.open()).toEqual([]); };
  g.link(0, A); g.click(`${A}.0`); const at = g.log.hints;
  g.pull(0); fire("gamepaddisconnected"); g.put(0); fire("gamepadconnected"); gone(); expect(g.log.hints).toBe(at + 1);
  streams[0].onopen!(); gone(); expect(g.log.hints).toBe(at + 2);
  focused = false; fire("blur"); expect(streams[0].closed).toBe(true); g.native(`${A}.0`); expect(g.log.hints).toBe(at + 2); focused = true; fire("focus"); expect(streams.length).toBe(2); gone(); expect(g.log.hints).toBe(at + 3);
});
test("a link follows its controller when the riders swap", () => {
  const g = game(1, { want: ["pad", "keys"] }); g.link(0, A); g.click(`${A}.0`); expect(g.open()).toEqual([]);
  g.c.want = ["keys", "pad"]; g.wait(); g.click(`${A}.0`); expect(g.open()).toEqual([1]);
});
test("one controller beside the keyboard needs no link, until a second one speaks up", () => {
  for (const [want, rider] of [[[null, null], 1], [["pad", "keys"], 0]] as [Choice, number][]) {
    const g = game(1, { want }); g.click(`${A}.0`); expect(g.open()).toEqual([rider]); g.click(`${A}.0`); g.click(""); expect(g.open()).toEqual([rider]); expect(g.log.hints).toBe(0);
    g.click(`${B}.0`); g.click(`${A}.0`); expect(g.open()).toEqual([rider]); expect(g.log.hints).toBe(2);
  }
  const keys = game(1, { want: ["keys", "keys"] }); keys.click(`${A}.0`); expect(keys.open()).toEqual([]); expect(keys.log).toEqual({ shared: 0, hints: 0 });
});
test("a controller that only the Mac sees never opens the panel of the one in the browser", () => {
  for (const [pads, want, rider] of [[1, [null, null], 1], [1, ["pad", "keys"], 0], [2, ["pad", "keys"], 0]] as [number, Choice, number][]) {
    const g = game(pads, { want }); g.click(`${B}.0.multi`); expect(g.open()).toEqual([]); g.click(`${B}.1.multi`); g.click(`${A}.0.multi`); expect(g.open()).toEqual([]); expect(g.log.hints).toBe(3);
    g.link(0, A, ".multi"); expect(g.open()).toEqual([rider]); g.click(`${B}.0.multi`); g.click(`${B}.1.multi`); expect(g.open()).toEqual([rider]); expect(g.log.hints).toBe(5);
    g.click(`${A}.0.multi`); expect(g.open()).toEqual([]); g.click(`${A}.0.multi`); expect(g.open()).toEqual([rider]);
  }
});
test("a broken name is not taken for the only controller", () => {
  const g = game(1); let hints = 0;
  for (const id of ["1", A, `x${A}.0`, `${A}.2`, `${A}.01`, `${A}.0 `, `${A}.0.`, `${A}.0.multi `, `${A}.0.multiple`, `${A}.multi`, ".multi"]) { g.click(id); expect(g.open()).toEqual([]); expect(g.log.hints).toBe(++hints); }
  g.click(`${A}.0`); expect(g.open()).toEqual([1]);
});
test("alone or paused every click is the shared map, once per press", () => {
  for (const [pads, o] of [[1, { players: 1 }], [2, { playing: false }]] as const) {
    const g = game(pads, o);
    g.click(`${A}.0`); g.click(`${B}.1.multi`); g.click(""); expect(g.log).toEqual({ shared: 3, hints: 0 });
    g.press(0, TOUCH); g.native(`${A}.0`); g.press(0, TOUCH, false); expect(g.log.shared).toBe(4); expect(g.open()).toEqual([]);
  }
});
test("only Safari on this Mac's own game listens to the helper", () => {
  game(2, { agent: SAFARI.replace("Version/26.0", "Chrome/140.0") }); game(2, { origin: "https://cabin-racer.vercel.app" }); game(2, { origin: "http://localhost:8792" }); expect(streams).toEqual([]);
  const g = game(2, { origin: "http://127.0.0.1:8791" }); expect(streams.map(s => s.path)).toEqual(["/controller/map"]); g.press(1, TOUCH); expect(g.open()).toEqual([1]);
});
