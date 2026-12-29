import { afterEach, beforeEach, expect, test } from "bun:test";
import { Controls, type Hands, type Scheme, type Weapon } from "../src/input";
import { Touch } from "../src/touch";

const DT = 1 / 60, FROM = 150, R1 = 5, R2 = 7, L1 = 4, L2 = 6, SQUARE = 2, CIRCLE = 1;
const names = ["window", "document", "Element", "HTMLInputElement"] as const, saved = names.map(k => [k, Object.getOwnPropertyDescriptor(globalThis, k)] as const), padsWere = Object.getOwnPropertyDescriptor(navigator, "getGamepads");
const put = (on: object, k: string, value: unknown) => Object.defineProperty(on, k, { configurable: true, writable: true, value });
const back = (on: object, k: string, d?: PropertyDescriptor) => { if (d) Object.defineProperty(on, k, d); else Reflect.deleteProperty(on, k); };
class Node { hidden = false; innerHTML = ""; textContent = ""; style = { transform: "" }; classList = { toggle() {} }; firstElementChild = this as Node; private parts = new Map<string, Node>(); querySelector(q: string) { const n = this.parts.get(q) ?? new Node(); this.parts.set(q, n); return n; } contains(n: unknown) { return n === this; } closest() { return null; } }
const SPOTS = ["go", "boost", "drift", "brake", "toss", "look"] as const, at = (id: (typeof SPOTS)[number]) => 650 + SPOTS.indexOf(id) * 100;
let keys: Map<string, (e: unknown) => void>, fingers: Map<string, (e: unknown) => void>, now: number; const clock = performance.now;
beforeEach(() => {
  keys = new Map(); fingers = new Map(); now = 1000; performance.now = () => now; put(globalThis, "Element", Node); put(globalThis, "HTMLInputElement", class {});
  put(globalThis, "window", { addEventListener: (k: string, f: (e: unknown) => void) => { keys.set(k, f); } });
  put(globalThis, "document", { createElement: () => new Node(), addEventListener: (k: string, f: (e: unknown) => void) => { fingers.set(k, f); }, elementFromPoint: (x: number) => { const id = SPOTS[Math.floor((x - 600) / 100)]; return id ? { id: `t-${id}` } : null; } });
});
afterEach(() => { performance.now = clock; for (const [k, d] of saved) back(globalThis, k, d); back(navigator, "getGamepads", padsWere); });

type As = "ride" | "foot" | "fly";
function game(...who: Scheme[]) {
  const pads = [0, 1].map(index => ({ index, id: "DualSense", connected: true, mapping: "standard", axes: [0, 0, 0, 0], buttons: Array.from({ length: 18 }, () => ({ value: 0, pressed: false })) })); put(navigator, "getGamepads", () => pads);
  const c = new Controls(); c.kinds = who; c.playing = true; const read = (i: number, as: As, weapon?: Weapon, wait?: number) => c.read(i, DT, as, as === "foot", wait, weapon);
  return { c, pads, read, press: (pad: number, ...on: number[]) => pads[pad].buttons.forEach((b, i) => { b.value = on.includes(i) ? 1 : 0; }),
    key: (...codes: string[]) => { for (const code of codes) keys.get("keydown")!({ code, repeat: false, target: null, preventDefault() {} }); }, up: (...codes: string[]) => { for (const code of codes) keys.get("keyup")!({ code }); } };
}
const does = (h: Hands) => Object.entries(h).filter(([k, v]) => k !== "wing" && (typeof v === "boolean" ? v : Math.abs(v) > 0)).map(([k]) => k).sort();

