import { expect, test } from "bun:test";
import { makeSled } from "../src/sim";
import { gale, soak, spray } from "../src/weather";

test("storms come seldom, at no fixed moment, and never two close together; fair stays fair", () => {
  const starts: number[] = []; let rides = 0, blowing = 0;
  for (let seed = 0; seed < 300; seed++) {
    let last = -999, any = false;
    for (let t = 0; t < 1800; t++) { const k = gale("storm", t, seed); expect(k).toBeGreaterThanOrEqual(0); expect(k).toBeLessThanOrEqual(1); if (t < 40) expect(k).toBe(0); if (k > 0.15) { blowing++; if (t - last > 1) { if (last > 0) expect(t - last).toBeGreaterThan(40); if (t < 360) any = true; starts.push(t % 360); } last = t; } }
    if (any) rides++;
  }
  expect(rides / 300).toBeGreaterThan(0.35); expect(rides / 300).toBeLessThan(0.65); expect(blowing / (300 * 1800)).toBeLessThan(0.1);
  expect(Math.min(...starts)).toBeLessThan(60); expect(Math.max(...starts)).toBeGreaterThan(280);
  expect(gale("fair", 200)).toBe(0); expect(gale("blizzard", 0)).toBe(0); expect(gale("blizzard", 300)).toBe(1);
});
test("deep snow, a slide, a plume ahead and wind reach the screen; a clean trail and ice do not", () => {
  const me = makeSled(0, { human: 0 }), front = makeSled(1); Object.assign(me, { grounded: true, surface: "track", vz: -45, yaw: 0 }); Object.assign(front, { grounded: true, surface: "track", vz: -45, z: -10 });
  expect(spray(me, [me], 0, 0)).toBe(0); expect(spray(me, [me, front], 0, 0)).toBeGreaterThan(0.2); expect(spray(me, [me], 1, 0)).toBeGreaterThan(0.1); expect(spray(me, [me], 0, 1)).toBeGreaterThan(0.5);
  expect(spray({ ...me, surface: "snow" }, [me], 0, 0)).toBeGreaterThan(0.6); expect(spray({ ...me, slip: 0.8 }, [me], 0, 0)).toBeGreaterThan(0.3); expect(spray({ ...me, surface: "ice", slip: 1 }, [me, { ...front, surface: "ice" }], 0, 0)).toBe(0); expect(spray(me, [{ ...front, z: 10 }], 0, 0)).toBe(0);
  const full = (mode: 0 | 1 | 2) => { let k = 0; for (let i = 0; i < 240; i++) k = soak(k, spray({ ...me, mode, surface: "ice", grounded: false }, [me], 0, 0), 1 / 60); return k; }; expect(full(0)).toBe(0); expect(full(1)).toBeGreaterThan(0.5); expect(full(2)).toBeGreaterThan(full(1) + 0.1); expect(full(2)).toBeLessThan(0.8);
});
test("the screen never fills right up by riding, and clears within a few seconds", () => { let k = 0; for (let i = 0; i < 1200; i++) k = soak(k, 2, 1 / 60); expect(k).toBeGreaterThan(0.6); expect(k).toBeLessThan(0.9); for (let i = 0; i < 240; i++) k = soak(k, 0, 1 / 60); expect(k).toBeLessThan(0.05); });
