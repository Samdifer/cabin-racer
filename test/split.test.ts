import { expect, test } from "bun:test";
import { panes, type Split, SPLITS } from "../src/split";
import { keepClear, restore } from "../src/ui";
test.each(Object.keys(SPLITS) as Split[])("%s: two pictures that stay on the screen and never cover each other, whichever way round", split => {
  const [a, b] = panes(2, split, false); expect(panes(2, split, true)).toEqual([b, a]);
  for (const [x, y, w, h] of [a, b]) { expect(Math.min(x, y)).toBeGreaterThanOrEqual(0); expect(x + w).toBeLessThanOrEqual(1); expect(y + h).toBeLessThanOrEqual(1); expect(w * h).toBeGreaterThan(0.35); }
  expect(a[0] + a[2] <= b[0] || b[0] + b[2] <= a[0] || a[1] + a[3] <= b[1] || b[1] + b[3] <= a[1]).toBe(true);
});
test("one player has the whole screen, and an old save keeps its side by side", () => {
  expect(panes(1, "stagger", true)).toEqual([[0, 0, 1, 1]]); expect(restore({ settings: { side: true } }).settings).toMatchObject({ split: "columns", swap: false }); expect(restore({ settings: { split: "diagonal", swap: 1 } }).settings).toMatchObject({ split: "rows", swap: false });
});
test("a close encounter remains visible beyond both arrows in the direction of travel", () => {
  const riders = [{ x: 0, y: 0, gap: 40 }, { x: 0, y: -32, gap: 34.5 }];
  expect(keepClear({ x: 0, y: -10 }, riders, 100)).toEqual({ x: 0, y: -66.5 });
  expect(keepClear({ x: 51, y: 22 }, riders, 100)).toEqual({ x: 51, y: 22 });
  expect(keepClear({ x: 0, y: 0 }, [riders[0]], 100)).toEqual({ x: 40, y: 0 });
});
test("the edge of a small map has room for two riders and a sighting", () => {
  const me = { x: 94, y: 0 };
  const other = keepClear({ x: 96, y: 0 }, [{ ...me, gap: 32 }], 96);
  expect(Math.hypot(other.x, other.y)).toBeLessThanOrEqual(96.00001);
  expect(Math.hypot(other.x - me.x, other.y)).toBeCloseTo(32);
  const riders = [{ ...me, gap: 40 }, { ...other, gap: 34.5 }];
  const mark = keepClear({ x: 97, y: 1 }, riders, 100);
  expect(Math.hypot(mark.x, mark.y)).toBeLessThanOrEqual(100.00001);
  for (const r of riders) expect(Math.hypot(mark.x - r.x, mark.y - r.y)).toBeGreaterThanOrEqual(r.gap - 1e-6);
});
