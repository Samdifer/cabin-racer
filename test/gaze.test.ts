import { expect, test } from "bun:test";
import { Gaze } from "../src/gaze";
const run = (g: Gaze, x: number, y: number, speed: number, secs: number) => { for (let t = 0; t < secs; t += 1 / 60) g.turn(x, y, speed, 1 / 60); };
test("the right stick turns the view all the way round, and up and down only so far", () => {
  const g = new Gaze(); run(g, 1, 0, 30, 0.5); expect(g.yaw).toBeGreaterThan(1.3); expect(g.yaw).toBeLessThan(1.7); expect(g.pitch).toBe(0);
  run(g, 1, 0, 30, 1); expect(g.yaw).toBeLessThan(0); const l = new Gaze(); run(l, -1, 0, 0, 0.5); expect(l.yaw).toBeLessThan(-1.3);
  run(g, 0, 1, 0, 9); expect(g.pitch).toBe(0.7); run(g, 0, -1, 0, 9); expect(g.pitch).toBe(-0.8);
});
test("let go: it stays while you stand still, and swings back once you move", () => {
  const g = new Gaze(); run(g, 1, 0.5, 0, 0.4); const { yaw, pitch } = g; run(g, 0, 0, 0, 5); expect([g.yaw, g.pitch]).toEqual([yaw, pitch]);
  run(g, 0, 0, 30, 2); expect(Math.abs(g.yaw)).toBeLessThan(0.01); expect(Math.abs(g.pitch)).toBeLessThan(0.01);
});
