import { afterEach, beforeEach, expect, spyOn, test } from "bun:test";
import { Triple } from "../src/flight";
import { Controls } from "../src/input";
import { Touch } from "../src/touch";

const saved = (["window", "document", "Element"] as const).map(k => [globalThis, k, Object.getOwnPropertyDescriptor(globalThis, k)] as const), pads = Object.getOwnPropertyDescriptor(navigator, "getGamepads");
const put = (on: object, k: string, value: unknown) => Object.defineProperty(on, k, { configurable: true, writable: true, value });
const back = (on: object, k: string, d?: PropertyDescriptor) => { if (d) Object.defineProperty(on, k, d); else Reflect.deleteProperty(on, k); };
afterEach(() => { for (const [on, k, d] of saved) back(on, k, d); back(navigator, "getGamepads", pads); });

class Node { attrs: Record<string, string> = {}; setAttribute(k: string, v: string) { this.attrs[k] = v; } removeAttribute(k: string) { delete this.attrs[k]; } hidden = false; innerHTML = ""; textContent = ""; style = { transform: "" }; classList = { toggle() {} }; firstElementChild = this as Node; private parts = new Map<string, Node>(); querySelector(q: string) { const n = this.parts.get(q) ?? new Node(); this.parts.set(q, n); return n; } contains(n: unknown) { return n === this; } closest() { return null; } }
type Kind = "touchstart" | "touchmove" | "touchend" | "touchcancel";
type Mode = "ride" | "foot" | "skis" | "fly" | "groomer";
let on: Map<string, (e: unknown) => void>, axis: number;
beforeEach(() => {
  on = new Map(); axis = 0; put(globalThis, "Element", Node); put(globalThis, "window", { addEventListener() {} });
  put(globalThis, "document", { createElement: () => new Node(), addEventListener: (k: string, f: (e: unknown) => void) => { on.set(k, f); }, elementFromPoint: (x: number) => x >= 800 ? { id: "t-drift" } : x >= 600 ? { id: "t-go" } : null });
  put(navigator, "getGamepads", () => [{ index: 0, id: "DualSense", connected: true, mapping: "standard", axes: [axis, 0, 0, 0], buttons: Array.from({ length: 18 }, () => ({ value: 0, pressed: false })) }]);
});

function phone(mode: Mode = "ride") {
  const touch = new Touch(), c = new Controls(), down = new Map<number, number>(); c.touch = touch; c.kinds = ["touch"]; c.playing = true; let now = mode;
  const show = (to: Mode, visible = true) => { now = to; touch.show(visible, to === "foot" || to === "skis", null, to === "skis" ? true : null, null, to === "fly", to === "groomer"); };
  const thumb = (id: number, x: number) => ({ identifier: id, clientX: x, clientY: 300, target: touch.root }), send = (type: Kind, id: number, x: number) => on.get(type)!({ type, cancelable: false, target: touch.root, touches: [...down].map(([i, x]) => thumb(i, x)), changedTouches: [thumb(id, x)] });
  const press = (x: number, id = 1) => { down.set(id, x); send("touchstart", id, x); }, move = (x: number, id = 1) => { down.set(id, x); send("touchmove", id, x); }, lift = (id = 1, type: Kind = "touchend") => { const x = down.get(id)!; down.delete(id); send(type, id, x); };
  const read = () => c.read(0, 1 / 60, now === "fly" ? "fly" : now === "foot" || now === "skis" ? "foot" : "ride"), knob = () => parseFloat((touch.root as unknown as Node).querySelector("#knob").style.transform.slice("translate(".length));
  show(mode); return { c, show, press, move, lift, read, steer: () => read().steer, knob };
}
const FROM = 150;

