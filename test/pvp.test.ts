import { expect, test } from "bun:test";
import { gunzipSync } from "bun";
import { Controls, FIGHT, HELP, type Hands, type Scheme } from "../src/input";
import * as THREE from "three";
import { person, rifle } from "../src/figure";
import { LEVELS } from "../src/levels";
import { beside, CAP, COUNT, type Fighter, HP, KILLS, Match, type MatchEvent, meet, type Obstacle, obstacles, openers, type Pair, point, RELOAD, RESPAWN, SHIELD, type Stance, zone, ZONES } from "../src/pvp";
import { FIGURES, STARTERS } from "../src/rider";
import { around, type Box, foeMark } from "../src/spots";
import { panes } from "../src/split";
import { helpTable, Hud } from "../src/ui";
import type { Cabin } from "../src/cabin";
import { idle } from "../src/sim";
import { Walker } from "../src/walk";
import { buildWorld, edge, height } from "../src/world";

const DT = 1 / 60, clear = () => Infinity;
function fighter(x: number, z: number, yaw: number, stance: Stance = "sled", more: Partial<Fighter> = {}): Fighter {
  return { at: { x, y: 1, z }, gun: { x, y: 1, z }, v: { x: 0, y: 0, z: 0 }, r: stance === "foot" || stance === "scope" ? 1.5 : 2.4, stance, aim: { x: Math.sin(yaw), y: 0, z: -Math.cos(yaw) }, fire: false, missile: false, down: false, ...more };
}
const pair = (stance: Stance = "sled", far = 60): Pair<Fighter> => [fighter(0, 0, 0, stance), fighter(0, -far, Math.PI, stance)];
function run(m: Match, f: Pair<Fighter>, seconds: number, each?: () => void) { const out: MatchEvent[] = []; for (let t = 0; t < seconds; t += DT) { each?.(); out.push(...m.step(DT, f)); } return out; }
function active(blocked: Obstacle = clear) { const m = new Match(blocked); run(m, pair(), COUNT + 0.1); expect(m.phase).toBe("active"); for (const s of m.seats) s.shield = 0; return m; }
const kinds = (e: MatchEvent[], k: MatchEvent["kind"]) => e.filter(x => x.kind === k);

