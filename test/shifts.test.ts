import { afterEach, expect, setDefaultTimeout, test } from "bun:test";
import { Craters } from "../src/crater";
import { Groomer } from "../src/groomer";
import { Logbook, type Pack } from "../src/logbook";
import { realistic } from "../src/real";
import { type Job, JOBS_BOARD, pay, Shifts } from "../src/shifts";
import { SITES } from "../src/worksites";
import { idle, makeSled, Sim } from "../src/sim";
import { clamp, wrapAngle } from "../src/util";
import { buildWorld, cellAt, CRATER, FOREST, GROOMED, ICE, kindAt, PAD, ROAD, SNOW, TRACK } from "../src/world";

setDefaultTimeout(60000);
const raw = Bun.gunzipSync(await Bun.file(import.meta.dir + "/../src/real.bin").bytes()), survey = raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength) as ArrayBuffer;
const w = buildWorld(survey, realistic("circuit")), first = { h: w.h.slice(), kind: w.kind.slice() }, DT = 1 / 30;
const names = { toss: "[E]", drift: "[Space]", use: "[F]" }, purse = (): Pack => ({ balance: 0, rod: 0, light: false });
type Spot = { x: number; z: number };
const apart = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.z - b.z);
const untouched = () => w.h.every((v, o) => v === first.h[o]) && w.kind.every((v, o) => v === first.kind[o]);
const sum = (a: Uint8Array) => a.reduce((n, v) => n + v, 0);

let snow = new Craters(w, () => {}, () => []);
afterEach(() => { snow.reset(); expect(untouched()).toBe(true); });
function ride(packs: Pack[] | null = [purse()]) {
  snow = new Craters(w, () => {}, () => []); const shifts = new Shifts(w, snow), k = new Groomer(w, null); k.reset(true, true); shifts.reset(packs);
  const job = (id: string) => shifts.jobs.find(j => j.site.id === id)!;
  const start = (j: Job, seat = 0) => { expect(shifts.begin(j, k, seat, [], [])).toBeNull(); expect(k.board(seat, k.at.x, k.at.z)).toBe(true); };
  const frame = (seat: number, input: Partial<ReturnType<typeof idle>>) => { k.speedFactor = shifts.speedFactor(k); k.drive(DT, { ...idle(), ...input }, shifts.solids, null); shifts.work(DT, k, seat); };
  const drive = (j: Job, o: { seat?: number; to?: number; seconds?: number; each?: (part: number) => void } = {}) => {
    const [fx, fn] = j.site.finish, way: Spot[] = [...j.line, { x: fx, z: -fn }], closest = (p: Spot) => way.reduce((best, q, i) => apart(q, p) < apart(way[best], p) ? i : best, 0); let i = closest(k.at);
    for (let t = 0; t < (o.seconds ?? 200); t += DT) {
      while (i < way.length - 1 && apart(way[i], k.at) < 8) i++;
      if (i >= (o.to ?? Infinity) || shifts.ready(k) === "gate" || (i === way.length - 1 && apart(way[i], k.at) < 4)) return;
      o.each?.(closest({ x: k.at.x - Math.sin(k.yaw) * 5, z: k.at.z + Math.cos(k.yaw) * 5 }));
      frame(o.seat ?? 0, { throttle: 0.5, steer: clamp(wrapAngle(Math.atan2(way[i].x - k.at.x, k.at.z - way[i].z) - k.yaw) * 2, -1, 1) });
    }
  };
  const roll = (x: number, z: number, yaw: number) => { for (const d of [5, 7]) { k.place(x + Math.sin(yaw) * d, z - Math.cos(yaw) * d, yaw); k.speed = 5; shifts.work(DT, k, 0); } };
  return { shifts, k, job, start, frame, drive, roll };
}