test("a resting thumb is dead centre, and steering grows gently from there to full at 64 pixels, the same both ways", () => {
  const p = phone(); p.press(FROM); expect(p.steer()).toBe(0);
  for (const px of [1, 3]) for (const side of [-1, 1]) { p.move(FROM + side * px); expect(p.steer()).toBe(0); }
  for (const [px, want] of [[4, 0.0093], [9.1, 0.0604], [18.25, 0.1675], [33.5, 0.39], [48.75, 0.6675], [64, 1]]) for (const side of [-1, 1]) {
    p.move(FROM + side * px); expect(p.steer(), `${side * px}`).toBeCloseTo(side * want, 4); expect(p.knob()).toBeCloseTo(side * want * 42, 2);
  }
});
test("a small move counts at once, and holding still changes nothing", () => {
  const p = phone(); p.press(FROM); let was = 0;
  for (let px = 4; px <= 64; px++) { p.move(FROM + px); const now = p.steer(); expect(now).toBeGreaterThan(was); expect(now - was).toBeLessThan(0.025); expect([p.steer(), p.steer()]).toEqual([now, now]); was = now; }
});
test.each([-1, 1])("side %i: going past full never moves the centre", side => {
  const p = phone(); p.press(FROM + 50); const at = (px: number) => { p.move(FROM + 50 + side * px); return p.steer(); };
  expect(at(190)).toBe(side); expect(at(64)).toBe(side); expect(at(33.5)).toBeCloseTo(side * 0.39, 4); expect(at(0)).toBe(0); expect(at(-33.5)).toBeCloseTo(side * -0.39, 4);
});
test("a thumb that lands near the left edge still gets full left, and the right side is as always", () => {
  for (const from of [10, 20, 40, 69]) { const p = phone(); p.press(from); p.move(from - 3); expect(p.steer()).toBe(0); p.move(2); expect(p.steer(), `${from}`).toBe(-1); p.move(from + 33.5); expect(p.steer()).toBeCloseTo(0.39, 4); p.move(from + 64); expect(p.steer()).toBe(1); }
  const p = phone(); p.press(70); p.move(36.5); expect(p.steer()).toBeCloseTo(-0.39, 4); p.move(6); expect(p.steer()).toBe(-1);
});
test("Go and the left thumb do not disturb each other", () => {
  let now = 0; const clock = spyOn(performance, "now").mockImplementation(() => now); try {
  const p = phone(); p.press(FROM); p.move(FROM + 33.5); p.press(700, 2); let h = p.read(); expect(h.throttle).toBe(1); expect(h.steer).toBeCloseTo(0.39, 4);
  p.move(FROM - 64); h = p.read(); expect(h.throttle).toBe(1); expect(h.steer).toBe(-1);
  p.lift(); h = p.read(); expect(h.throttle).toBe(1); expect(h.steer).toBe(0);
  p.press(FROM); p.move(FROM + 33.5); p.lift(2); now = 200; h = p.read(); expect(h.throttle).toBe(0); expect(h.steer).toBeCloseTo(0.39, 4);
  } finally { clock.mockRestore(); }
});
test("letting go, a cancelled touch, clear and coming back all give exactly nothing", () => {
  const p = phone(), hard = () => { p.press(FROM); p.move(FROM + 64); expect(p.steer()).toBe(1); };
  hard(); p.lift(); expect(p.steer()).toBe(0); hard(); p.lift(1, "touchcancel"); expect(p.steer()).toBe(0);
  hard(); p.c.clear(); expect(p.steer()).toBe(0); p.move(FROM + 50); expect(p.steer()).toBe(0); p.lift();
  hard(); p.show("ride", false); p.show("ride"); expect(p.steer()).toBe(0); p.lift();
  p.press(FROM + 40); expect(p.steer()).toBe(0); p.move(FROM + 73.5); expect(p.steer()).toBeCloseTo(0.39, 4);
});
test("getting on with the thumb already down starts from the middle and keeps Go", () => {
  for (const from of ["foot", "fly", "groomer"] as const) {
    const p = phone(from); p.press(FROM); p.press(700, 2); p.move(FROM + 200); expect(p.steer()).toBe(1);
    p.show("ride"); const h = p.read(); expect(h.steer).toBe(0); expect(h.throttle).toBe(1); expect(p.knob()).toBe(0);
    p.move(FROM + 166.5); expect(p.steer()).toBeCloseTo(-0.39, 4);
  }
});
test.each(["foot", "skis", "fly", "groomer"] as const)("%s keeps its old feel: 52 pixels, the wide middle, and a centre that follows the thumb", mode => {
  const p = phone(mode); p.press(FROM); p.move(FROM + 6); expect(p.steer()).toBe(0); p.move(FROM + 26); expect(p.steer()).toBeCloseTo(0.3219, 4); expect(p.knob()).toBeCloseTo(21, 5);
  p.move(FROM + 104); expect(p.steer()).toBe(1); p.move(FROM + 78); expect(p.steer()).toBeCloseTo(0.3219, 4);
  const q = phone("ride"); q.press(FROM); q.move(FROM + 26); q.show(mode); expect(q.steer()).toBeCloseTo(0.3219, 4);
});
test("a controller steers as before, whatever the thumbs do", () => {
  const p = phone(); p.press(FROM); p.move(FROM - 64); p.c.kinds = ["pad"];
  for (const [x, want] of [[0, 0], [0.11, 0], [0.5, 0.3219], [-0.5, -0.3219], [1, 1]]) { axis = x; expect(p.steer()).toBeCloseTo(want, 4); }
});

