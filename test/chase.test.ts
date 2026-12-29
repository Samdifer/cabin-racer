import { expect, test } from "bun:test";
import { gunzipSync } from "bun";
import { PerspectiveCamera, Vector3 } from "three";
import { Flight } from "../src/flight";
import { AHEAD } from "../src/gaze";
import { LEVELS } from "../src/levels";
import { Chase, Sky } from "../src/rig";
import { DT, idle, makeSled, MPH, Sim, type Sled } from "../src/sim";
import { STUNTS } from "../src/stunts";
import { buildWorld, height } from "../src/world";

const g = gunzipSync(new Uint8Array(await Bun.file(`${import.meta.dir}/../assets/${LEVELS[0].survey}.bin`).arrayBuffer()));
const w = buildWorld(g.buffer.slice(g.byteOffset, g.byteOffset + g.byteLength) as ArrayBuffer, LEVELS[0]);
const x = 300, z = -620, HEAD = 2.5, DEG = 180 / Math.PI;
function view(o: { mph?: number; steep?: boolean; high?: number; aspect?: number; gaze?: typeof AHEAD; dead?: number; intro?: number; back?: boolean }) {
  const cam = new PerspectiveCamera(), chase = new Chase(cam, w), s = makeSled(0, { human: 0, x, z, y: height(w, x, z), grounded: true, vz: -(o.mph ?? 0) / MPH, dead: o.dead ?? 0 }), at = new Vector3(s.x, s.y, s.z);
  if (o.steep !== undefined) chase.steep = o.steep; chase.high = o.high ?? 0;
  for (let k = 0; k < 240; k++) chase.update(at, 0, s, 1 / 60, o.aspect ?? 1.8, o.back ?? false, 0, o.intro ?? 0, o.gaze);
  cam.updateMatrixWorld(); const down = -Math.asin(cam.getWorldDirection(new Vector3()).y) * DEG, on = (ahead: number, up: number) => new Vector3(x, s.y + up, z - ahead).project(cam);
  return { down, on, half: cam.fov / 2, at: cam.position.toArray() };
}

test("on the road the camera looks 5 to 10 degrees further down, alone and in split screen, on sleds and horses", () => {
  for (const mph of [0, 50, 100, 250, 400, 500]) for (const aspect of [0.9, 1.8, 3.6]) for (const high of [0, 0.9]) {
    const o = { mph, aspect, high }, now = view(o), was = view({ ...o, steep: false }), why = JSON.stringify(o);
    expect(now.down - was.down, why).toBeGreaterThan(5); expect(now.down - was.down, why).toBeLessThan(10);
    expect(now.on(0, HEAD).x, why).toBeCloseTo(0, 5); expect(now.on(0, HEAD).y, why).toBeGreaterThan(-1); expect(now.down, why).toBeLessThan(now.half);
    for (const far of [20, 50]) expect(now.on(far, 0).y - now.on(0, HEAD).y, why).toBeGreaterThan(was.on(far, 0).y - was.on(0, HEAD).y);
  }
});

test("looking around keeps its range and comes back to the same view", () => {
  const sweep = (steep: boolean) => view({ mph: 60, steep, gaze: { yaw: 0.5, pitch: -0.8 } }).down - view({ mph: 60, steep, gaze: { yaw: 0.5, pitch: 0.7 } }).down;
  expect(sweep(true)).toBeGreaterThanOrEqual(sweep(false)); expect(view({ mph: 60, gaze: { yaw: 0, pitch: 0.7 } }).down).toBeLessThan(-20);
  expect(view({ mph: 60, gaze: { yaw: 0, pitch: 0 } }).at).toEqual(view({ mph: 60 }).at);
});

test("PvP, a crash and the start of the countdown look as they did", () => {
  expect(view({ steep: false, high: 1.2 }).down).toBeCloseTo(Math.atan(3.4 / 16.4) * DEG, 3);
  for (const o of [{ dead: 1 }, { intro: 1 }]) expect(view(o).at).toEqual(view({ ...o, steep: false }).at);
});

