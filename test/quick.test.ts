import { expect, test } from "bun:test";
import { gunzipSync } from "bun";
import { tierOf } from "../src/difficulty";
import { boundFor, detached, QUICK, quickTip } from "../src/quick";
import { keyNames } from "../src/school";
import { DT, idle, makeSled, Sim } from "../src/sim";
import { STUNTS } from "../src/stunts";
import { STEP } from "../src/track";
import { fastRace, restore } from "../src/ui";
import { buildWorld } from "../src/world";

const open = { closed: false, won: false };
const g = gunzipSync(new Uint8Array(await Bun.file(`${import.meta.dir}/../assets/valley.bin`).arrayBuffer())), lake = buildWorld(g.buffer.slice(g.byteOffset, g.byteOffset + g.byteLength) as ArrayBuffer, STUNTS[0]);
const jumps = lake.track.jumps.map(j => j * STEP);

test("a preset race leaves the chosen settings alone, but shares the sound and the controls", () => {
  const { settings: mine } = restore({ settings: { toured: true, met: false, track: "quay", players: 2, laps: 5, rivals: 6, level: 2, night: true, weather: "blizzard", horses: true, speed: { quay: true }, steerAssist: [false, true], riders: [{ name: "Cedar", sled: "Comet" }, { name: "Willow", sled: "Drifter" }] } });
  const before = structuredClone(mine), s = detached(mine, QUICK);
  expect(s).toMatchObject({ track: "lake", players: 1, laps: 1, rivals: 3, level: 3, night: false, weather: "fair", horses: false, steerAssist: [true, false] });
  expect(tierOf(s.level).name).toBe("Extra Easy"); expect(fastRace(s)).toBe(false);
  expect(s.riders[0]).toEqual({ ...mine.riders[0], sled: "Aspen" });
  s.riders[0].name = "Other"; s.steerAssist[0] = false; s.boom.push("lake"); s.split = "columns";
  expect(mine).toEqual(before); expect(detached(mine, QUICK).steerAssist).toEqual([true, false]);
  s.sound = 0.25; s.music = 0; s.controls[0] = "pad"; expect([mine.sound, mine.music, mine.controls[0]]).toEqual([0.25, 0, "pad"]);
  mine.sound = 0.5; expect(s.sound).toBe(0.5); expect(JSON.parse(JSON.stringify(s)).sound).toBe(0.5);
});

test("the school only leads back to a ride it knows", () => {
  for (const to of ["race", "rings", "ride", "ski"] as const) expect(boundFor(to)).toBe(to);
  for (const no of [null, "", "school", "pvp", "toString", "https://example.com"]) expect(boundFor(no)).toBeNull();
});

test("the tips name the buttons of the rider's own controls", () => {
  const s = makeSled(0, { human: 0, s: 150 }), jump = (...a: Parameters<typeof keyNames>) => quickTip(s, open, keyNames(...a), a[1] ?? "keys", 0, jumps);
  expect(jump(0)).toBe("Jump ahead. In the air: [Space] + [A] or [D], then let go"); expect(jump(1)).toContain("[Enter] + [←] or [→]");
  expect(jump(0, "pad")).toContain("[Circle] + [L] left or right"); expect(jump(0, "pad", true)).toContain("[B] + [L]"); expect(jump(0, "touch")).toContain("Drift + thumb left or right");
  s.s = -8; expect(jump(0)).toContain("1,000 points by checkpoint 3");
  Object.assign(s, { s: 240, grounded: false, air: 0.3 }); expect(jump(0)).toStartWith("Now: [Space]"); s.spinWant = 6; expect(jump(0)).toBe("Let go and land");
  const n = keyNames(0); expect(quickTip(s, { closed: true, won: true }, n, "keys", 1, jumps)).toContain("Goal made"); expect(quickTip(s, { closed: true, won: false }, n, "keys", 1, jumps)).toContain("try again"); expect(quickTip(s, { closed: true, won: false }, n, "keys", 20, jumps)).toBe("");
});

function ride(rolls: number, late = 0.2, side = 1) {
  const sim = new Sim(lake), s = makeSled(3, { human: 0, model: "Aspen" }); sim.tier = tierOf(QUICK.level); sim.steerAssist = [true, false];
  sim.startRace([...[0, 1, 2].map(i => makeSled(i, { skill: sim.tier.skill, lane: ((i * 5) % 7) - 3 })), s], 1);
  let told = 0, done = 0, was = false; const seen: string[] = [];
  while (sim.time < 70) {
    const tip = quickTip(s, open, keyNames(0), "keys", 0, jumps), now = tip.startsWith("Now"); told = now ? told + DT : 0; if (s.spin !== s.spinWant && !was) done++; was = s.spin !== s.spinWant;
    const roll = now && done < rolls && told > late; sim.step([{ ...idle(), throttle: 1, drift: roll, steer: roll ? side : 0 }]);
    for (const e of sim.events) if (e.sled === s) { if (["trick", "buried", "wreck"].includes(e.name)) seen.push(e.name); if (e.name === "gate" && e.power === 4) return { points: s.score, seen, time: sim.time }; }
    sim.events.length = 0;
  }
  throw Error("never reached the third checkpoint");
}
test("holding the throttle falls short, and one roll on the tip makes it", () => {
  const plain = ride(0); expect(plain.points).toBeLessThan(1000);
  for (const [late, side] of [[0.2, 1], [0.2, -1], [0.8, 1]]) { const one = ride(1, late, side); expect(one.seen).toEqual(["trick"]); expect(one.points).toBeGreaterThanOrEqual(1000); expect(one.time).toBeLessThan(55); }
});