test("three, two, one, go: nobody can shoot before that", () => {
  const m = new Match(clear), f = pair(); f[0].fire = f[0].missile = true; const e = run(m, f, COUNT - 0.05);
  expect(e.map(x => x.kind === "count" ? x.left : 0)).toEqual([3, 2, 1]); expect(m.shots).toEqual([]); expect(kinds(run(m, f, 0.2), "go")).toHaveLength(1);
});
for (const stance of ["foot", "scope", "sled", "air"] as const) test(`a kill from ${stance} against every way to get about`, () => {
  for (const other of ["foot", "sled", "air"] as const) {
    const m = active(), f: Pair<Fighter> = [fighter(0, 0, 0, stance, { fire: true }), fighter(0, -90, 0, other)], e = run(m, f, 2.5);
    expect(kinds(e, "kill")).toEqual([{ kind: "kill", by: 0, seat: 1 }]); expect(m.seats[0].kills).toBe(1); expect(m.seats[1].kills).toBe(0);
  }
});
test("fifteen kills win once, and nothing counts after that", () => {
  const m = active(), f = pair("scope"); f[0].fire = true; const e = run(m, f, 200);
  expect(m.phase).toBe("victory"); expect(m.winner).toBe(0); expect(m.seats[0].kills).toBe(KILLS); expect(kinds(e, "kill")).toHaveLength(KILLS); expect(kinds(e, "win")).toHaveLength(1); expect(m.shots).toEqual([]); expect(run(m, f, 5)).toEqual([]);
});
test("when both could win in the same moment only one does", () => {
  const m = active(), f = pair("foot"); m.seats.forEach(s => { s.kills = KILLS - 1; s.hp = 1; }); f[0].fire = f[1].fire = true; const e = run(m, f, 2);
  expect(kinds(e, "win")).toHaveLength(1); expect(m.seats.map(s => s.kills).sort()).toEqual([KILLS - 1, KILLS]);
});
test("a plain crash is nobody's kill, and a wreck cannot be shot or shoot", () => {
  const m = active(), f = pair(); f[1].down = f[0].fire = f[1].fire = true; const e = run(m, f, 3);
  expect(kinds(e, "kill")).toEqual([]); expect(kinds(e, "hit")).toEqual([]); expect(m.seats[1].hp).toBe(HP); expect(kinds(e, "fire").every(x => x.kind === "fire" && x.by === 0)).toBe(true);
});
test("you come back after a while with full health, away from the opponent and shielded until you shoot", () => {
  const m = active(), f = pair("scope"); f[0].fire = true; const e = run(m, f, 1.5); expect(kinds(e, "kill")).toHaveLength(1); f[0].fire = false;
  expect(kinds(run(m, f, RESPAWN - 1.5), "respawn")).toEqual([]); const [back] = kinds(run(m, f, 1.6), "respawn"); if (back?.kind !== "respawn") throw new Error("not back"); expect(back.seat).toBe(1); expect(Math.hypot(back.zone.x - f[0].at.x, back.zone.z - f[0].at.z)).toBeGreaterThanOrEqual(120);
  expect(m.seats[1]).toMatchObject({ phase: "alive", hp: HP }); expect(m.seats[1].shield).toBeGreaterThan(0); f[0].fire = true; run(m, f, 0.6); expect(m.seats[1].hp).toBe(HP);
  f[0].fire = false; m.shots = []; f[1].fire = true; run(m, f, DT); expect(m.seats[1].shield).toBe(0); expect(SHIELD).toBeGreaterThan(1);
});
test("two who fall together come back in different places", () => {
  for (let turn = 0; turn < 6; turn++) { const m = active(); m.seats.forEach(s => Object.assign(s, { phase: "respawning", wait: 0.01, deaths: turn })); const back = run(m, pair(), 0.1).flatMap(e => e.kind === "respawn" ? [e.zone] : []); expect(back).toHaveLength(2); expect(Math.hypot(back[0].x - back[1].x, back[0].z - back[1].z)).toBeGreaterThanOrEqual(120); }
});
test("nothing slips through: a shot meets a target that crosses its way between two frames", () => {
  expect(meet({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: -40 }, { x: -20, y: 0, z: -20 }, { x: 20, y: 0, z: -20 }, 2)).toBeLessThanOrEqual(1);
  expect(meet({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: -40 }, { x: 20, y: 0, z: -20 }, { x: 20, y: 0, z: -20 }, 2)).toBe(Infinity);
  const m = active(), f = pair("sled", 120), v = 223; f[1].v.x = v; f[1].at.x = -30; f[0].fire = true;
  const e = run(m, f, 0.6, () => { f[1].at.x += v * DT; const a = Math.atan2(f[1].at.x, 120); f[0].aim = { x: Math.sin(a), y: 0, z: -Math.cos(a) }; }); expect(kinds(e, "hit").length).toBeGreaterThan(1);
});
test("aiming wide misses, and the reticle says when it does not", () => {
  const m = active(), f = pair("foot", 100); f[0].fire = true; f[0].aim = { x: Math.sin(0.4), y: 0, z: -Math.cos(0.4) }; expect(kinds(run(m, f, 2), "hit")).toEqual([]); expect(m.seats[0].locked).toBe(false);
  f[0].aim = { x: Math.sin(0.05), y: 0, z: -Math.cos(0.05) }; run(m, f, DT); expect(m.seats[0].locked).toBe(true);
});
test("a missile turns after its target a little, reloads, and nobody on foot has one", () => {
  const m = active(), f = pair("air", 150); f[0].missile = true; const e = run(m, f, 0.05); expect(kinds(e, "launch")).toHaveLength(1); f[0].missile = false; m.shots[0].v = { x: 30, y: 0, z: -110 };
  expect(kinds(run(m, f, 3), "hit")).toHaveLength(1); f[0].missile = true; expect(kinds(run(m, f, RELOAD - 3.3), "launch")).toEqual([]); expect(kinds(run(m, f, 0.5), "launch")).toHaveLength(1);
  const w = active(), g = pair("foot"); g[0].missile = true; expect(run(w, g, 1)).toEqual([]);
});
test("walls protect, also from splash damage that is too far, and there are never too many shots", () => {
  const m = active(() => 0.5), f = pair(); f[0].fire = f[0].missile = true; expect(kinds(run(m, f, 3), "hit")).toEqual([]); expect(m.seats[0].locked).toBe(false);
  const n = active(), g = pair("sled", 5000); g[0].fire = g[1].fire = g[0].missile = g[1].missile = true; let most = 0; run(n, g, 20, () => { most = Math.max(most, n.shots.length); }); expect(most).toBeLessThanOrEqual(CAP);
  n.shots = Array.from({ length: CAP }, () => ({ kind: "bullet" as const, by: 0, at: { x: 0, y: 1, z: 0 }, v: { x: 0, y: 0, z: 0 }, life: 9, damage: 1 })); expect(kinds(run(n, g, 1), "fire")).toEqual([]);
});
const wall = (z: number, half = Infinity): Obstacle => (a, b) => { const k = (z - a.z) / (b.z - a.z); return k >= 0 && k <= 1 && Math.abs(a.x + (b.x - a.x) * k) <= half ? k : Infinity; };
function cost(kind: "bullet" | "missile", blocked: Obstacle, foe: Fighter, x = 0, z = 0) {
  const m = active(blocked), v = kind === "bullet" ? 420 : 110; m.shots = [{ kind, by: 0, at: { x, y: 1, z }, v: { x: 0, y: 0, z: -v }, life: 1, damage: kind === "bullet" ? 7 : 60 }]; run(m, [fighter(0, 30, Math.PI), foe], 0.6); return HP - m.seats[1].hp;
}
test("nobody is hurt through a wall, however close behind it they are", () => {
  for (const behind of [1, 2, 4, 6]) { expect(cost("missile", wall(-20), fighter(0, -20 - behind, 0))).toBe(0); expect(cost("bullet", wall(-20), fighter(0, -20 - behind, 0))).toBe(0); }
  expect(cost("missile", wall(-20), fighter(3, -24, 0))).toBe(0);
});
test("a missile that bursts on a wall still hurts whoever stands on the same side, and one that comes past the wall hits", () => {
  expect(cost("missile", wall(-20), fighter(5, -18, 0), 0, -14)).toBe(30); expect(cost("missile", wall(-20), fighter(8, -18, 0), 0, -14)).toBe(0);
  expect(cost("missile", wall(-20, 2), fighter(4, -24, 0), 4)).toBe(60); expect(cost("bullet", wall(-20, 2), fighter(4, -24, 0), 4)).toBe(7);
});

