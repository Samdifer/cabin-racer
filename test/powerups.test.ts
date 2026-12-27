import { afterEach, beforeEach, expect, test } from "bun:test";
import * as THREE from "three";
import { crouch } from "../src/figure";
import type { Fx } from "../src/fx";
import type { Pickup, PowerKind, PowerState } from "../src/power";
import { FAR, glow, headAt, MODELS, Powerups, ROOM } from "../src/powerups";
import { type Ball, makeSled, type Sled } from "../src/sim";
import { Hud } from "../src/ui";
import { N, SQUARE, type World } from "../src/world";

const flat = { ...SQUARE, h: new Float32Array(N * N) } as World, KINDS = ["pin", "smore", "gold"] as const;
const row = (z: number, r = 0): Pickup[] => KINDS.map((kind, i) => ({ row: r, kind, x: i * 4 - 4, y: 1.4, z }));
const camera = () => { const c = new THREE.PerspectiveCamera(); c.position.set(0, 4, 0); c.updateMatrixWorld(); return c; };
/** Items, bases, helmets, halos and pinned balls that would be drawn. */
const drawn = (p: Powerups) => p.group.children.map(o => { const m = o as THREE.InstancedMesh; return m.visible ? m.count : 0; });
const course = (pickups: Pickup[], taken: Sled[] = []) => ({ pickups, available: (s: Sled) => !taken.includes(s) });

test("a rider who took a row stops seeing it while the other rider still does", () => {
  const show = new Powerups(flat), a = makeSled(0, { human: 0 }), b = makeSled(1, { human: 1 }), sim = course(row(-60), [a]);
  show.show(sim, a, camera(), 0); expect(drawn(show)).toEqual([0, 0, 0, 0, 0, 0, 0]);
  show.show(sim, b, camera(), 0); expect(drawn(show)).toEqual([1, 1, 1, 3, 0, 0, 0]);
  show.show(sim, null, camera(), 0); expect(drawn(show)).toEqual([0, 0, 0, 0, 0, 0, 0]);
});
test("only items ahead and near enough are drawn, never more than there is room for, at a fixed cost", () => {
  const show = new Powerups(flat), s = makeSled(0), parts = [...show.group.children];
  show.show(course([...row(40), ...row(-FAR - 50)]), s, camera(), 0); expect(drawn(show)[3]).toBe(0);
  show.show(course(Array.from({ length: 80 }, (_, k) => row(-20 - k * 5)).flat()), s, camera(), 0); expect(drawn(show)).toEqual([ROOM, ROOM, ROOM, ROOM * 3, 0, 0, 0]);
  expect(show.group.children).toEqual(parts); for (const k of KINDS) expect(MODELS[k]().index!.count / 3).toBeLessThan(700);
});
test("an item floats where it is taken, above its base on the trail or below it in the sky", () => {
  const show = new Powerups(flat), s = makeSled(0), m = new THREE.Matrix4(), at = (i: number) => { (show.group.children[i] as THREE.InstancedMesh).getMatrixAt(0, m); return new THREE.Vector3().setFromMatrixPosition(m); };
  const one = (y: number) => show.show(course([{ row: 0, kind: "gold", x: 3, y, z: -30 }]), s, camera(), 0);
  one(1.4); expect(at(2).x).toBeCloseTo(3); expect(Math.abs(at(2).y - 1.4)).toBeLessThan(0.13); expect(at(3).y).toBeCloseTo(0.16); one(80); expect(at(3).y).toBeGreaterThan(74); expect(at(3).y).toBeLessThan(79);
});

