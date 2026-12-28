import { afterEach, beforeEach, expect, spyOn, test } from "bun:test";
import { Controls } from "../src/input";
import { Touch } from "../src/touch";

const saved = (["window", "document", "Element"] as const).map(k => [globalThis, k, Object.getOwnPropertyDescriptor(globalThis, k)] as const), pads = Object.getOwnPropertyDescriptor(navigator, "getGamepads");
const put = (on: object, k: string, value: unknown) => Object.defineProperty(on, k, { configurable: true, writable: true, value });
const back = (on: object, k: string, d?: PropertyDescriptor) => { if (d) Object.defineProperty(on, k, d); else Reflect.deleteProperty(on, k); };
afterEach(() => { for (const [on, k, d] of saved) back(on, k, d); back(navigator, "getGamepads", pads); });

class Node { hidden = false; innerHTML = ""; textContent = ""; style = { transform: "" }; classList = { toggle() {} }; firstElementChild = this as Node; private parts = new Map<string, Node>(); querySelector(q: string) { const n = this.parts.get(q) ?? new Node(); this.parts.set(q, n); return n; } contains(n: unknown) { return n === this; } closest() { return null; } }
type Kind = "touchstart" | "touchmove" | "touchend" | "touchcancel";
type Mode = "ride" | "foot" | "skis" | "fly" | "groomer";
let on: Map<string, (e: unknown) => void>, axis: number;
beforeEach(() => {
  on = new Map(); axis = 0; put(globalThis, "Element", Node); put(globalThis, "window", { addEventListener() {} });
  put(globalThis, "document", { createElement: () => new Node(), addEventListener: (k: string, f: (e: unknown) => void) => { on.set(k, f); }, elementFromPoint: (x: number) => x >= 600 ? { id: "t-go" } : null });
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
