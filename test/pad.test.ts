import { expect, test } from "bun:test";
import { Controls, HELP } from "../src/input";
import { keyNames } from "../src/school";
import { makeSled, strain } from "../src/sim";

/** A controller with nothing pressed, and everybody's hands on it. */
function hands() {
  const buttons = Array.from({ length: 18 }, () => ({ value: 0, pressed: false })), pad = { index: 0, id: "DualSense", connected: true, mapping: "standard", axes: [0, 0, 0, 0], buttons };
  Object.assign(globalThis, { window: { addEventListener() {} } }); Object.defineProperty(navigator, "getGamepads", { configurable: true, value: () => [pad] });
  const c = new Controls(); c.kinds = ["pad"]; c.playing = true; return { c, press: (...on: number[]) => buttons.forEach((b, i) => { b.value = on.includes(i) ? 1 : 0; }) };
}
test("R1 and R2 together call for help: at once on foot, after half a second on a sled that stands, never at speed", () => {
  const { c, press } = hands(), dt = 0.1, run = (n: number, foot: boolean, wait?: number) => Array.from({ length: n }, () => c.read(0, dt, foot ? "foot" : "ride", false, wait));
  press(5, 7); expect(run(5, true).filter(h => h.reset).length).toBe(1); press(); run(1, true);
  press(5); expect(run(2, true).some(h => h.reset || h.boost)).toBe(false); press(1); expect(run(1, true)[0].boost).toBe(true); press(); run(1, true);
  press(5, 7); const still = run(8, false, 0.5); expect(still.map(h => h.reset).indexOf(true)).toBeGreaterThanOrEqual(4); expect(still.filter(h => h.reset).length).toBe(1); expect(still.some(h => h.throttle > 0 || h.drift)).toBe(false); press(); run(1, false);
  press(5, 7); const fast = run(20, false); expect(fast.some(h => h.reset)).toBe(false); expect(fast.every(h => h.throttle === 1 && h.drift)).toBe(true);
  press(8); expect(run(1, false)[0].reset).toBe(false);
});
test("each map button opens and closes once per press even while paused", () => {
  const { c, press } = hands(); let toggles = 0;
  c.onMap = () => { toggles++; c.playing = !c.playing; };
  for (const k of [8, 16, 17]) {
    press(k); c.pollStart(); c.pollStart(); expect(c.playing).toBe(false);
    press(); c.pollStart(); press(k); c.pollStart(); expect(c.playing).toBe(true);
    press(); c.pollStart();
  }
  expect(toggles).toBe(6);
});
test("the map row names the buttons that open it on each controller", () => {
  const cell = HELP.find(r => r[0] === "The whole map")![3];
  expect(cell.match(/\[[^\]]+\]/g)).toEqual(["[Touchpad]", "[PS]", "[Create]", "[View]"]);
});
test("a sled that slows down in a slide is not towed at once", () => { const { c, press } = hands(); press(5, 7); for (let i = 0; i < 20; i++) c.read(0, 0.1); expect(c.read(0, 0.1, "ride", false, 0.5).reset).toBe(false); });
test("every button is named in brackets, so it can be drawn", () => {
  for (const kind of ["pad", "keys"] as const) for (const n of [keyNames(0, kind), keyNames(1, kind), keyNames(0, kind, true)]) for (const v of Object.values(n)) expect(v).toMatch(/\[[^\]]+\]/);
  for (const [what, ...cells] of HELP) for (const c of cells.slice(0, 3)) if (c !== "–") expect(`${what}: ${c}`).toMatch(/\[[^\]]+\]/);
});
test("only overdrive shakes the controller between impacts, and a crash goes first", () => {
  const s = makeSled(0, { human: 0 }), at = (o: Partial<typeof s>) => strain({ ...s, ...o }); expect(at({})).toBe(0); expect(at({ mode: 1, charge: 0.8 })).toBe(0); expect(at({ charge: 0.02 })).toBe(0); expect(at({ mode: 1, charge: 0.05 })).toBe(0);
  const over = at({ mode: 2, charge: 0 }); expect(over).toBeGreaterThan(0); expect(at({ mode: 2, heat: 0.9 })).toBeGreaterThan(over); expect(at({ mode: 2, dead: 1 }) + at({ mode: 2, parked: true })).toBe(0);
  const { c } = hands(), felt: number[] = [], pad = navigator.getGamepads()[0]!; Object.assign(pad, { vibrationActuator: { playEffect: (_: string, e: { strongMagnitude: number }) => { felt.push(e.strongMagnitude); return Promise.resolve("complete"); } } });
  c.hum(0, 0); expect(felt).toEqual([]); c.hum(0, 0.6); expect(felt).toEqual([0.3]); c.hum(0, 0.6); expect(felt.length).toBe(1); c.rumble(0, 1, 1, 500); c.hum(0, 1); expect(felt).toEqual([0.3, 1]);
});
test("Up from Race lands on the 500 mph checkbox, Cross ticks it and Down goes back", () => {
  type Box = [x: number, y: number, width: number, height: number];
  const { c, press } = hands(); c.playing = false; let focus: Item | null = null;
  const rect = ([x, y, width, height]: Box) => ({ x, y, width, height });
  class Item {
    type = "checkbox"; clicks = 0;
    constructor(readonly box: Box, readonly row?: Box) {}
    getClientRects() { return [this.box]; }
    getBoundingClientRect() { return rect(this.box); }
    closest() { return this.row ? { getBoundingClientRect: () => rect(this.row!) } : null; }
    focus() { focus = this; }
    click() { this.clicks++; }
  }
  const track = new Item([420, 100, 200, 50]), fast = new Item([40, 180, 24, 24], [40, 170, 900, 44]), race = new Item([40, 230, 900, 70]), items = [track, fast, race];
  const root = { contains: () => true, querySelectorAll: () => items, querySelector: (q: string) => q === "button.main" ? race : null }, was = Object.getOwnPropertyDescriptors(globalThis);
  const page = { body: { classList: { add() {}, toggle() {} } }, querySelectorAll: () => [], getElementById: () => root, get activeElement() { return focus; } };
  Object.assign(globalThis, { document: page, HTMLElement: Item, HTMLInputElement: class {} });
  try {
    const buttons: readonly { pressed: boolean }[] = navigator.getGamepads()[0]!.buttons, tap = (k: number) => { press(k); Object.assign(buttons[k], { pressed: true }); c.menus(0.1); press(); Object.assign(buttons[k], { pressed: false }); c.menus(0.1); return focus; };
    for (let k = 0; k < 6; k++) c.menus(0.1);
    expect(tap(12)).toBe(race); expect(tap(12)).toBe(fast); tap(0); expect(fast.clicks).toBe(1); expect(tap(13)).toBe(race);
    tap(12); expect(tap(12)).toBe(track); expect(tap(13)).toBe(fast);
  } finally { for (const k of ["document", "HTMLElement", "HTMLInputElement"]) if (was[k as keyof typeof was]) Object.defineProperty(globalThis, k, was[k as keyof typeof was]); else Reflect.deleteProperty(globalThis, k); }
});