const g = gunzipSync(new Uint8Array(await Bun.file(`${import.meta.dir}/../assets/world.bin`).arrayBuffer())), w = buildWorld(g.buffer.slice(g.byteOffset, g.byteOffset + g.byteLength) as ArrayBuffer, LEVELS[0]), solid = obstacles(w, { y: w.cabinY, bvh: { raycastFirst: () => null } });
const over = (x: number, z: number, up: number) => ({ x, y: height(w, x, z) + up, z });
test("every place to start from is open ground inside the edges, and the first two riders see each other", () => {
  for (const [x, z] of ZONES) { expect(around(w, x, z, 5).filter(k => w.trees.size[k] > 0)).toEqual([]); expect(w.nearbyHouses(x, z).filter(h => Math.hypot(h.x - x, h.z - z) < 12)).toEqual([]); expect(edge(w, x, z).past).toBeLessThan(0); }
  const [a, b] = openers(); expect(solid(over(a.x, a.z, 1.5), over(b.x, b.z, 1.2))).toBe(Infinity); expect(solid(over(b.x, b.z, 1.5), over(a.x, a.z, 1.2))).toBe(Infinity);
  for (const [x, z] of ZONES) for (let turn = 0; turn < 3; turn++) { const s = zone({ x, z }, turn); expect(Math.hypot(s.x - x, s.z - z)).toBeGreaterThanOrEqual(120); }
});
test("a missile that lands in the snow beside somebody in the open hurts them", () => {
  for (const [x, z] of ZONES) for (let k = 0; k < 24; k++) {
    const a = k / 24 * Math.PI * 2, foe = fighter(x, z, 0, "sled", { at: over(x, z, 1.2) }), by = over(x + Math.sin(a) * 5, z + Math.cos(a) * 5, 0), from = { x: by.x + Math.cos(a) * 6, y: by.y + 2.4, z: by.z - Math.sin(a) * 6 }, m = active(solid), long = Math.hypot(6, 2.4);
    m.shots = [{ kind: "missile", by: 0, at: from, v: { x: (by.x - from.x) / long * 110, y: (by.y - from.y) / long * 110, z: (by.z - from.z) / long * 110 }, life: 1, damage: 60 }];
    const e = run(m, [fighter(0, 0, 0), foe], 0.5); expect(kinds(e, "boom")).toHaveLength(1); expect(kinds(e, "hit")).toHaveLength(1);
  }
});
test("snow and houses stop a shot where it meets them", () => {
  expect(solid(over(-82, -15, 3), over(-82, -15, -3))).toBeCloseTo(0.5, 1); const h = w.houses[0], c = Math.cos(h.yaw), s = Math.sin(h.yaw), at = (a: number, up: number) => ({ x: h.x + a * c, y: h.y + up, z: h.z - a * s });
  const hit = solid(at(-30, 60), at(30, -54)), through = solid(at(-(h.w / 2 + 2), 5), at(h.w / 2 + 2, 5)); expect(hit).toBeLessThan(0.55); expect(through).toBeCloseTo(2 / (h.w + 4), 1); expect(solid(at(-(h.w / 2 + 2), 14), at(h.w / 2 + 2, 14))).toBe(Infinity);
});

test("a rider on foot has both hands on the rifle and looks over it, whatever their size", () => {
  const HAND = 0x12ff34, tint = new THREE.Color(HAND); for (const figure of Object.keys(FIGURES) as (keyof typeof FIGURES)[]) {
    if (figure === "robot" || figure === "bones") continue; const look = { ...STARTERS[0].look, figure, [figure === "bear" ? "coat" : "skin"]: HAND, outfit: "waistcoat" as const }, g = person(look, "rifle"), p = g.attributes.position, c = g.attributes.color, gun = rifle(look, 0xff0000); gun.computeBoundingBox(); g.computeBoundingBox();
    const box = gun.boundingBox!, hands = Array.from({ length: p.count }, (_, k) => k).filter(k => p.getZ(k) < -0.8 && Math.abs(c.getX(k) - tint.r) + Math.abs(c.getY(k) - tint.g) + Math.abs(c.getZ(k) - tint.b) < 0.01).map(k => new THREE.Vector3().fromBufferAttribute(p, k)); expect(hands.length).toBeGreaterThanOrEqual(16);
    const front = hands.filter(v => v.z < -1.25), back = hands.filter(v => v.z >= -1.25); for (const hand of [front, back]) { expect(hand.length).toBeGreaterThanOrEqual(8); expect(new THREE.Box3().setFromPoints(hand).intersectsBox(box)).toBe(true); }
    expect(box.max.y).toBeLessThan((figure === "kid" ? 1.95 : 2.45) + 0.42); expect(box.max.z).toBeLessThan(-0.4);
  }
});