function taps(presses: number[][], fps: number, mode: Mode = "ride") {
  let now = 1000; const clock = spyOn(performance, "now").mockImplementation(() => now); try {
    const p = phone(mode), triple = new Triple(), todo = presses.flatMap(([a, b]) => [{ at: 1000 + a, go: () => p.press(900, 2) }, { at: 1000 + b, go: () => p.lift(2) }]), fired: number[] = []; p.press(FROM); let wing = false, drift = false, wings = 0, drifts = 0, held = 0;
    for (const end = 1000 + presses.at(-1)![1] + 600; now < end; now += 1000 / fps) { while (todo.length && todo[0].at <= now) todo.shift()!.go(); const h = p.read(); if (triple.press(h.wing, now / 1000)) fired.push(now - 1000); wings += +(h.wing && !wing); drifts += +(h.drift && !drift); held += +h.drift; wing = h.wing; drift = h.drift; }
    expect(wing || drift).toBe(false); return { fired, wings, drifts, held: held * 1000 / fps };
  } finally { clock.mockRestore(); }
}
const quick = (n: number, down: number, up: number) => Array.from({ length: n }, (_, k) => [k * (down + up), k * (down + up) + down]);
test("three quick taps count as three, however quick they are and however slow the picture", () => {
  for (const mode of ["ride", "foot", "fly"] as const) for (const fps of [20, 30, 60, 120]) for (const [down, up] of [[25, 25], [40, 40], [60, 50], [80, 120], [120, 150]]) {
    const r = taps(quick(3, down, up), fps, mode), why = `${mode} ${fps} ${down}/${up}`; expect(r.fired, why).toHaveLength(1); expect(r.wings, why).toBe(3); expect(r.fired[0], why).toBeLessThan(2 * (down + up) + 4000 / fps);
  }
});
test("one tap, two taps, a hold and three slow taps are not three quick ones", () => {
  for (const fps of [20, 60]) { for (const presses of [quick(1, 40, 40), quick(2, 40, 40), [[0, 1500]], quick(3, 100, 500)]) { const r = taps(presses, fps); expect(r.fired).toEqual([]); expect(r.wings).toBe(presses.length); } expect(taps(quick(6, 40, 40), fps).fired).toHaveLength(2); }
});
test("drifts, jumps and tricks feel a tap for a tenth of a second and a hold for as long as it lasts, as before", () => {
  const one = taps(quick(1, 20, 0), 60); expect(one.drifts).toBe(1); expect(one.held).toBeGreaterThan(80); expect(one.held).toBeLessThan(120);
  const hold = taps([[0, 1000]], 60, "fly"); expect(hold.drifts).toBe(1); expect(hold.held).toBeGreaterThan(980); expect(hold.held).toBeLessThan(1040); expect(taps(quick(3, 40, 40), 60).drifts).toBe(1);
});
test("taps from before a pause are gone after it", () => {
  const p = phone(); p.press(FROM); for (let k = 0; k < 3; k++) { p.press(900, 2); p.lift(2); } p.c.clear(); const triple = new Triple(); for (let k = 0; k < 9; k++) expect(triple.press(p.read().wing, k / 60)).toBe(false);
});
test("the drift button says what three taps do, by its own name, and stops saying it", () => {
  const touch = new Touch(), b = (touch.root as unknown as Node).querySelector("#t-drift"), show = (foot: boolean, fly: boolean, cue: "fly" | "land" | null) => touch.show(true, foot, null, null, null, fly, false, false, false, false, undefined, cue);
  for (const [foot, fly, cue, name, line] of [[false, false, "fly", "Drift", "3× Fly"], [true, false, "fly", "Jump", "3× Fly"], [false, true, "land", "Trick", "3× Land"], [false, true, "fly", "Trick", "3× Fly"]] as const) { show(foot, fly, cue); expect(b.textContent).toBe(name); expect(b.attrs).toEqual({ "data-cue": line, "aria-label": `${name}. Tap three times to ${cue}` }); }
  show(false, false, null); expect(b.attrs).toEqual({}); expect(b.textContent).toBe("Drift");
});
