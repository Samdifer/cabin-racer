import { expect, test } from "bun:test";
import { gunzipSync } from "bun";
import { type Jump, LEVELS } from "../src/levels";
import { DT, idle, makeSled, Sim, speedOf } from "../src/sim";
import { STEP } from "../src/track";
import { buildWorld, type World } from "../src/world";

const worlds: World[] = []; for (const L of LEVELS) { const g = gunzipSync(new Uint8Array(await Bun.file(`${import.meta.dir}/../assets/${L.survey}.bin`).arrayBuffer())); worlds.push(buildWorld(g.buffer.slice(g.byteOffset, g.byteOffset + g.byteLength) as ArrayBuffer, L)); }
const each = worlds.map(v => [v.level.id, v] as const), kindOf = (j: Jump) => j.kind ?? "ramp";

test("every level has every kind of jump, on the trail and in the snow", () => {
  for (const L of LEVELS) for (const list of [L.jumps, L.hills]) expect([...new Set(list.map(kindOf))].sort()).toEqual(["double", "ramp", "rollers", "table"]);
});
/** Ride straight over a jump and report the longest flight, the hardest landing and whether the sled is whole at the end. */
function fly(w: World, ready: (s: Sim, me: ReturnType<typeof makeSled>) => void, steer: boolean, pace: number) {
  const s = new Sim(w), me = makeSled(0, { human: 0 }); s.startRide([me]); ready(s, me); me.safe = 0; me.vx = Math.sin(me.yaw) * pace; me.vz = -Math.cos(me.yaw) * pace; let air = 0, hard = 0, wrecks = 0;
  for (let k = 0; k < 3.2 / DT || (!me.grounded && k < 9 / DT); k++) { s.step([steer ? { ...s.autopilot(me), boost: false, drift: false } : { ...idle(), throttle: 1 }]); air = Math.max(air, me.air); for (const e of s.events) { if (e.name === "wreck") wrecks++; if (e.name === "land") hard = Math.max(hard, e.power); } s.events.length = 0; }
  return { air, hard, wrecks, v: speedOf(me), buried: me.buried };
}
test.each(each)("%s: every jump throws a sled into the air and lets it land", (id, w) => {
  const log: string[] = [];
  w.level.jumps.forEach((j, k) => { const r = fly(w, (s, me) => s.place(me, w.track.jumps[k] - Math.round(62 / STEP), 0), true, 52); log.push(`${kindOf(j)} ${r.air.toFixed(2)}/${r.hard.toFixed(2)}`); expect(r.air).toBeGreaterThan(0.25); expect(r.wrecks).toBe(0); expect(r.buried).toBe(false); });
  log.push("|"); for (const j of w.level.hills) { const a = (j.face * Math.PI) / 180, r = fly(w, (s, me) => s.put(me, j.at[0] - Math.sin(a) * 58, -j.at[1] + Math.cos(a) * 58, a), false, 40); log.push(`${kindOf(j)} ${r.air.toFixed(2)}/${r.hard.toFixed(2)}`); expect(r.air).toBeGreaterThan(0.25); expect(r.wrecks).toBe(0); expect(r.buried).toBe(false); }
  console.log(id, "seconds of air / how hard it lands:", log.join(", "));
});
/** On a real lap you come to a jump at the speed the last bend left you with, not at the pace above. */
test.each(each)("%s: tables, doubles and rollers put a lap rider back on the trail or beside it", (_, w) => {
  const t = w.track; for (const boost of [false, true]) {
    const s = new Sim(w), me = makeSled(0, { human: 0 }); s.startRace([me], 1); s.phase = "run"; let from = -1;
    for (let k = 0; k < 150 / DT && !me.done; k++) {
      const was = me.grounded, a = s.autopilot(me); s.step([{ ...a, drift: false, boost: boost && a.boost }]); s.events.length = 0;
      if (was && !me.grounded) from = me.out > 0 ? -1 : t.jumps.findIndex((j, i) => kindOf(w.level.jumps[i]) !== "ramp" && Math.abs(me.along - j * STEP) < 40);
      if (!was && me.grounded && from >= 0) { expect(me.out).toBeLessThan(12); expect(me.buried).toBe(false); from = -1; } if (me.buried) s.dig(me, 1);
    } expect(me.done).toBeTruthy(); }
});