function controls(...who: Scheme[]) {
  const on: Record<string, (e: unknown) => void> = {}, pads = [0, 1].map(index => ({ index, id: "DualSense", connected: true, mapping: "standard", axes: [0, 0, 0, 0], buttons: Array.from({ length: 18 }, () => ({ value: 0, pressed: false })) }));
  Object.assign(globalThis, { window: { addEventListener(k: string, f: (e: unknown) => void) { on[k] = f; } }, HTMLInputElement: class {} }); Object.defineProperty(navigator, "getGamepads", { configurable: true, value: () => pads });
  const c = new Controls(); c.kinds = who; c.playing = c.combat = true;
  return { c, pads, press: (pad: number, ...keys: number[]) => pads[pad].buttons.forEach((b, i) => { b.value = keys.includes(i) ? 1 : 0; }), key: (code: string, repeat = false) => on.keydown({ code, repeat, target: null, preventDefault() {} }), up: (code: string) => on.keyup({ code }) };
}
const arms = ({ fire, missile, scope, drift, toss, reset, look }: Hands) => Object.entries({ fire, missile, scope, drift, toss, reset, look }).filter(([, v]) => v).map(([k]) => k);
test("two controllers each fire their own weapons, and R1 and L1 do nothing else in PvP", () => {
  const { c, press } = controls("pad", "pad"); press(0, 5, 7); expect(arms(c.read(0, DT))).toEqual(["fire"]); expect(c.read(0, DT).throttle).toBe(1); expect(arms(c.read(1, DT))).toEqual([]);
  press(1, 4); expect(arms(c.read(1, DT))).toEqual(["missile"]); press(0, 5, 7); for (let k = 0; k < 90; k++) expect(c.read(0, DT, "foot", true, 0).reset).toBe(false);
  press(0, 6); const h = c.read(0, DT, "foot", true, 0); expect(arms(h)).toEqual(["scope"]); expect(h.brake).toBe(0); expect(c.read(0, DT).brake).toBe(1); press(0, 1); expect(arms(c.read(0, DT))).toEqual(["drift"]);
});
const legs = (h: Hands) => [h.steer, h.throttle - h.brake + h.ahead], arm = (h: Hands) => [h.aimX, h.aimY];
test("on foot R2 fires, from the hip and in the scope, and moves nothing; on the sled and in the air it is the throttle", () => {
  const { c, press } = controls("pad", "pad"), foot = (i: number) => c.read(i, DT, "foot", true, 0);
  for (const i of [0, 1]) {
    press(i, 7); let h = foot(i); expect(arms(h)).toEqual(["fire"]); expect([...legs(h), ...arm(h)]).toEqual([0, 0, 0, 0]); expect(arms(foot(1 - i))).toEqual([]);
    press(i, 6, 7); h = foot(i); expect(arms(h)).toEqual(["fire", "scope"]); expect([...legs(h), ...arm(h)]).toEqual([0, 0, 0, 0]);
    press(i, 5); expect(arms(foot(i))).toEqual(["fire"]); press(i, 4); expect(arms(foot(i))).toEqual([]);
    press(i, 7); for (const as of ["ride", "fly"] as const) { h = c.read(i, DT, as); expect(arms(h)).toEqual([]); expect(h.throttle).toBe(1); } press(i);
  }
});
test("in the scope the left stick and d-pad walk, the right stick aims, and neither does the other's work", () => {
  const { c, press, pads } = controls("pad", "pad"), foot = () => c.read(0, DT, "foot", true, 0);
  press(0, 6, 7); pads[0].axes = [1, 0, 0, 0]; expect(legs(foot())).toEqual([1, 0]); expect(arm(foot()).map(Math.abs)).toEqual([0, 0]);
  pads[0].axes = [0, -1, 0, 0]; expect(legs(foot())[1]).toBe(1); pads[0].axes = [0, 0, 1, 0]; expect(legs(foot()).map(Math.abs)).toEqual([0, 0]); expect(foot().aimX).toBe(1);
  pads[0].axes = [-1, 0, 0, -1]; const h = foot(); expect(h.steer).toBe(-1); expect(h.aimY).toBe(1); expect(arms(h)).toEqual(["fire", "scope"]);
  pads[0].axes = [0, 0, 0, 0]; press(0, 6, 13); expect(legs(foot())).toEqual([0, -1]); expect(foot().aimY).toBe(0);
});
test("each half of the keyboard walks, aims, scopes and fires at once without touching the other", () => {
  const { c, key, up } = controls("keys", "keys"), settle = (i: number, as: "foot" | "ride" | "fly") => { let h = c.read(i, DT, as); for (let k = 0; k < 30; k++) h = c.read(i, DT, as); return h; };
  for (const k of ["KeyQ", "KeyV", "KeyD", "KeyW", "KeyH", "KeyT"]) key(k);
  const a = settle(0, "foot"); expect(arms(a)).toEqual(["fire", "scope"]); expect(legs(a)).toEqual([1, 1]); expect(arm(a)).toEqual([1, 1]);
  expect(settle(1, "fly")).toMatchObject({ brake: 0, throttle: 0, aimX: 0, fire: false }); key("KeyN"); expect(settle(1, "fly").brake).toBe(1);
  for (const k of ["KeyQ", "KeyV", "KeyD", "KeyW", "KeyH", "KeyT", "KeyN"]) up(k); for (const k of ["Comma", "KeyO", "ArrowLeft", "ArrowDown", "KeyL", "KeyK"]) key(k);
  const b = settle(1, "foot"); expect(arms(b)).toEqual(["fire", "scope"]); expect(legs(b)).toEqual([-1, -1]); expect(arm(b)).toEqual([1, -1]); expect(b.boost).toBe(false); expect(arms(settle(0, "foot"))).toEqual([]); expect(arm(settle(0, "foot"))).toEqual([0, 0]);
  key("Semicolon"); expect(settle(1, "foot").boost).toBe(true); key("KeyG"); expect(arms(settle(0, "foot"))).toEqual([]); expect(settle(0, "foot").aimY).toBe(-1); expect(arms(settle(0, "ride"))).toEqual(["missile"]);
});
test("Free Ride keeps H, L and the aim keys as they were", () => {
  const { c, key } = controls("keys", "keys"); c.combat = false; for (const k of ["KeyH", "KeyL", "KeyT", "KeyI"]) key(k); expect(c.read(1, DT, "fly")).toMatchObject({ brake: 1, boost: true, aimX: 0 }); expect(arm(c.read(0, DT, "foot")).map(Math.abs)).toEqual([0, 0]);
});
test("getting on or off, what is held does nothing until it is let go and pressed again", () => {
  for (const i of [0, 1]) {
    const { c, press } = controls("pad", "pad"), foot = () => c.read(i, DT, "foot", true, 0), ride = () => c.read(i, DT), other = 1 - i;
    press(i, 5, 6, 7); press(other, 7); expect(ride().throttle).toBe(1); c.ignoreHeldTriggers(i); for (let k = 0; k < 5; k++) expect(arms(foot())).toEqual([]); expect(arms(c.read(other, DT, "foot", true, 0))).toEqual(["fire"]);
    press(i, 6); expect(arms(foot())).toEqual([]); press(i, 6, 7); expect(arms(foot())).toEqual(["fire"]); press(i); foot(); press(i, 6, 7); expect(arms(foot())).toEqual(["fire", "scope"]);
    c.ignoreHeldTriggers(i); expect(ride()).toMatchObject({ throttle: 0, brake: 0, fire: false }); press(i); ride(); press(i, 7); expect(ride()).toMatchObject({ throttle: 1, fire: false });
  }
  const { c, key, up } = controls("keys", "keys"); key("KeyG"); key("KeyO"); c.ignoreHeldTriggers(0); key("KeyG", true); expect(c.read(0, DT, "foot").aimY).toBe(0); expect(c.read(1, DT, "foot").fire).toBe(true); up("KeyG"); key("KeyG"); expect(c.read(0, DT, "foot").aimY).toBe(-1);
});
test("the first new trigger pull after dismount fires without an idle frame", () => {
  const { c, press } = controls("pad", "pad");
  press(0, 3); expect(c.read(0, DT).use).toBe(true); c.ignoreHeldTriggers(0);
  press(0, 7); expect(c.read(0, DT, "foot")).toMatchObject({ fire: true, throttle: 0 });
});
test("holding the aim-down key after pausing does not block a new rifle shot", () => {
  const { c, key } = controls("keys", "keys");
  c.clear(); key("KeyG"); expect(c.read(0, DT, "foot").aimY).toBe(-1);
  key("KeyV"); expect(c.read(0, DT, "foot")).toMatchObject({ fire: true, missile: false, aimY: -1 });
});
test("after a pause a rifle trigger that is still down waits for a new pull", () => {
  const { c, press } = controls("pad", "pad"), foot = () => c.read(0, DT, "foot", true, 0); press(0, 7); expect(foot().fire).toBe(true); c.clear(); expect(foot().fire).toBe(false); press(0); foot(); press(0, 7); expect(foot().fire).toBe(true);
});
test("Square, R and Backspace call the sled once per press, only on foot, and R1 with R2 never does", () => {
  const { c, press } = controls("pad", "pad"), foot = () => c.read(0, DT, "foot", true, 0); press(0, 2); expect(c.read(0, DT).reset).toBe(false); expect(foot().reset).toBe(false); press(0); foot(); press(0, 2); expect([foot().reset, foot().reset]).toEqual([true, false]); expect(c.read(1, DT, "foot").reset).toBe(false);
  press(0); foot(); press(0, 5, 7); for (let k = 0; k < 90; k++) expect(foot().reset).toBe(false);
  const keys = controls("keys", "keys"); keys.key("KeyR"); expect(keys.c.read(1, DT, "foot").reset).toBe(false); expect(keys.c.read(0, DT, "foot").reset).toBe(true); keys.key("Backspace"); expect(keys.c.read(1, DT, "foot").reset).toBe(true); expect(keys.c.read(0, DT, "foot").reset).toBe(false);
});
test("the aim stays put when the scope goes up and down, and turns slower in it", () => {
  const aim = { yaw: 2, pitch: 0.6 }; for (const zoom of [0, 0.3, 1, 0.3, 0]) point(aim, 0, 0, zoom, true, DT); expect(aim).toEqual({ yaw: 2, pitch: 0.6 });
  const hip = { yaw: 0, pitch: 0 }, scoped = { yaw: 0, pitch: 0 }; point(hip, 1, 1, 0, false, DT); point(scoped, 1, 1, 1, false, DT); expect(scoped.yaw).toBeGreaterThan(0); expect(scoped.yaw).toBeLessThan(hip.yaw); expect(scoped.pitch).toBeLessThan(hip.pitch);
});
test("a rider with a rifle walks every way without turning, no faster on the slant", () => {
  const hut = { y: height(w, 0, 0), bvh: { shapecast: () => false, raycastFirst: () => null } } as unknown as Cabin, [x, z] = ZONES[0], yaw = 0.7;
  for (const [steer, on] of [[0, 1], [0, -1], [1, 0], [-1, 0], [1, 1], [-1, -1]]) {
    const p = new Walker(w, hut, [], STARTERS[0].look, "rifle"); p.strafing = true; p.put(x, z, yaw); p.face(yaw); for (let k = 0; k < 120; k++) p.step({ ...idle(), steer, throttle: Math.max(0, on), brake: Math.max(0, -on) }, 1 / 240);
    const dx = p.x - x, dz = p.z - z, l = Math.hypot(steer, on); expect(p.yaw).toBe(yaw); expect(p.facing).toBe(yaw); expect((dx * Math.sin(yaw) - dz * Math.cos(yaw)) / Math.hypot(dx, dz)).toBeCloseTo(on / l, 3); expect((dx * Math.cos(yaw) + dz * Math.sin(yaw)) / Math.hypot(dx, dz)).toBeCloseTo(steer / l, 3); expect(p.speed).toBeCloseTo(8.5, 0);
  }
});
test("a sled that is called stands within reach on free ground, or nowhere", () => {
  const me = { x: 10, z: 20, yaw: 1 }, at = beside(me, () => true)!; expect((at.x - me.x) * Math.cos(1) + (at.z - me.z) * Math.sin(1)).toBeLessThan(-2);
  const tight = beside(me, (x, z) => x > me.x + 3 && z > me.z)!; expect(tight.x).toBeGreaterThan(me.x + 3); expect(Math.hypot(tight.x - me.x, tight.z - me.z)).toBeLessThan(4.6); expect(beside(me, () => false)).toBeNull();
});
test("each half of the keyboard has its own weapons, and one keyboard beside a controller has both", () => {
  const { c, key, up } = controls("keys", "keys"); key("KeyV"); key("KeyP"); expect(arms(c.read(0, DT))).toEqual(["fire"]); expect(arms(c.read(1, DT))).toEqual(["missile"]); up("KeyV"); up("KeyP");
  key("KeyQ"); key("Comma"); expect(arms(c.read(0, DT, "foot"))).toEqual(["scope"]); expect(arms(c.read(1, DT))).toEqual(["look"]);
  const mixed = controls("keys", "pad"); mixed.key("KeyO"); expect(arms(mixed.c.read(0, DT))).toEqual(["fire"]); expect(arms(mixed.c.read(1, DT))).toEqual([]);
});
test("a trigger that is still down from a menu or a respawn does nothing until it is let go", () => {
  const { c, press, key, up } = controls("pad", "keys"); press(0, 5); expect(c.read(0, DT).fire).toBe(true); c.disarm(0); expect(c.read(0, DT).fire).toBe(false); press(0); c.read(0, DT); press(0, 5); expect(c.read(0, DT).fire).toBe(true);
  key("KeyV"); expect(c.read(1, DT).fire).toBe(true); c.clear(); key("KeyV", true); expect(c.read(1, DT).fire).toBe(false); expect(c.read(0, DT).fire).toBe(false); up("KeyV"); key("KeyV"); expect(c.read(1, DT).fire).toBe(true);
});
test("outside PvP the same buttons still drift, throw and call for help, and the weapon keys do nothing", () => {
  const { c, press, key } = controls("pad", "keys"); c.combat = false; press(0, 5); expect(arms(c.read(0, DT))).toEqual(["drift"]); press(0, 4); expect(arms(c.read(0, DT))).toEqual(["toss"]); press(0, 5, 7); expect(arms(c.read(0, DT, "foot", false, 0))).toEqual(["reset"]);
  press(0, 6); expect(c.read(0, DT, "foot", true, 0)).toMatchObject({ glass: true, scope: false }); key("KeyV"); key("KeyG"); expect(arms(c.read(1, DT))).toEqual([]);
});