test("rifle on a controller: R2 or R1 shoots and moves nothing, L2 scopes, the sticks walk and aim", () => {
  const { read, press, pads } = game("pad"), foot = () => read(0, "foot", "rifle"); foot();
  for (const k of [R1, R2]) { press(0, k); expect(does(foot())).toEqual(["fire"]); }
  press(0, R1, R2); for (let k = 0; k < 60; k++) expect(does(foot())).toEqual(["fire"]);
  press(0, L2); expect(does(foot())).toEqual(["scope"]); press(0, 11); expect(does(foot())).toEqual([]);
  press(0); pads[0].axes = [1, 0, 0, 0]; expect(does(foot())).toEqual(["steer"]); pads[0].axes = [0, -1, 0, 0]; expect(foot().ahead).toBe(1);
  pads[0].axes = [0, 0, 1, 0]; expect(does(foot())).toEqual(["aimX"]); pads[0].axes = [0, 0, 0, -1]; expect(foot().aimY).toBe(1); pads[0].axes = [0, 0, 0, 0];
  press(0, L1); expect(does(foot())).toEqual(["toss"]); press(0, SQUARE); expect(does(foot())).toEqual(["reset"]); expect(does(foot())).toEqual([]);
});
test.each(["ride", "fly"] as const)("mounted weapons, %s: R1 guns, L1 missile, R2 and L2 drive, Circle drifts", as => {
  const { read, press } = game("pad"), go = () => read(0, as, "mounts"); go();
  press(0, R1); expect(does(go())).toEqual(["fire"]); press(0, L1); expect(does(go())).toEqual(["missile"]);
  press(0, R2); expect(does(go())).toEqual(["throttle"]); press(0, L2); expect(does(go())).toEqual(["brake"]);
  press(0, CIRCLE); expect(go()).toMatchObject({ drift: true, wing: true, fire: false }); press(0, SQUARE); expect(does(go())).toEqual(["toss"]);
});
test("standing still on an armed sled, R1 with R2 drives and shoots, and only holding Square calls for a tow, once", () => {
  const { read, press } = game("pad"), stand = () => read(0, "ride", "mounts", 0.5); stand();
  press(0, R1, R2); for (let k = 0; k < 90; k++) expect(does(stand())).toEqual(["fire", "throttle"]);
  press(0); stand(); press(0, SQUARE); let calls = 0; for (let k = 0; k < 90; k++) { const h = stand(); expect(h.toss).toBe(false); if (h.reset) { calls++; expect(k).toBeGreaterThan(27); } } expect(calls).toBe(1);
  press(0); stand(); press(0, SQUARE); stand(); press(0); for (let k = 0; k < 60; k++) expect(stand().reset).toBe(false);
  press(0, SQUARE, R2); expect(stand().throttle).toBe(1);
});
test("a rifle on one half of the keyboard leaves every key of the other rider alone", () => {
  const { read, key, up } = game("keys", "keys"); read(0, "foot", "rifle"); read(1, "fly");
  key("KeyT", "KeyY", "KeyU", "KeyB", "KeyV", "KeyQ", "KeyF", "KeyG"); expect(does(read(1, "fly"))).toEqual([]); expect(does(read(0, "foot", "rifle"))).toEqual(["fire", "scope", "toss"]); up("KeyT", "KeyB"); expect(read(0, "foot", "rifle")).toMatchObject({ aimX: 1, aimY: 1 });
  up("KeyY", "KeyU", "KeyV", "KeyQ", "KeyF", "KeyG"); key("KeyH", "KeyJ", "KeyL", "KeyK"); expect(does(read(0, "foot", "rifle"))).toEqual([]); expect(does(read(1, "fly"))).toEqual(["boost", "brake", "throttle", "toss"]);
});
test("the right half aims with I K J L, and the left half rides armed beside it", () => {
  const { read, key, up } = game("keys", "keys"), both = () => [read(0, "ride", "mounts"), read(1, "foot", "rifle")]; both();
  key("KeyI", "KeyL", "KeyO", "Comma", "KeyV"); let [a, b] = both(); expect(does(a)).toEqual(["fire"]); expect(does(b)).toEqual(["aimX", "aimY", "fire", "scope"]); expect([b.aimX, b.aimY]).toEqual([1, 1]);
  up("KeyI", "KeyL", "KeyO", "Comma", "KeyV"); key("KeyK", "KeyJ", "KeyG", "KeyW"); [a, b] = both(); expect(does(a)).toEqual(["missile", "throttle"]); expect([b.aimX, b.aimY, b.toss, b.boost]).toEqual([-1, -1, false, false]);
  up("KeyK", "KeyJ"); key("BracketLeft", "Semicolon"); expect(does(both()[1])).toEqual(["boost", "toss"]);
});
test("alone on the keyboard both halves work the rifle", () => {
  const { read, key } = game("keys"); read(0, "foot", "rifle"); key("KeyW", "KeyO", "KeyL", "KeyF"); expect(does(read(0, "foot", "rifle"))).toEqual(["aimX", "fire", "throttle", "toss"]);
});
test("one rider armed, the other not: each controller keeps its own meaning", () => {
  const { read, press } = game("pad", "pad"); read(0, "foot", "rifle"); read(1, "ride"); press(0, R1); press(1, R1); expect(does(read(0, "foot", "rifle"))).toEqual(["fire"]); expect(does(read(1, "ride"))).toEqual(["drift"]);
  press(0, L1); press(1, L1); expect(does(read(0, "foot"))).toEqual([]); expect(does(read(1, "ride"))).toEqual(["toss"]);
});
test("with no weapon, or one that is no use here, every button and key means what it did", () => {
  const wrong = { ride: "rifle", fly: "rifle", foot: "mounts" } as const;
  for (const as of ["ride", "fly", "foot"] as const) for (let k = 0; k < 16; k++) { const a = game("pad"), b = game("pad"); a.press(0, k); b.press(0, k); put(navigator, "getGamepads", () => a.pads); const plain = a.read(0, as); expect(plain).toMatchObject({ fire: false, missile: false, scope: false }); put(navigator, "getGamepads", () => b.pads); expect(b.read(0, as, wrong[as])).toEqual(plain); }
  const { read, key } = game("keys", "keys"); key("KeyV", "KeyG", "KeyO", "KeyP", "KeyT", "KeyY", "KeyU", "KeyB", "KeyI", "Semicolon", "BracketLeft"); for (const as of ["ride", "fly", "foot"] as const) for (const i of [0, 1]) expect(does(read(i, as))).toEqual([]);
});
test("in PvP the new parameter changes nothing", () => {
  for (const as of ["ride", "fly", "foot"] as const) for (let k = 0; k < 16; k++) { const { c, read, press } = game("pad", "pad"); c.combat = true; press(0, k); press(1, k); expect(read(1, as, as === "foot" ? "rifle" : "mounts")).toEqual(read(0, as)); }
});

