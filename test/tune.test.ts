import { describe, expect, it } from "bun:test";
import { Tuner } from "../src/tune";

function feed(t: Tuner, ms: number, frames: number, scale: number, maxScale = 1.5) {
  let detail = 1;
  for (let i = 0; i < frames; i++) {
    const out = t.step(ms, scale, maxScale);
    if (out) { scale = out.scale; detail = out.detail; }
  }
  return { scale, detail };
}

describe("Tuner", () => {
  it("keeps full sharpness on a steady 60 Hz display", () => {
    const t = new Tuner();
    const res = feed(t, 16.67, 400, 1.5);
    expect(res.scale).toBe(1.5);
    expect(res.detail).toBe(1);
    expect(t.drops).toBe(0);
    expect(t.targetMs).toBeCloseTo(1000 / 60, 2);
  });

  it("learns 120 Hz and holds full sharpness when frames stay under budget", () => {
    const t = new Tuner();
    const res = feed(t, 8.33, 200, 1.5);
    expect(t.targetMs).toBeCloseTo(1000 / 120, 2);
    expect(res.scale).toBe(1.5);
    expect(t.drops).toBe(0);
  });

  it("lowers scale on a 120 Hz display when frames slip above 10.5 ms and recovers", () => {
    const t = new Tuner();
    let { scale } = feed(t, 8.33, 40, 1.5);
    expect(t.targetMs).toBeCloseTo(1000 / 120, 2);

    // Overloaded at 13 ms -> drops scale, GPU improves to 10.5 ms -> drops again -> hits 8.33 ms
    ({ scale } = feed(t, 13, 40, scale));
    expect(scale).toBeLessThan(1.5);
    const afterDrop = scale;
    ({ scale } = feed(t, 8.33, 600, scale));
    expect(scale).toBeGreaterThan(afterDrop);
  });

  it("restores sharpness when a 120 Hz screen is capped at 60 Hz (e.g. Low Power Mode)", () => {
    const t = new Tuner();
    let { scale } = feed(t, 8.33, 40, 1.5);
    expect(t.targetMs).toBeCloseTo(1000 / 120, 2);

    // Browser hard-caps to 60 Hz (16.67 ms) regardless of scale
    ({ scale } = feed(t, 16.67, 200, scale));
    expect(scale).toBe(1.5);
    // Stays sharp on further capped windows
    ({ scale } = feed(t, 16.67, 200, scale));
    expect(scale).toBe(1.5);
  });

  it("restores sharpness when a browser caps a 60 Hz screen to 30 Hz", () => {
    const t = new Tuner();
    const { scale } = feed(t, 33.33, 240, 1.5);
    expect(scale).toBe(1.5);
  });

  it("recognizes a 120 Hz screen even when every other refresh is missed", () => {
    const t = new Tuner();
    let scale = 1.5;
    for(let i=0;i<180;i++) {
      const out = t.step(i%2 ? 16.67 : 8.33,scale,1.5);
      if (out) scale=out.scale;
    }
    expect(t.targetMs).toBeCloseTo(1000/120,2);
    expect(scale).toBeLessThan(1.1);
  });

  it("keeps looking for 120 Hz when two scale changes still miss every other refresh", () => {
    const t = new Tuner();
    let {scale} = feed(t, 8.33, 40, 1.5);
    ({scale} = feed(t, 16.67, 120, scale));
    expect(scale).toBeLessThan(1);
    expect(feed(t,8.33,80,scale).scale).toBe(scale);
  });

  it("restores detail on a 60 Hz cap with small scheduling jitter", () => {
    const t = new Tuner();
    let {scale} = feed(t,8.33,40,1.5);
    for (let i=0;i<240;i++) scale=t.step(i%2 ? 17.3 : 16.05,scale,1.5)?.scale ?? scale;
    expect(scale).toBe(1.5);
  });

  it("learns 120 Hz on the menu and adapts when a race misses one refresh in eight", () => {
    const t = new Tuner();
    for (let i=0;i<40;i++) t.observe(8.33);
    expect(t.drops).toBe(0);
    let scale=1.5;
    for (let i=0;i<40;i++) scale=t.step(i%8 ? 8.33 : 16.67,scale,1.5)?.scale ?? scale;
    expect(scale).toBeLessThan(1.5);
  });

  it("ignores isolated single-frame hitches", () => {
    const t = new Tuner();
    let scale = 1.5;
    for (let i = 0; i < 200; i++) {
      const ms = i % 25 === 10 ? 90 : 8.33;
      const out = t.step(ms, scale, 1.5);
      if (out) scale = out.scale;
    }
    expect(t.targetMs).toBeCloseTo(1000 / 120, 2);
    expect(scale).toBe(1.5);
    expect(t.drops).toBe(0);
  });
});