const v = gunzipSync(new Uint8Array(await Bun.file(`${import.meta.dir}/../assets/valley.bin`).arrayBuffer())), lake = buildWorld(v.buffer.slice(v.byteOffset, v.byteOffset + v.byteLength) as ArrayBuffer, STUNTS[0]);
function ride(fast: boolean) {
  const sim = new Sim(lake), s = makeSled(0, { human: 0, tuned: fast }), run: Sled[] = []; sim.fast = fast; sim.startRace([s], 1); sim.phase = "run"; sim.count = 0;
  for (let k = 0; k < 60 / DT && s.s < 1600; k++) { sim.step([{ ...idle(), throttle: 1 }]); sim.events.splice(0); if (k % 2) run.push({ ...s }); }
  expect(s.s).toBeGreaterThanOrEqual(1600); return run;
}
const rides = [false, true].map(ride);
function giant(fast: boolean, jump: number) {
  const t = lake.track, sim = new Sim(lake), s = makeSled(0, { human: 0, tuned: fast }), run: Sled[] = [], from = t.jumps[jump] - 100, v = (fast ? 320 : 180) / MPH; sim.fast = fast; sim.startRace([s], 1); sim.phase = "run"; sim.count = 0; sim.place(s, from, 0); s.vx = t.tx[from] * v; s.vz = t.tz[from] * v;
  let top = 0, left = 1; for (let k = 0; k < 12 / DT && left > 0; k++) { sim.step([{ ...idle(), throttle: 1 }]); sim.events.splice(0); top = Math.max(top, s.y); if (top > 20 && s.grounded && s.y < 1) left -= DT; if (k % 2) run.push({ ...s }); }
  expect(top).toBeGreaterThan(30); expect(left).toBeLessThanOrEqual(0); return run;
}
const giants = [false, true].flatMap(fast => [5, 8, 11].map(j => giant(fast, j)));
type Shot = { steep?: boolean; gaze?: typeof AHEAD; back?: boolean; dead?: number; intro?: number; flight?: Flight };
function film(run: Sled[], aspect: number, o: Shot = {}, gaze = (_: Sled) => o.gaze ?? AHEAD) {
  const cam = new PerspectiveCamera(), chase = new Chase(cam, lake); chase.steep = o.steep ?? true;
  return run.map(r => {
    const s = { ...r, dead: o.dead ?? 0, flight: o.flight ?? null }, at = new Vector3(s.x, s.y, s.z), on = (up: number) => new Vector3(s.x, s.y + up, s.z).project(cam).y;
    chase.update(at, s.yaw, s, 2 * DT, aspect, o.back ?? false, 0, o.intro ?? 0, gaze(s)); cam.updateMatrixWorld();
    return { y: cam.position.y, at: cam.position.toArray(), down: -Math.asin(cam.getWorldDirection(new Vector3()).y) * DEG, head: on(HEAD), sled: on(0.35) };
  });
}
const least = (v: number[]) => v.reduce((a, b) => Math.min(a, b)), most = (v: number[]) => v.reduce((a, b) => Math.max(a, b));

test("in stacked split screen the rider and sled stay in the picture off the Lake Launch jumps, with the same view of the road", () => {
  for (const [i, run] of [...rides, ...giants].entries()) for (const aspect of [3.2, 3.56, 4, 4.3]) {
    const now = film(run, aspect), was = film(run, aspect, { steep: false }), why = `run ${i} ${aspect}`;
    expect(least(now.map(f => f.sled)), why).toBeGreaterThan(-1); expect(least(now.map(f => f.head)), why).toBeGreaterThan(-0.7);
    const more = now.map((f, k) => f.down - was[k].down); expect(least(more), why).toBeGreaterThan(5); expect(most(more), why).toBeLessThan(10);
  }
});