test("a held trigger never carries its old meaning over: rifle to sled, sled to rifle, and back to bare hands", () => {
  const { read, press } = game("pad"); press(0, R2); expect(read(0, "ride", "mounts").throttle).toBe(1);
  for (const [as, weapon] of [["foot", "rifle"], ["ride", "mounts"], ["foot", "rifle"], ["ride", undefined], ["foot", "rifle"], ["foot", undefined]] as const) for (let k = 0; k < 5; k++) expect(does(read(0, as, weapon))).toEqual([]);
  read(0, "foot", "rifle"); press(0); read(0, "foot", "rifle"); press(0, R2); expect(does(read(0, "foot", "rifle"))).toEqual(["fire"]);
});
test("weapons that appear on a moving sled do not cut the throttle, but a held drift or throw does not shoot", () => {
  const { read, press } = game("pad"); press(0, R1, L1, R2); expect(does(read(0, "ride"))).toEqual(["drift", "throttle", "toss"]); for (let k = 0; k < 5; k++) expect(does(read(0, "ride", "mounts"))).toEqual(["throttle"]);
  press(0, R2); read(0, "ride", "mounts"); press(0, R1, R2); expect(does(read(0, "ride", "mounts"))).toEqual(["fire", "throttle"]);
});
test("the button that took the skis off does not call the sled or aim the rifle", () => {
  const { read, press } = game("pad"); press(0, SQUARE); expect(does(read(0, "foot"))).toEqual(["toss"]); for (let k = 0; k < 5; k++) expect(does(read(0, "foot", "rifle"))).toEqual([]);
  const k = game("keys", "keys"); k.key("KeyK"); expect(does(k.read(1, "foot"))).toEqual(["toss"]); expect(does(k.read(1, "foot", "rifle"))).toEqual([]); k.up("KeyK"); k.key("KeyK"); expect(k.read(1, "foot", "rifle").aimY).toBe(-1);
});
test("after a menu a trigger or key that is still down waits for a new pull", () => {
  const { c, read, press, key, up } = game("pad", "keys"), a = () => read(0, "foot", "rifle").fire, b = () => read(1, "ride", "mounts").fire; a(); b(); press(0, R2); key("KeyV"); expect([a(), b()]).toEqual([true, true]);
  c.clear(); expect([a(), b(), a(), b()]).toEqual([false, false, false, false]); press(0); up("KeyV"); a(); b(); press(0, R2); key("KeyV"); expect([a(), b()]).toEqual([true, true]);
});

