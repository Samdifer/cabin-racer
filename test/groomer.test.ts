import { expect, test } from "bun:test";
import { gunzipSync } from "bun";
import { Groomer } from "../src/groomer";
import { LEVELS } from "../src/levels";
import { DT, makeSled, Sim } from "../src/sim";
import { nearest, STEP } from "../src/track";
import { wrapAngle } from "../src/util";
import { buildWorld, height } from "../src/world";

const worlds = await Promise.all(LEVELS.map(async L => { const g = gunzipSync(new Uint8Array(await Bun.file(`${import.meta.dir}/../assets/${L.survey}.bin`).arrayBuffer())); return buildWorld(g.buffer.slice(g.byteOffset, g.byteOffset + g.byteLength) as ArrayBuffer, L); }));
const path = (w: (typeof worlds)[number]) => (w.level.slide ? nearest(w.track, w.level.slide[0], -w.level.slide[1]) : null);

test("she gets round every track, on the snow, inside the poles, without lurching", () => {
  for (const w of worlds) {
    const k = new Groomer(w, null), t = w.track; k.reset(true); let last = k.yaw, tilt = 0, turn = 0, over = 0, under = 0, gone = 0;
    for (let i = 0; i < t.length / 0.8 + 5; i++) { const was = k.along; k.update(0.1, 0, [], [], null); gone += (k.along - was + t.length) % t.length; turn = Math.max(turn, Math.abs(wrapAngle(k.yaw - last))); last = k.yaw; const g = height(w, k.at.x, k.at.z); over = Math.max(over, k.at.y - g); under = Math.max(under, g - k.at.y); tilt = Math.max(tilt, Math.abs(k.group.children[0].rotation.x)); expect(k.hazard.side + 2.8).toBeLessThan(t.half[Math.floor(k.along / STEP) % t.n] + 1.2); }
    console.log(w.level.id, `turn ${turn.toFixed(2)} tilt ${tilt.toFixed(2)} over ${over.toFixed(1)} under ${under.toFixed(1)}`); expect(gone).toBeGreaterThan(t.length); expect(turn).toBeLessThan(0.12); expect(tilt).toBeLessThan(0.8); expect(under).toBeLessThan(0.5); expect(over).toBeLessThan(2.6);
  }
});
test.each(worlds.map(w => [w.level.id, w] as const))("%s: rivals get past her", (_, w) => {
  let near = 0; for (let r = 0; r < 3; r++) { const s = new Sim(w), k = new Groomer(w, path(w)); k.reset(true); s.solids.push(...k.solids); s.hazards = [k.hazard]; const all = Array.from({ length: 6 }, (_, i) => makeSled(i, { lane: ((i * 5 + r) % 7) - 3, skill: 0.95 + r * 0.01 })); s.startRace(all, 2);
    for (let i = 0; i < 280 / DT && !all.every(q => q.done); i++) { s.step([]); if (i % 2) k.update(DT * 2, 0, [], [], null); for (const e of s.events.splice(0)) if (e.name === "wreck" && Math.hypot(e.x - k.at.x, e.z - k.at.z) < 12) near++; }
    expect(all.every(q => q.done > 0)).toBe(true); } console.log(w.level.id, "wrecks on her in three races", near); expect(near).toBeLessThan(6);
});
test("she stops for people, sounds the horn, and you can jump over her", () => {
  const w = worlds[0], k = new Groomer(w, null), s = new Sim(w), me = makeSled(0, { human: 0 }); let horns = 0; k.onHorn = () => horns++; k.reset(true); const spot = { x: k.at.x + Math.sin(k.yaw) * 10, z: k.at.z - Math.cos(k.yaw) * 10, speed: 0 }, from = k.along;
  for (let i = 0; i < 60; i++) k.update(DT, 0, [spot], [], null); expect(k.waiting).toBe(true); expect(k.along).toBe(from); expect(horns).toBe(1); for (let i = 0; i < 60; i++) k.update(DT, 0, [], [], null); expect(k.along).toBeGreaterThan(from + 3);
  s.startRide([me]); s.solids = k.solids; const hit = (up: number) => { s.put(me, k.at.x, k.at.z, k.yaw); me.y = k.at.y + up; me.grounded = false; s.events.length = 0; s.step([]); return Math.hypot(me.x - k.at.x, me.z - k.at.z); }; expect(hit(6)).toBeLessThan(0.5); expect(hit(1)).toBeGreaterThan(1);
});
test("she waits short of the avalanche, and goes on when nobody is looking", () => {
  const w = worlds.find(q => q.level.slide)!, at = path(w)! * STEP, k = new Groomer(w, path(w)); k.reset(true); const past = k.along; expect(past).toBeGreaterThan(at + 60); k.along = at - 100; const watcher = { x: k.at.x, z: k.at.z, speed: 9 }; watcher.x = w.track.x[path(w)! - 80]; watcher.z = w.track.z[path(w)! - 80];
  for (let i = 0; i < 90; i++) k.update(0.1, 0, [watcher], [], null); expect(k.waiting).toBe(true); expect(k.along).toBeLessThan(at - 60); for (let i = 0; i < 4; i++) k.update(0.1, 0, [], [], null); expect(k.along).toBeGreaterThan(at + 60);
});

test("the driver steps out, both riders can take turns, and a reset restores the route", () => {
  const k = new Groomer(worlds[0], null); k.reset(true,true);
  const { x,z } = k.at;
  expect(k.board(1,x,z)).toBe(false);
  expect(k.ask(x+20,z)).toBe(false);
  expect(k.ask(x,z)).toBe(true);
  expect(k.seat.visible).toBe(false);
  expect(k.board(1,x,z)).toBe(true);
  expect(k.board(0,x,z)).toBe(false);
  expect(k.ask(x,z)).toBe(false);
  k.exit(); k.update(1,1,[],[],null);
  expect(k.at.x).toBe(x);
  expect(k.board(0,x,z)).toBe(true);
  k.reset(true); expect(k.driver).toBe(null); expect(k.occupied).toBe(true);
});

test("blade and tiller latch once per press, forward travel lays rows, reverse breaks them", () => {
  const k = new Groomer(worlds[0], null); k.reset(true,true);
  k.ask(k.at.x,k.at.z); k.board(0,k.at.x,k.at.z);
  const drive = (n: number, changes = {}) => {
    for(let j=0;j<n;j++) k.drive(DT,{throttle:0,brake:0,steer:0,boost:false,drift:false,...changes},[],null);
  };
  const shown = () => k.group.children[1].type === "Mesh" && k["cord"].geometry.getAttribute("lay").getY(0)>0;
  drive(1); drive(10,{toss:true});
  expect(k.bladeDown).toBe(false); expect(k.tillerDown).toBe(true);
  drive(10,{drift:true}); expect(k.tillerDown).toBe(false); expect(shown()).toBe(false);
  drive(1); drive(100,{throttle:1,drift:true});
  expect(k.speed).toBeGreaterThan(1); expect(shown()).toBe(true);
  drive(200,{brake:1}); expect(k.speed).toBeLessThan(-1); expect(shown()).toBe(false);
  drive(100); const angle = k.yaw; drive(60,{steer:1});
  expect(Math.abs(wrapAngle(k.yaw-angle))).toBeGreaterThan(.1);
});