test("the lanes and boards stand on open snow on every route, and no tree has to go", () => {
  for (const route of ["circuit", "road", "trail"] as const) {
    const v = route === "circuit" ? w : buildWorld(survey, realistic(route)), lanes = new Shifts(v, new Craters(v, () => {}, () => [])).jobs;
    for (const { site, line } of lanes) {
      const ends = [site.spawn, site.finish].map(([x, n]) => ({ x, z: -n }));
      for (const p of [...line, ...ends]) {
        expect([SNOW, FOREST]).toContain(kindAt(v, p.x, p.z)); for (const h of v.houses) expect(apart(h, p)).toBeGreaterThan(12);
        for (let i = 0; i < v.trees.n; i++) if (Math.abs(v.trees.x[i] - p.x) < 5 && Math.abs(v.trees.z[i] - p.z) < 5) expect(apart({ x: v.trees.x[i], z: v.trees.z[i] }, p)).toBeGreaterThan(4);
      }
    }
    for (const [x, n] of [JOBS_BOARD, ...SITES.map(s => s.board)]) expect(kindAt(v, x, -n)).toBe(SNOW);
  }
});
test.each(SITES.map(s => [s.id, s] as const))("%s: one clean pass levels the piles, packs the lane and pays once", (id, site) => {
  const me = purse(), { shifts, k, job, start, drive } = ride([me]), j = job(id), high = () => Math.max(...j.line.map(p => snow.above(cellAt(w, p.x, p.z))));
  expect(high()).toBeGreaterThan(0.6); start(j); expect(shifts.ready(k)).toBeNull(); drive(j); expect(j.time).toBeGreaterThan(0);
  expect(shifts.share(j)).toBe(100); expect(shifts.ready(k)).toBe("gate");
  const good = j.line.filter(p => { const o = cellAt(w, p.x, p.z); return w.kind[o] >= GROOMED && snow.above(o) < 0.1; }).length; expect(good).toBeGreaterThan(j.line.length * 0.95);
  const done = shifts.sign(k, 0, [me]); expect(done?.pays).toEqual([{ seat: 0, points: site.reward, best: true }]); expect(me.balance).toBe(site.reward); expect(me.groomed?.[site.id]).toBe(done?.time);
  expect(j.pending).toBe(false); expect(shifts.sign(k, 0, [me])).toBeNull(); expect(shifts.nextJob(k, 0, false)).toBe(true); expect(shifts.nextJob(k, 0, true)).toBe(true); expect(shifts.nextJob(k, 0, false)).toBe(false); expect(me.balance).toBe(site.reward);
});
test("a lifted blade stops at the first pile, says why, and goes on once it is down", () => {
  const { shifts, k, job, start, drive } = ride(), j = job("cabin"); start(j); k.bladeDown = false; drive(j, { seconds: 15 });
  expect(Math.abs(k.speed)).toBeLessThan(0.1); expect(shifts.tip(k, names)).toContain("too high"); expect(sum(j.blade) + sum(j.tiller)).toBe(0);
  k.bladeDown = true; drive(j, { seconds: 4 }); expect(k.speed).toBeGreaterThan(1); expect(sum(j.blade)).toBeGreaterThan(0);
});
test("without the tiller nothing counts as packed", () => {
  const { shifts, k, job, start, drive } = ride(), j = job("cabin"); start(j); k.tillerDown = false; drive(j);
  expect(sum(j.blade)).toBe(j.line.length); expect(shifts.share(j)).toBe(0); expect(shifts.ready(k)).toBeNull(); expect(shifts.sign(k, 0, [purse()])).toBeNull(); expect(shifts.tip(k, names)).toContain("Lower the tiller");
});
test("backing up, turning on the spot and jumping ahead earn nothing", () => {
  const { shifts, k, job, start, frame } = ride(), j = job("cabin"), put = (n: number) => { k.exit(); k.place(j.line[n].x, j.line[n].z, j.line[n].yaw); expect(k.board(0, k.at.x, k.at.z)).toBe(true); };
  start(j); put(12); for (let t = 0; t < 4; t += DT) frame(0, { brake: 1 }); expect(k.speed).toBeLessThan(-1); expect(sum(j.blade) + sum(j.tiller)).toBe(0);
  put(12); for (let t = 0; t < 8; t += DT) frame(0, { steer: 1 }); expect(sum(j.blade) + sum(j.tiller)).toBe(0);
  for (let n = 0; n < j.line.length; n += 2) { put(n); k.speed = 5; shifts.work(DT, k, 0); } expect(sum(j.blade) + sum(j.tiller)).toBe(0);
});
test("a missed stretch is named, and closing it finishes the job", () => {
  const me = purse(), { shifts, k, job, start, drive } = ride([me]), j = job("cabin"); start(j); drive(j, { each: n => { k.tillerDown = n < 20 || n > 26; } });
  const n = shifts.next(j); expect(n).toBeGreaterThan(16); expect(n).toBeLessThan(24); expect(shifts.ready(k)).toBeNull(); expect(shifts.tip(k, names)).toContain("Go back"); expect(shifts.tip(k, names)).toContain("tiller"); expect(shifts.goal(k)?.text).toBe("Missed snow");
  const time = j.time; k.exit(); start(j); expect(j.time).toBe(time); expect(apart(k.at, j.line[n])).toBeLessThan(16); drive(j); expect(shifts.share(j)).toBe(100); expect(shifts.sign(k, 0, [me])?.pays[0].points).toBe(750);
});
test("two riders who share a lane are both paid; one who only drives through the gate is not", () => {
  for (const [part, paid] of [[30, [0, 1]], [61, [0]]] as const) {
    const packs = [purse(), purse()], { shifts, k, job, start, drive } = ride(packs), j = job("cabin"); start(j); drive(j, { to: Math.min(part, j.line.length) }); k.exit(); expect(k.board(1, k.at.x, k.at.z)).toBe(true); drive(j, { seat: 1 });
    expect(shifts.share(j)).toBe(100); expect(shifts.sign(k, 1, packs)?.pays.map(p => p.seat)).toEqual([...paid]); expect(packs.map(p => p.balance)).toEqual([750, paid.length > 1 ? 750 : 0]); snow.reset();
  }
});
test("a start never takes Kitty from a friend, or puts her on top of something", () => {
  const { shifts, k, job, start } = ride(), j = job("marina"), was = k.at.clone(), [x, n] = j.site.spawn;
  expect(shifts.begin(j, k, 0, [{ x: k.at.x + 5, z: k.at.z }], [])).toContain("next to Kitty"); expect(shifts.begin(j, k, 0, [], [{ x, z: -n }])).toContain("at the start"); expect(shifts.begin(j, k, 0, [{ x, z: -n }], [])).toContain("at the start"); expect(k.at.equals(was)).toBe(true); expect(shifts.job).toBeNull();
  start(j, 1); const there = k.at.clone(); expect(shifts.begin(job("dam"), k, 0, [], [])).toContain("friend is driving"); expect(k.at.equals(there)).toBe(true); expect(k.driver).toBe(1); expect(shifts.job).toBe(j);
});
test("a finished lane comes back groomed, and a replay buries only that one, when nobody is on it", () => {
  const me: Pack = { ...purse(), balance: 40, groomed: { cabin: 90, marina: 120, dam: 80 } }, { shifts, k, job, start } = ride([me]), kinds = (j: Job) => j.line.map(p => kindAt(w, p.x, p.z)), cabin = job("cabin"), marina = job("marina");
  for (const j of shifts.jobs) { expect(j.pending).toBe(false); expect(kinds(j).every(v => v >= GROOMED)).toBe(true); }
  const lane = cabin.line[30]; expect(shifts.begin(cabin, k, 0, [lane], [])).toContain("on the lane"); expect(cabin.pending).toBe(false); expect(kinds(cabin).every(v => v >= GROOMED)).toBe(true);
  start(cabin); expect(cabin.pending).toBe(true); expect(shifts.share(cabin)).toBe(0); expect(kinds(cabin).some(v => v >= GROOMED)).toBe(false); expect(kinds(marina).every(v => v >= GROOMED)).toBe(true);
  expect(pay(me, SITES[0], 95)).toEqual({ points: 0, best: false }); expect(pay(me, SITES[0], 80)).toEqual({ points: 0, best: true }); expect(me).toEqual({ ...purse(), balance: 40, groomed: { cabin: 80, marina: 120, dam: 80 } });
});
test("away from a job she packs fresh snow that sleds grip, and never a road, a pad, ice or the trail", () => {
  const { shifts, k, job, roll } = ride(null), p = job("marina").line[20], sim = new Sim(w), me = makeSled(0, { human: 0 }); sim.startRide([me]);
  const surface = () => { sim.put(me, p.x, p.z, p.yaw); sim.step([idle()]); return me.surface; };
  expect(shifts.group.visible).toBe(false); expect(surface()).toBe("snow"); k.tillerDown = true; roll(p.x, p.z, p.yaw); expect(kindAt(w, p.x, p.z)).toBeGreaterThanOrEqual(GROOMED); expect(surface()).toBe("track"); expect(w.h.every((v, o) => v === first.h[o])).toBe(true); expect(shifts.job).toBeNull();
  const o = cellAt(w, p.x, p.z);
  snow.lay(o, 128 + TRACK); roll(p.x, p.z, p.yaw); expect(w.kind[o]).toBe(128 + TRACK);
  const hard = [ROAD, ICE, PAD]; for (const kind of hard) { const all: number[] = []; first.kind.forEach((v, o) => { if ((v & 127) === kind) all.push(o); }); expect(all.length).toBeGreaterThan(0); for (const f of [0.2, 0.5, 0.8]) { const o = all[Math.floor(all.length * f)]; roll((o % w.cols + 0.5) * w.cell + w.x0, (Math.floor(o / w.cols) + 0.5) * w.cell + w.z0, 0.4); } }
  expect(w.kind.every((v, o) => !hard.includes(first.kind[o] & 127) || v === first.kind[o])).toBe(true);
});
test("holes and packed snow lie over each other in either order, and all of it goes at a restart", () => {
  const { job, roll } = ride(null), p = job("marina").line[20], kind = () => kindAt(w, p.x, p.z), o = cellAt(w, p.x, p.z);
  roll(p.x, p.z, p.yaw); snow.dig(p.x, p.z, 5); expect(kind()).toBe(CRATER); expect(snow.above(o)).toBeLessThan(0); roll(p.x, p.z, p.yaw); expect(kind()).toBeGreaterThanOrEqual(GROOMED); expect(snow.above(o)).toBeLessThan(0); snow.reset(); expect(untouched()).toBe(true);
  snow.dig(p.x, p.z, 5); roll(p.x, p.z, p.yaw); snow.dig(p.x, p.z, 5); expect(kind()).toBe(CRATER); snow.reset(); expect(untouched()).toBe(true);
});
test("old saves load, and a bad job time is dropped", () => {
  expect(new Logbook({ packs: [{ balance: 12, rod: 0, light: true }] }).packs[0]).toEqual({ balance: 12, rod: 0, light: true });
  const book = new Logbook({ packs: [{ groomed: { cabin: -1, marina: "9", dam: 33.5, moon: 4 } }, { groomed: [5] }] }); expect(book.packs[0].groomed).toEqual({ dam: 33.5 }); expect(book.packs[1].groomed).toBeUndefined();
  expect(new Logbook(JSON.parse(JSON.stringify(book))).packs[0].groomed).toEqual({ dam: 33.5 });
});