test("the closer follow is only for very wide panes on the trail", () => {
  for (const run of rides) {
    const usual = film(run, 1.8);
    for (const aspect of [0.9, 2.4]) expect(film(run, aspect).map(f => f.at)).toEqual(usual.map(f => f.at));
    expect(most(film(run, 4.3).map((f, k) => usual[k].y - f.y))).toBeGreaterThan(1);
    for (const o of [{ steep: false }, { gaze: { yaw: 0.5, pitch: 0 } }, { gaze: { yaw: 0, pitch: -0.4 } }, { back: true }, { dead: 1 }, { intro: 1 }, { flight: new Flight(30) }] as Shot[]) expect(film(run, 4.3, o).map(f => f.at), JSON.stringify(o)).toEqual(film(run, 1.8, o).map(f => f.at));
  }
});

test("a window with no size for a moment does not lose the camera", () => {
  const chase = new Chase(new PerspectiveCamera(), w), s = makeSled(0, { human: 0, x, z, y: height(w, x, z), grounded: true }), at = new Vector3(s.x, s.y, s.z);
  for (const aspect of [3.56, NaN, Infinity, 3.56]) chase.update(at, 0, s, 1 / 60, aspect, false, 0, 0);
  expect(chase.cam.position.toArray().every(Number.isFinite)).toBe(true);
});

const TEN = 3.048, PHONES = [0.46, 0.56, 1.78, 2.17];
function apart(boom: number, aspect: number, mph = 0, flying = false, spot = { x, z }) {
  const cam = new PerspectiveCamera(), y = height(w, spot.x, spot.z), s = makeSled(0, { human: 0, ...spot, y: y + (flying ? 60 : 0), grounded: !flying, vz: -mph / MPH }), at = new Vector3(s.x, s.y, s.z), chase = new Chase(cam, w), sky = new Sky(cam, w), f = new Flight(40); chase.boom = sky.boom = boom;
  for (let k = 0; k < 240; k++) if (flying) sky.update(s, 0, f, 1 / 60, aspect, false, AHEAD); else chase.update(at, 0, s, 1 / 60, aspect, false, 0, 0);
  cam.updateMatrixWorld(); const on = (up: number) => new Vector3(s.x, s.y + up, s.z).project(cam); return { flat: Math.hypot(cam.position.x - s.x, cam.position.z - s.z), fov: cam.fov, sled: on(0.35), head: on(HEAD), at: cam.position.toArray() };
}
test("on a phone, upright or sideways, the camera stands ten feet further back on the snow and in the air, with the same lens and the rider in the picture", () => {
  for (const aspect of PHONES) for (const flying of [false, true]) for (const mph of flying ? [0] : [0, 50, 150]) {
    const was = apart(0, aspect, mph, flying), now = apart(TEN, aspect, mph, flying), why = `${aspect} ${flying} ${mph}`; expect(now.flat - was.flat, why).toBeGreaterThan(TEN - 0.35); expect(now.flat - was.flat, why).toBeLessThan(TEN + 0.35); expect(now.fov, why).toBe(was.fov);
    for (const p of [now.sled, now.head]) { expect(Math.abs(p.x), why).toBeLessThan(0.05); expect(Math.abs(p.y), why).toBeLessThan(0.8); } expect(now.head.y - now.sled.y, why).toBeLessThan(was.head.y - was.sled.y);
  }
});
test("in the garage the longer view changes nothing, and outside it comes back without a jump", () => {
  const drive = (boom: number) => { const cam = new PerspectiveCamera(), chase = new Chase(cam, w), s = makeSled(0, { human: 0, grounded: true }), out: number[][] = []; chase.boom = boom; for (let k = 0; k < 360; k++) { s.x = k < 120 ? 6 : 6 - (k - 120) * 0.15; s.z = 0.8; s.y = k < 120 ? w.cabinY : Math.max(w.cabinY, height(w, s.x, s.z)); chase.update(new Vector3(s.x, s.y, s.z), -Math.PI / 2, s, 1 / 60, 0.56, false, 0, 0); out.push(cam.position.toArray()); } return out; };
  const was = drive(0), now = drive(TEN), more = now.map((p, k) => Math.hypot(...p.map((v, i) => v - was[k][i]))); expect(more.slice(0, 120)).toEqual(Array(120).fill(0)); expect(more.at(-1)).toBeGreaterThan(2.5); for (let k = 121; k < more.length; k++) expect(more[k] - more[k - 1], `${k}`).toBeLessThan(0.4);
});
