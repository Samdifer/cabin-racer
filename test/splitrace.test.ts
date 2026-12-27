import { afterEach, expect, test } from "bun:test";
import { gunzipSync } from "bun";
import * as THREE from "three";
import type { Cabin } from "../src/cabin";
import { type Choice, Controls } from "../src/input";
import { LEVELS } from "../src/levels";
import { mount, Rig, unload } from "../src/rig";
import { STARTERS } from "../src/rider";
import { DT, idle, makeSled, Sim } from "../src/sim";
import { results } from "../src/ui";
import { Walker } from "../src/walk";
import { buildWorld, edge, height } from "../src/world";

const g = gunzipSync(new Uint8Array(await Bun.file(`${import.meta.dir}/../assets/world.bin`).arrayBuffer())), w = buildWorld(g.buffer.slice(g.byteOffset, g.byteOffset + g.byteLength) as ArrayBuffer, LEVELS[0]), t = w.track;

function lastMetres(rival = false) {
  const sim = new Sim(w), a = makeSled(0, { human: 0 }), b = makeSled(1, { human: 1 }), c = makeSled(2);
  sim.startRace(rival ? [a, b, c] : [a, b], 1); sim.phase = "run"; sim.time = 90;
  for (const s of rival ? [a, c] : [a]) { sim.place(s, t.n - 4, s.id); s.laps = 0; s.passed = t.gates.length; s.lapAt = 2; s.score = 880; s.vx = t.tx[t.n - 4] * 45; s.vz = t.tz[t.n - 4] * 45; }
  sim.place(b, 200, 0); b.laps = 0; b.passed = 1; b.lapAt = 2;
  for (let k = 0; k < 120 && !a.done; k++) sim.step([idle(), idle()]);
  expect(a.done).toBeGreaterThan(90); expect(sim.phase).toBe("run"); return { sim, a, b, c };
}
const card = ({ best, laps, done, score, s, passed, lapAt }: ReturnType<typeof makeSled>) => ({ best, laps, done, score, s, passed, lapAt });

test("the lap, time and points of whoever has finished stay as they were at the line, while the sled rides on", () => {
  const { sim, a, b, c } = lastMetres(true); for (let k = 0; k < 120 && !c.done; k++) sim.step([idle(), idle()]);
  const mine = card(a), theirs = card(c); let far = 0;
  for (let k = 0; k < 200 / DT; k++) { const was = a.along; sim.step([idle(), idle()]); far += a.along !== was ? 1 : 0; if (k % 600 === 0) sim.toss(a); }
  expect(far).toBeGreaterThan(1000); expect(card(a)).toEqual(mine); expect(card(c)).toEqual(theirs); expect(b.done).toBe(0); expect(sim.phase).toBe("run");
});
test("the other rider can go on to a full finish", () => {
  const { sim, a, b } = lastMetres(); expect(sim.unfinished).toBe(true); const first = a.done;
  sim.place(b, t.n - 4, 0); b.passed = t.gates.length; b.vx = t.tx[t.n - 4] * 45; b.vz = t.tz[t.n - 4] * 45;
  for (let k = 0; k < 120 && !b.done; k++) sim.step([idle(), idle()]);
  expect(b.done).toBeGreaterThan(first); expect(sim.phase).toBe("over"); expect(sim.unfinished).toBe(false); expect([a.place, b.place]).toEqual([1, 2]);
});
test("ending the race early is for one finisher and one straggler only, who gets no time, lap or points for coasting on", () => {
  const alone = new Sim(w), solo = makeSled(0, { human: 0 }); alone.startRace([solo], 1); alone.phase = "run"; alone.end(); expect(alone.phase).toBe("run");
  const { sim, b } = lastMetres(); sim.place(b, t.n - 4, 0); b.passed = t.gates.length; b.score = 300; b.vx = t.tx[t.n - 4] * 45; b.vz = t.tz[t.n - 4] * 45;
  sim.end(); expect(sim.phase).toBe("over"); const was = card(b);
  for (let k = 0; k < 5 / DT; k++) sim.step([idle(), idle()]); expect(card(b)).toEqual(was); expect(b.done).toBe(0); expect(b.best).toBe(0); expect(sim.events.filter(e => e.name === "finish" && e.sled === b)).toEqual([]);
});
const globals = ["document", "window", "matchMedia"].map(k => [k, Object.getOwnPropertyDescriptor(globalThis, k)] as const);
const devices = ["getGamepads", "maxTouchPoints"].map(k => [k, Object.getOwnPropertyDescriptor(navigator, k)] as const);
afterEach(() => {
  for (const [k, d] of globals) if (d) Object.defineProperty(globalThis, k, d); else Reflect.deleteProperty(globalThis, k);
  for (const [k, d] of devices) if (d) Object.defineProperty(navigator, k, d); else Reflect.deleteProperty(navigator, k);
});
test("the results say DNF for a player who stopped, and give no time, lap or place", () => {
  class Bit { kids: (Bit | string)[] = []; append(...k: (Bit | string)[]) { this.kids.push(...k); } setAttribute() {} toggleAttribute() {} addEventListener() {} get text(): string { return this.kids.map(k => typeof k === "string" ? k : k.text).join("|"); } }
  Object.assign(globalThis, { document: { createElement: () => new Bit() } });
  const row = { points: 10, human: true }, sheet = results([{ ...row, name: "Ann", time: 88, best: 88 }, { ...row, name: "Moe", human: false, time: 0, best: 0 }, { ...row, name: "Bob", time: 0, best: 0 }], "", [], () => {}, () => {}) as unknown as Bit;
  expect(sheet.text).toMatch(/3?\|?–\|Bob\|DNF\|10\|–/); expect(sheet.text).toContain("2|Moe|On the trail"); expect(sheet.text.match(/DNF/g)).toHaveLength(1);
});