function picture(w = 1280, h = 360, fov = 56, pitch = 0) { const cam = new THREE.PerspectiveCamera(fov, w / h, 0.1, 5000); cam.position.set(0, 2, 0); cam.rotation.x = pitch; cam.updateMatrixWorld(); return { cam, w, h }; }
type Picture = ReturnType<typeof picture>;
const spotted = ({ cam, w, h }: Picture, x: number, y: number, z: number, taken: Box[] = [], lens = false) => foeMark({ at: { x, y, z }, r: 1.5 }, { x: 0, y: 2, z: 0 }, cam, { w, h, taken, scoped: lens });
const arrowDirection = ({ angleFromDown }: { angleFromDown: number }) => [-Math.sin(angleFromDown), Math.cos(angleFromDown)];
const LABEL = { w: 45, h: 14 }, covers = (m: { x: number; y: number }, b: Box) => m.x + LABEL.w > b.l && m.x - LABEL.w < b.r && m.y + LABEL.h > b.t && m.y - LABEL.h < b.b;
const inside = (m: { x: number; y: number }, { w, h }: Picture) => m.x >= LABEL.w && m.x <= w - LABEL.w && m.y >= LABEL.h && m.y <= h - LABEL.h;
test("the opponent in front is marked straight above, clear of the locked reticle, from a step away to the far end of the map", () => {
  const p = picture(1280, 720); for (const far of [8, 12, 24, 60, 163, 900]) {
    const m = spotted(p, 0, 2, -far); expect(m.off).toBe(false); expect(m.far).toBeCloseTo(far, 5); expect(m.x).toBeCloseTo(640, 3); expect(m.y).toBeLessThan(360 - 24 - LABEL.h); expect(m.angleFromDown).toBeCloseTo(0, 5); expect(inside(m, p)).toBe(true);
  }
  expect(360 - spotted(p, 0, 2, -900).y).toBeLessThan(80);
});
test("an opponent who fills the picture is marked beside them, not on them, and the arrow still points at them", () => {
  const p = picture(1280, 360, 12), m = spotted(p, 0, 2, -18), half = 1.5 / 18 * 180 / Math.tan(Math.PI / 30); expect(m.off).toBe(false); expect(inside(m, p)).toBe(true); expect(covers(m, { l: 640 - half, r: 640 + half, t: 0, b: 360 })).toBe(false); expect(Math.sign(arrowDirection(m)[0])).toBe(Math.sign(640 - m.x));
  const near = spotted(picture(), 0, 2, -0.6); expect(near.off).toBe(false); expect(inside(near, p)).toBe(true);
});
test("out of view, the marker waits at the edge they are past and the arrow points there: sides, above, below and behind", () => {
  for (const [w, h] of [[1280, 360], [640, 720], [998, 360]]) {
    const p = picture(w, h), at = (x: number, y: number, z: number) => { const m = spotted(p, x, y, z); expect(m.off).toBe(true); expect(inside(m, p)).toBe(true); return { ...m, to: arrowDirection(m) }; };
    const left = at(-80, 2, -5), right = at(80, 2, -5), up = at(0, 90, -20), low = at(0, -90, -20), back = at(0, 2, 60), backLeft = at(-60, 2, 20), backUp = at(0, 200, 20);
    expect(left.x).toBeLessThan(w * 0.15); expect(left.to[0]).toBeCloseTo(-1, 5); expect(right.x).toBeGreaterThan(w * 0.85); expect(right.to[0]).toBeCloseTo(1, 5);
    expect(up.y).toBeLessThan(h * 0.15); expect(up.to[1]).toBeCloseTo(-1, 5); expect(low.y).toBeGreaterThan(h * 0.85); expect(low.to[1]).toBeCloseTo(1, 5);
    expect(back.y).toBeGreaterThan(h * 0.85); expect(back.to[1]).toBeCloseTo(1, 5); expect(backLeft.x).toBeLessThan(w * 0.5); expect(backLeft.to[0]).toBeLessThan(-0.9); expect(backUp.to[1]).toBeLessThan(-0.9); expect(at(-10, 2, 60).to[1]).toBeGreaterThan(0.9);
  }
});
test("as an opponent goes round behind you the arrow follows without a jump", () => {
  const p = picture(1280, 360, 56, -0.15), way = (a: number) => { const m = spotted(p, Math.sin(a) * 40, 2, -Math.cos(a) * 40); expect(m.off).toBe(true); return arrowDirection(m); };
  let was = way(1.2); expect(was[0]).toBeGreaterThan(0.9); for (let a = 1.21; a < Math.PI * 2 - 1.2; a += 0.01) { const now = way(a); expect(Math.hypot(now[0] - was[0], now[1] - was[1])).toBeLessThan(0.1); was = now; } expect(was[0]).toBeLessThan(-0.9);
});
test("in the scope only the lens counts as in view, and the marker stays by it", () => {
  const p = picture(1280, 360, 12), beyond = spotted(p, 12, 2, -100, [], true); expect(spotted(p, 12, 2, -100).off).toBe(false); expect(beyond.off).toBe(true); expect(arrowDirection(beyond)[0]).toBeCloseTo(1, 5); expect(beyond.x).toBeGreaterThan(640); expect(beyond.x).toBeLessThanOrEqual(820);
  const seen = spotted(p, 3, 2, -100, [], true); expect(seen.off).toBe(false); expect(seen.angleFromDown).toBeCloseTo(0, 5);
});
test("the arrow beside a five-digit range stays inside the pane even when the opponent is far off to one side", () => {
  const p = picture(1320, 364);
  for (const side of [-1, 1]) {
    const m = spotted(p, side * 11000, 2, -1);
    expect(Math.round(m.far * 1.094)).toBeGreaterThan(9999);
    expect(Math.min(m.x, p.w - m.x)).toBeGreaterThanOrEqual(60 + 18);
  }
});
test("the marker covers neither the readouts, the reticle nor the target, in every split and wherever the opponent is", () => {
  for (const split of ["rows", "columns", "stagger"] as const) for (const [, , pw, ph] of panes(2, split, false)) for (const lens of [false, true]) {
    const p = picture(1280 * pw, 720 * ph, lens ? 12 : 56), { w, h } = p, hud: Box[] = [{ l: 0, t: 0, r: 256, b: 100 }, { l: 14, t: h - 230, r: 240, b: h }, { l: w - 230, t: h - 120, r: w, b: h }, { l: w / 2 - 22, r: w / 2 + 22, t: h / 2 - 22, b: h / 2 + 22 }];
    for (let a = 0; a < 64; a++) for (const up of [-20, 0, 4, 30]) for (const far of [12, 40, 200]) {
      const x = Math.sin(a / 32 * Math.PI) * far, z = -Math.cos(a / 32 * Math.PI) * far, m = spotted(p, x, 2 + up, z, hud, lens); expect(inside(m, p)).toBe(true); expect(hud.some(b => covers(m, b))).toBe(false);
    }
  }
});