const wearer = (s: Sled) => { const group = new THREE.Group(), rider = new THREE.Mesh(); group.add(rider); return { s, group, rider }; };
const spy = () => { const puffs: number[] = []; return { puffs, fx: { puff: (...a: number[]) => { puffs.push(a[8]); }, bricks() {} } as unknown as Fx }; };
const powered = (id: number, more: Partial<PowerState>) => { const s = makeSled(id); Object.assign(s.power, more); return s; };
test("a golden rider is marked for everybody and goes back to normal when it ends, at the finish, in a wreck and on foot", () => {
  const show = new Powerups(flat), { fx, puffs } = spy(), s = powered(0, { gold: 7 }), r = wearer(s), plain = wearer(makeSled(1)), marks = () => { show.update([r, plain], [], 0.1, 1, fx); return drawn(show).slice(4, 6); }, kids = r.rider.children.length;
  expect(marks()).toEqual([1, 1]); expect(puffs.length).toBeGreaterThan(5); expect(r.rider.children.length).toBe(kids);
  s.done = 50; expect(marks()).toEqual([0, 0]); s.done = 0; s.dead = 1; expect(marks()).toEqual([0, 0]); s.dead = 0; r.rider.visible = false; expect(marks()).toEqual([0, 0]); r.rider.visible = true; expect(marks()).toEqual([1, 1]);
  s.power.gold = 0; expect(marks()).toEqual([0, 0]); s.power.gold = 3; marks(); show.update([], [], 0.1, 1, fx); expect(drawn(show)).toEqual([0, 0, 0, 0, 0, 0, 0]);
});
test("gold is steady until 1.5 seconds are left, then dies away", () => {
  expect([7, 3, 1.5].map(glow)).toEqual([1, 1, 1]); for (const t of [1.4, 1, 0.5, 0.1]) { expect(glow(t)).toBeLessThanOrEqual(t / 1.5); expect(glow(t)).toBeGreaterThan(0); } expect(glow(0)).toBe(0);
});
test("the helmet stays on the head of a rider who tucks at speed", () => {
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute([0, 2.83, 0], 3)); crouch(g); const low = g.morphAttributes.position![0], at = (k: number) => new THREE.Vector3().setFromMatrixPosition(headAt(k, new THREE.Matrix4()));
  expect(at(0).toArray()).toEqual([0, expect.closeTo(2.83), 0]); expect(at(1).y).toBeCloseTo(low.getY(0)); expect(at(1).z).toBeCloseTo(low.getZ(0));
});
test("only pinned snowballs carry the pin, a long boost leaves sparks, and a pause adds nothing", () => {
  const show = new Powerups(flat), { fx, puffs } = spy(), by = makeSled(0), ball = (pinned?: boolean): Ball => ({ x: 0, y: 2, z: 0, vx: 0, vy: 0, vz: 0, left: 1, blast: 3, by, aim: null, pinned });
  show.update([], [ball(), ball(true), ball(true)], 0.1, 1, fx); expect(drawn(show)[6]).toBe(2);
  const r = wearer(powered(1, { extended: true })); show.update([r], [], 0.1, 1, fx); expect(puffs.length).toBeGreaterThan(2); expect(new Set(puffs)).toEqual(new Set([2])); expect(drawn(show)).toEqual([0, 0, 0, 0, 0, 0, 0]);
  const was = puffs.length; show.update([r], [], 0, 1, fx); expect(puffs.length).toBe(was);
});

class Bit {
  kids: (Bit | string)[] = []; names = new Set<string>(); hidden = false; style: Record<string, unknown> = { setProperty() {} };
  append(...k: (Bit | string)[]) { this.kids.push(...k); } replaceChildren(...k: (Bit | string)[]) { this.kids = k; } addEventListener() {}
  setAttribute(k: string, v: string) { if (k === "class") this.names = new Set(v.split(" ")); } toggleAttribute(k: string, v: boolean) { if (k === "hidden") this.hidden = v; }
  get classList() { const c = this.names; return { contains: (k: string) => c.has(k), toggle: (k: string, v: boolean) => { if (v) c.add(k); else c.delete(k); } }; }
  get all(): Bit[] { return this.kids.flatMap(k => (typeof k === "string" ? [] : [k, ...k.all])); } get text(): string { return this.kids.map(k => (typeof k === "string" ? k : k.text)).join(""); }
  find(k: string) { return this.all.find(b => b.names.has(k))!; }
}
const page = Object.getOwnPropertyDescriptor(globalThis, "document");
beforeEach(() => { Object.assign(globalThis, { document: { createElement: () => new Bit() } }); }); afterEach(() => { if (page) Object.defineProperty(globalThis, "document", page); else Reflect.deleteProperty(globalThis, "document"); });
test("each rider's own stock shows by their speed, counts down and is put away", () => {
  const [a, b] = ([1, 2] as const).map(n => { const hud = new Hud(`Rider ${n}`, () => {}, n), root = hud.root as unknown as Bit; return { hud, root, on: () => KINDS.filter((k: PowerKind) => !root.all.find(e => e.names.has("chip") && e.names.has(k))!.hidden) }; });
  const p = powered(0, { pins: 3, pinTime: 20, primed: true, gold: 7 }).power, chip = (k: PowerKind) => a.root.all.find(e => e.names.has("chip") && e.names.has(k))!;
  a.hud.power(p, "[F]"); b.hud.power(powered(1, {}).power, "[K]"); expect([a.on(), b.on()]).toEqual([["pin", "smore", "gold"], []]);
  expect(chip("pin").text).toBe("×3 · 20 s F"); expect(chip("smore").text).toBe("Boost ready"); expect(chip("gold").text).toBe("7 s"); expect(chip("gold").names.has("last")).toBe(false);
  Object.assign(p, { pins: 1, pinTime: 5, primed: false, extended: true, gold: 1.4 }); a.hud.power(p, "[F]"); expect(chip("pin").text).toBe("×1 · 5 s F"); expect(a.root.find("pin-left").style.transform).toBe("scaleX(0.25)"); expect(chip("smore").text).toBe("Long boost"); expect(chip("gold").names.has("last")).toBe(true);
  a.hud.power(null, "[F]"); expect(a.on()).toEqual([]);
});
