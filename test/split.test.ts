import { expect, test } from "bun:test";
import { type Pane, panes, type Split, SPLITS } from "../src/split";
import { keepClear, restore } from "../src/ui";
test.each(Object.keys(SPLITS) as Split[])("%s: two pictures that stay on the screen and never cover each other, whichever way round", split => {
  const [a, b] = panes(2, split, false); expect(panes(2, split, true)).toEqual([b, a]);
  for (const [x, y, w, h] of [a, b]) { expect(Math.min(x, y)).toBeGreaterThanOrEqual(0); expect(x + w).toBeLessThanOrEqual(1); expect(y + h).toBeLessThanOrEqual(1); expect(w * h).toBeGreaterThan(0.35); }
  expect(a[0] + a[2] <= b[0] || b[0] + b[2] <= a[0] || a[1] + a[3] <= b[1] || b[1] + b[3] <= a[1]).toBe(true);
});
const LEFT: Pane = [0, 0, 0.5, 1], RIGHT: Pane = [0.5, 0, 0.5, 1], TOP: Pane = [0, 0.5, 1, 0.5], BOTTOM: Pane = [0, 0, 1, 0.5];
const pictures = (settings: object, players = 2) => { const s = restore({ settings }).settings; return panes(players, s.split, s.swap); };
test.each([null, {}, { settings: null }, { settings: {} }, { settings: { players: 2 } }, { settings: { split: "diagonal", swap: 1 } }, { settings: { split: null } }, { settings: { side: "false" } }])("%j starts side by side, player 1 on the left", raw => {
  const s = restore(raw).settings; expect(s).toMatchObject({ split: "columns", swap: false }); expect(panes(2, s.split, s.swap)).toEqual([LEFT, RIGHT]);
});
test.each((Object.keys(SPLITS) as Split[]).flatMap(split => [false, true].map(swap => ({ split, swap }))))("a saved choice of %j is kept", choice => {
  for (const old of [{}, { side: true }, { side: false }]) expect(restore({ settings: { ...choice, ...old } }).settings).toMatchObject(choice);
});
test("an old save keeps its layout, and swapping trades the places", () => {
  expect(pictures({ side: true })).toEqual([LEFT, RIGHT]); expect(pictures({ side: false })).toEqual([TOP, BOTTOM]);
  expect(pictures({ swap: true })).toEqual([RIGHT, LEFT]); expect(pictures({ side: false, swap: true })).toEqual([BOTTOM, TOP]);
});
test("one player is the default and has the whole screen in every layout", () => {
  expect(restore(null).settings.players).toBe(1);
  for (const split of [undefined, ...Object.keys(SPLITS)]) for (const swap of [false, true]) expect(pictures({ split, swap }, 1)).toEqual([[0, 0, 1, 1]]);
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
