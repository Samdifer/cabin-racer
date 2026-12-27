import { expect, test } from "bun:test";
import { Freestyle } from "../src/freestyle";
import type { Input } from "../src/sim";
const fly = (f: Freestyle, s: number, i: Partial<Input> = {}, jump = false, left = 9) => {
  for (let n = Math.round(s * 120); n > 0; n--) f.air({ throttle: 0, brake: 0, steer: 0, boost: false, drift: false, ...i }, jump, left, 1 / 120);
};
const go = (f: Freestyle, i: Partial<Input>, hold: number, rest: number, jump = false, left = 9) => {
  f.takeoff(); fly(f, 0.05); fly(f, hold, i, jump, left); fly(f, rest); return f.land();
};
test("controls held off a ramp do nothing", () => {
  const f = new Freestyle(); f.takeoff(); fly(f, 2, { throttle: 1, steer: 1, boost: true }, true);
  expect(f.land()).toMatchObject({ quality: "clean", name: "", points: 0 });
});
test("too little air starts nothing", () => expect(go(new Freestyle(), { brake: 1 }, 0.3, 0, false, 0.5).name).toBe(""));
test("180 lands switch, the next one lands forward", () => {
  const f = new Freestyle();
  expect(go(f, { steer: 1 }, 0.1, 0.6).name).toBe("180"); expect(f.switched).toBe(true);
  expect(go(f, { steer: 1 }, 0.1, 0.6).name).toBe("Switch 180"); expect(f.switched).toBe(false);
});
test("off-axis names", () => {
  expect(go(new Freestyle(), { steer: 1 }, 0.5, 0.8, true)).toMatchObject({ quality: "clean", name: "Cork 360" });
  expect(go(new Freestyle(), { steer: 1, brake: 1 }, 0.5, 1, true).name).toBe("Rodeo 360");
});
test("crash scores nothing and ends the combo", () => {
  const f = new Freestyle(); go(f, { brake: 1 }, 0.1, 1.2); const was = f.total;
  expect(go(f, { brake: 1 }, 0.1, 0.36)).toMatchObject({ quality: "crash", points: 0 });
  expect([f.total, f.combo]).toEqual([was, 0]);
});
test("crooked pays half", () => expect(go(new Freestyle(), { steer: 1 }, 0.1, 0.17)).toMatchObject({ quality: "crooked", points: 50 }));
test("grab must be released", () => {
  expect(go(new Freestyle(), { boost: true }, 0.5, 0.1)).toMatchObject({ quality: "clean", name: "Tail grab" });
  expect(go(new Freestyle(), { boost: true }, 0.5, 0).quality).toBe("crooked");
});
test("repeats fade", () => {
  const f = new Freestyle(), p = [1, 2, 3].map(() => go(f, { brake: 1 }, 0.1, 1.2).points);
  expect(p[1]).toBeLessThan(p[0]); expect(p[2]).toBeLessThan(p[1]);
});