class Bit {
  kids: (Bit | string)[] = []; attrs: Record<string, string> = {}; style: Record<string, string> = {}; hidden = false; classList = { add() {}, toggle() {} };
  constructor(readonly tag: string) {}
  setAttribute(k: string, v: string) { this.attrs[k] = v; } toggleAttribute(k: string, v: boolean) { if (k === "hidden") this.hidden = v; } addEventListener() {}
  append(...kids: (Bit | string)[]) { this.kids.push(...kids); } replaceChildren(...kids: (Bit | string)[]) { this.kids = kids; }
  all(test: (b: Bit) => boolean): Bit[] { return this.kids.flatMap(k => typeof k === "string" ? [] : [...(test(k) ? [k] : []), ...k.all(test)]); }
  get text(): string { return this.kids.map(k => typeof k === "string" ? k : k.attrs["data-name"] ? `[${k.attrs["data-name"]}]` : k.text).join(""); }
}
function page<T>(build: () => T): T { const had = Object.getOwnPropertyDescriptor(globalThis, "document"); Object.defineProperty(globalThis, "document", { configurable: true, value: { createElement: (t: string) => new Bit(t) } }); try { return build(); } finally { if (had) Object.defineProperty(globalThis, "document", had); else Reflect.deleteProperty(globalThis, "document"); } }
function help(kinds: Scheme[], rows?: typeof HELP, box?: (i: number) => boolean) {
  const rowsOf = page(() => helpTable(kinds, rows, box) as unknown as Bit).all(b => b.tag === "tr").map(r => r.all(b => b.tag === "th" || b.tag === "td").map(c => c.text)); return { head: rowsOf[0].slice(1), row: (what: string) => rowsOf.find(r => r[0].startsWith(what))!.slice(1) };
}
test("the label names the opponent's seat and the yards, and goes away when there is nobody to show", () => page(() => {
  for (const [seat, rival] of [[1, "P2"], [2, "P1"]] as const) {
    const hud = new Hud(`Player ${seat}`, () => {}, seat), [mark] = (hud.root as unknown as Bit).all(b => b.attrs.class === "foe"); expect(mark.hidden).toBe(true);
    hud.foe(spotted(picture(), 0, 2, -163)); expect(mark.hidden).toBe(false); expect(mark.text).toBe(`${rival}178 yd`); hud.foe(null); expect(mark.hidden).toBe(true);
  }
}));
test("the PvP help names each rider's own buttons, whichever seat has the Xbox controller", () => {
  const { head, row } = help(["pad", "pad"], FIGHT, i => i === 1); expect(head).toEqual(["1: PS5 controller", "2: Xbox controller"]);
  expect(row("On foot: fire")).toEqual(["[R2], also [R1]", "[RT], also [RB]"]); expect(row("On foot: scope")).toEqual(["[L2]", "[LT]"]); expect(row("Sled and air: missile")).toEqual(["[L1]", "[LB]"]); expect(row("On foot: jump")).toEqual(["[Cross]", "[A]"]); expect(row("On foot: run")).toEqual(["[Circle]", "[B]"]); expect(row("Get off")).toEqual(["[Triangle]", "[Y]"]); expect(row("On foot: bring")).toEqual(["[Square]", "[X]"]); expect(row("On foot: aim")).toEqual(["[R] right stick", "[R] right stick"]);
  expect(help(["pad", "pad"], FIGHT, i => i === 0).head).toEqual(["1: Xbox controller", "2: PS5 controller"]);
});
test("the PvP help shows both halves of the keyboard, also to one rider who has both", () => {
  const two = help(["keys", "keys"], FIGHT, () => false); expect(two.head).toEqual(["1: Keyboard", "2: Keyboard"]); expect(two.row("On foot: aim")).toEqual(["[T] [G] [F] [H]", "[I] [K] [J] [L]"]);
  const one = help(["pad", "keys"], FIGHT, i => i === 0); expect(one.head).toEqual(["1: Xbox controller", "2: Keyboard", "or"]); expect(one.row("On foot: fire")).toEqual(["[RT], also [RB]", "[V]", "[O]"]);
});
test("the right half brakes in the air with N in PvP and with H everywhere else, and the usual help is as it was", () => {
  expect(help(["keys", "keys"], FIGHT, () => false).row("Flying: engine")).toEqual(["[X], [Z], [Left Shift]", "[J], [N], [Right Shift]"]); const usual = help(["keys", "keys"]); expect(usual.row("Flying: engine")).toEqual(["[X], [Z], [Left Shift]", "[J], [H], [Right Shift]"]); expect(HELP.flat().join()).not.toContain("PvP");
  expect(help(["pad", "pad"]).head).toEqual(["1: PS5 controller", "2: PS5 controller"]); expect(help(["pad", "keys"]).head).toEqual(["PS5 controller", "Keyboard", "or"]);
});