function phone(as: As, weapon?: Weapon) {
  const touch = new Touch(), button = new Node(), { c } = game("touch"), down = new Map<number, [number, number]>(); c.touch = touch; let how = as, gun = weapon;
  const show = (to: As, w?: Weapon, on = true, skis: boolean | null = null) => { how = to; gun = w; touch.show(on, to === "foot", null, skis, to === "foot" ? false : null, to === "fly", false, false, false, false, w); };
  const finger = (id: number, [x, y]: [number, number]) => ({ identifier: id, clientX: x, clientY: y, target: x < 600 ? touch.root : button }), send = (type: string, id: number, p: [number, number]) => fingers.get(type)!({ type, cancelable: false, target: touch.root, touches: [...down].map(([i, p]) => finger(i, p)), changedTouches: [finger(id, p)] });
  const put = (type: string) => (id: number, x: number, y = 300) => { down.set(id, [x, y]); send(type, id, [x, y]); }, lift = (id: number) => { const p = down.get(id)!; down.delete(id); send("touchend", id, p); now += 200; };
  show(as, weapon); const label = (id: string) => { const n = (touch.root as unknown as Node).querySelector(`#t-${id}`); return n.hidden ? null : n.textContent; };
  return { c, touch, show, label, press: put("touchstart"), move: put("touchmove"), lift, read: () => c.read(0, DT, how, how === "foot", Infinity, gun) };
}
test("touch on foot: Fire shoots without walking, Scope stays up until tapped again, the left thumb aims, Go and Back walk", () => {
  const p = phone("foot", "rifle"); expect(["toss", "look", "go", "brake", "boost", "drift"].map(p.label)).toEqual(["Fire", "Scope", "Go", "Back", "Run", "Jump"]); p.read();
  p.press(2, at("toss")); expect(does(p.read())).toEqual(["fire"]); p.lift(2); expect(does(p.read())).toEqual([]);
  p.press(2, at("look")); p.lift(2); expect(does(p.read())).toEqual(["scope"]); p.show("foot", "rifle"); expect(p.label("look")).toBe("Away"); p.press(2, at("look")); p.lift(2); expect(does(p.read())).toEqual([]);
  p.press(1, FROM); p.move(1, FROM + 52, 300 - 26); const h = p.read(); expect(h.aimX).toBeGreaterThan(0.8); expect(h.aimY).toBeGreaterThan(0.2); expect([h.steer, h.throttle, h.brake]).toEqual([0, 0, 0]); p.lift(1); expect(does(p.read())).toEqual([]);
  p.press(2, at("go")); expect(does(p.read())).toEqual(["throttle"]); p.lift(2); p.press(2, at("brake")); expect(does(p.read())).toEqual(["brake"]);
});
test.each(["ride", "fly"] as const)("touch, %s: Guns and Missile shoot without the throttle and steering stays", as => {
  const p = phone(as, "mounts"); expect([p.label("toss"), p.label("look")]).toEqual(["Guns", "Missile"]); p.read(); p.press(2, at("toss")); expect(does(p.read())).toEqual(["fire"]); p.press(3, at("go")); expect(does(p.read())).toEqual(["fire", "throttle"]); p.lift(3); p.lift(2);
  p.press(2, at("look")); expect(does(p.read())).toEqual(["missile"]); p.lift(2); p.press(1, FROM); p.move(1, FROM + 64); expect(p.read()).toMatchObject({ steer: 1, aimX: 0 });
});
test("touch: a thumb left on a button does nothing when that button changes its job, either way", () => {
  const p = phone("ride", "mounts"); p.read(); p.press(2, at("toss")); expect(p.read().fire).toBe(true);
  for (const [as, weapon] of [["foot", "rifle"], ["ride", undefined], ["ride", "mounts"], ["foot", undefined], ["foot", "rifle"]] as const) { p.show(as, weapon); expect(does(p.read())).toEqual([]); p.press(9, FROM); expect(does(p.read())).toEqual([]); p.lift(9); }
  p.lift(2); p.press(2, at("toss")); expect(does(p.read())).toEqual(["fire"]); p.lift(2);
  p.show("ride"); expect([p.label("toss"), p.label("look")]).toEqual(["Throw", null]); p.press(2, at("toss")); expect(does(p.read())).toEqual(["throttle", "toss"]); p.lift(2);
  p.show("foot", undefined, true, false); expect([p.label("toss"), p.label("look")]).toEqual(["Skis", "Look"]); p.press(2, at("look")); expect(does(p.read())).toEqual(["look"]);
});
test("touch: a resting left thumb starts in the middle when it changes from steering to aiming", () => {
  const p = phone("ride"); p.press(1, FROM); p.move(1, FROM + 64, 200); expect(p.read().steer).toBe(1); p.show("foot", "rifle"); expect(does(p.read())).toEqual([]); p.move(1, FROM + 64, 200); expect(does(p.read())).toEqual([]); p.move(1, FROM + 64, 252); expect(p.read().aimY).toBe(-1);
});
test("touch: a thumb still on Fire after a menu, or one that came up from the menu, waits for a new press", () => {
  const p = phone("foot", "rifle"); p.read(); p.press(2, at("toss")); expect(p.read().fire).toBe(true); p.c.clear(); p.show("foot", "rifle", false); p.show("foot", "rifle"); p.read(); now += 200;
  p.move(2, at("toss") + 5); expect(p.read().fire).toBe(false); p.move(5, at("toss")); expect(p.read().fire).toBe(false); p.lift(5); p.lift(2); p.press(2, at("toss")); expect(p.read().fire).toBe(true);
});
test("touch: skis, the groomer and fishing keep their own buttons", () => {
  const p = phone("foot"); p.show("foot", "rifle", true, true); expect([p.label("toss"), p.label("look")]).toEqual(["Skis off", "Style"]);
  p.touch.show(true, false, null, null, null, false, true, false, false, false, "mounts"); expect([p.label("toss"), p.label("look")]).toEqual(["Blade", null]);
  p.touch.show(true, true, null, null, null, false, false, false, true, false, "rifle"); expect([p.label("toss"), p.label("look")]).toEqual([null, null]);
});