function seats(want: Choice, ...ids: string[]) {
  const pads: ({ index: number; id: string; connected: boolean; mapping: string } | null)[] = [], put = (index: number, id = "DualSense") => { pads[index] = { index, id, connected: true, mapping: "standard" }; }; ids.forEach((id, i) => put(i, id));
  Object.assign(globalThis, { window: { addEventListener() {} }, document: { body: { classList: { toggle() {}, remove() {} } } }, matchMedia: () => ({ matches: false }) });
  Object.defineProperty(navigator, "getGamepads", { configurable: true, value: () => pads }); Object.defineProperty(navigator, "maxTouchPoints", { configurable: true, value: 0 });
  const c = new Controls(); c.want = want; const read = () => { const kinds = c.plan(2); return kinds.map((k, i) => c.padOf(i)?.index ?? k); };
  return { c, put, pull: (i: number) => { pads[i] = null; }, read };
}
test("a controller that drops out leaves the other one where it is, and comes back to its own rider", () => {
  const { c, put, pull, read } = seats([null, null], "DualSense", "Xbox"); expect(read()).toEqual([0, 1]); c.playing = true;
  pull(1); expect(read()).toEqual([0, "keys"]); c.playing = false; expect(read()).toEqual([0, "keys"]); c.playing = true; put(1, "Xbox"); expect(read()).toEqual([0, 1]);
  pull(0); expect(read()).toEqual(["keys", 1]); put(3); expect(read()).toEqual([3, 1]);
  pull(3); pull(1); expect(read()).toEqual(["keys", "keys"]); put(0, "Xbox"); expect(read()).toEqual(["keys", 0]); put(1); expect(read()).toEqual([1, 0]);
});
test("two controllers first seen in the same frame go to P1 and P2 in index order", () => {
  const { c, read, put, pull } = seats([null, null]);
  c.playing = true;
  expect(read()).toEqual(["keys", "keys"]);
  put(0);
  put(1);
  expect(read()).toEqual([0, 1]);
  pull(1);
  expect(read()).toEqual([0, "keys"]);
});
test("one controller still goes to player 2, a second one never takes it away, and a pick of the keyboard stands", () => {
  const one = seats([null, null], "DualSense"); expect(one.read()).toEqual(["keys", 0]); one.c.playing = true; expect(one.read()).toEqual(["keys", 0]); one.put(1); expect(one.read()).toEqual([1, 0]);
  const typing = seats(["keys", null], "DualSense"); typing.read(); typing.c.playing = true; typing.read(); typing.put(1); expect(typing.read()).toEqual(["keys", 0]);
  typing.c.want[0] = "pad"; typing.c.want[1] = "keys"; expect(typing.read()).toEqual([0, "keys"]);
});
test("back in the menu the seats are shared out afresh", () => {
  const { c, pull, read } = seats([null, null], "DualSense", "DualSense"); read(); c.playing = true; pull(1); expect(read()).toEqual([0, "keys"]); c.playing = false; c.leave(); expect(read()).toEqual(["keys", 0]);
});

function past(n: number, side: number) {
  const sim = new Sim(w), s = makeSled(0, { human: 0 }), k = t.gates[n]; sim.startRace([s], 2); sim.phase = "run"; s.laps = n ? 0 : 1; s.passed = n || t.gates.length;
  const go = (off: number, way = 1) => { sim.place(s, k - 2 * way, off); s.vx = t.tx[k] * 42 * way; s.vz = t.tz[k] * 42 * way; for (let i = 0; i < 24; i++) sim.step([idle()]); return { score: s.score, passed: s.passed, chimes: sim.events.filter(e => e.name === "gate" && !e.wide).length }; }; return { first: go(side), go };
}
test("a gate pays between its beams only, and a wide pass still counts as past", () => {
  for (let n = 1; n < t.gates.length; n++) for (const way of [-1, 1]) {
    const beam = t.half[t.gates[n]] + 1.6; expect(past(n, way * (beam - 0.5)).first).toEqual({ score: 100, passed: n + 1, chimes: 1 }); expect(past(n, way * (beam + 0.5)).first).toEqual({ score: 0, passed: n + 1, chimes: 0 });
  }
  const wide = past(1, 20); expect(wide.first).toEqual({ score: 0, passed: 2, chimes: 0 }); expect(wide.go(0, -1).score).toBe(0); expect(wide.go(0)).toEqual({ score: 0, passed: 2, chimes: 0 });
  expect(past(0, 0).first.chimes).toBe(0);
});

test("nobody walks, runs or skis off the map, and everybody can turn back", () => {
  const cabin = { y: height(w, 0, 0), bvh: { shapecast: () => false, raycastFirst: () => null }, leafBox: () => new THREE.Box3() } as unknown as Cabin;
  for (const skis of [false, true]) for (const boost of [false, true]) {
    const p = new Walker(w, cabin, [], STARTERS[0].look); p.put(0, 893, Math.PI); p.ski(skis); let far = 0; if (skis) p.vz = 40;
    for (let k = 0; k < 45 / DT; k++) { p.step({ ...idle(), throttle: 1, boost }, DT); far = Math.max(far, edge(w, p.x, p.z).past); }
    expect(far).toBeLessThanOrEqual(70.001); p.put(0, w.z0 + w.cell * w.rows - 50, 0); p.ski(skis); const z = p.z; for (let k = 0; k < 3 / DT; k++) p.step({ ...idle(), throttle: 1, boost }, DT); expect(p.z).toBeLessThan(z - 5);
  }
});

test("a horse gives its own buffers back, and leaves the shapes and colours everybody shares", () => {
  const kit = {} as Parameters<typeof mount>[0], look = STARTERS[0].look, freed: string[] = [], watch = (root: THREE.Object3D) => { let n = 0; root.traverse(o => { if (!(o instanceof THREE.Mesh)) return; if (o instanceof THREE.InstancedMesh) { n++; o.addEventListener("dispose", () => freed.push("buffer")); } o.geometry.addEventListener("dispose", () => freed.push("shape")); for (const m of [o.material].flat()) m.addEventListener("dispose", () => freed.push("colour")); }); return n; };
  const rig = new Rig(makeSled(0), kit, w, look, 0xffffff, true); expect(watch(rig.group)).toBe(4); rig.dispose(); expect(freed).toEqual(Array(4).fill("buffer"));
  freed.length = 0; const shown = new THREE.Group().add(...mount(kit, "Aspen", 0xff0000, 0xffffff, look, true).all); expect(watch(shown)).toBe(4); unload(shown); expect(freed).toEqual(Array(4).fill("buffer"));
});
