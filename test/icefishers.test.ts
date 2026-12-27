import { describe, expect, test } from "bun:test";
import * as THREE from "three";
import { iceCamp, type IceCamp, type Mover } from "../src/icefishers";

const SEEDS = Array.from({ length: 30 }, (_, i) => i);
const STEP = 1 / 30;
const SLOW = 30_000; // Building a camp takes a while on a busy machine.
const built = new Map<string, IceCamp>();
/** Untouched camps, shared by the layout tests. */
const layout = (seed: number, size: "small" | "large"): IceCamp => {
  const key = size + seed, camp = built.get(key) ?? iceCamp(seed, size);
  built.set(key, camp);
  return camp;
};
const of = (camp: IceCamp, kind: string) => camp.colliders.filter((c) => c.kind === kind);
const play = (camp: IceCamp, from: number, seconds: number, sleds: Mover[] = [], each?: () => void): number => {
  let t = from;
  for (; t < from + seconds; t += STEP) { camp.update(t, STEP, sleds, 0); each?.(); }
  return t;
};

describe("layout", () => {
  test("large camps keep the lane open and stay inside 34 m", () => {
    for (const seed of SEEDS) {
      const camp = layout(seed, "large");
      expect(of(camp, "hut").length).toBe(4);
      expect(of(camp, "fisher").length).toBeGreaterThanOrEqual(7);
      expect(of(camp, "fisher").length).toBeLessThanOrEqual(9);
      for (const c of camp.colliders) {
        expect(Math.abs(c.z) - c.r).toBeGreaterThan(4.5);
        expect(Math.hypot(c.x, c.z) + c.r).toBeLessThanOrEqual(34);
      }
    }
  }, SLOW);
  test("small camps have one hut and three fishers inside 14 m", () => {
    for (const seed of SEEDS) {
      const camp = layout(seed, "small");
      expect(of(camp, "hut").length).toBe(1);
      expect(of(camp, "fisher").length).toBe(3);
      for (const c of camp.colliders) expect(Math.hypot(c.x, c.z) + c.r).toBeLessThanOrEqual(14);
    }
  }, SLOW);
  test("nothing overlaps, except the fisher who sits inside the open hut", () => {
    for (const seed of SEEDS) for (const size of ["large", "small"] as const) {
      const cs = layout(seed, size).colliders;
      let overlaps = 0;
      cs.forEach((a, i) => cs.slice(i + 1).forEach((b) => { if (Math.hypot(a.x - b.x, a.z - b.z) < a.r + b.r) overlaps++; }));
      expect(overlaps).toBe(size === "large" ? 1 : 0);
    }
  }, SLOW);
  test("the same seed gives the same camp, another seed does not", () => {
    const state = (seed: number) => { const c = iceCamp(seed, "large"); play(c, 0, 20); return JSON.stringify(c.colliders); };
    expect(state(4)).toBe(state(4));
    expect(state(4)).not.toBe(state(5));
  });
});

describe("life", () => {
  test("fishers stay off the lane for minutes, whatever drives past", () => {
    for (const seed of [1, 2, 3, 4]) {
      const camp = iceCamp(seed, "large");
      const sled = { x: -60, z: 0, speed: 25 };
      play(camp, 0, 90, [sled], () => {
        sled.x += 25 * STEP;
        if (sled.x > 60) { sled.x = -60; sled.z = ((sled.z + 13) % 30) - 15; }
        for (const c of of(camp, "fisher")) expect(Math.abs(c.z) - 0.95).toBeGreaterThan(4.5);
      });
    }
  }, SLOW);
  test("a fisher jumps out of the way of a sled aimed at it", () => {
    let aimed = 0, safe = 0;
    for (const seed of SEEDS) {
      const camp = iceCamp(seed, "large");
      const t = play(camp, 0, 1);
      const f = of(camp, "fisher")[1];
      const sled = { x: f.x - 25, z: f.z, speed: 20 };
      let closest = 99;
      play(camp, t, 2.2, [sled], () => { sled.x += 20 * STEP; closest = Math.min(closest, Math.hypot(f.x - sled.x, f.z - sled.z)); });
      aimed++;
      if (closest > 1.9) safe++;
    }
    expect(safe / aimed).toBeGreaterThan(0.9);
  }, SLOW);
  test("fishers go home again after the scare", () => {
    const camp = iceCamp(1, "large"), f = of(camp, "fisher")[1], home = { x: f.x, z: f.z };
    const sled = { x: f.x - 20, z: f.z, speed: 20 };
    let far = 0;
    const t = play(camp, 0, 3, [sled], () => { sled.x += 20 * STEP; far = Math.max(far, Math.hypot(f.x - home.x, f.z - home.z)); });
    expect(far).toBeGreaterThan(2);
    let back = false;
    play(camp, t, 8, [], () => { back ||= Math.hypot(f.x - home.x, f.z - home.z) < 0.01; });
    expect(back).toBe(true);
  });
});

describe("smash", () => {
  test("gives bricks once, opens the way, then rebuilds after about 12 s", () => {
    const camp = iceCamp(2, "large");
    camp.colliders.forEach((c, i) => {
      const r = c.r;
      const bricks = camp.smash(i);
      if (r === 0) { expect(bricks).toEqual([]); return; } // A second post of the lantern string.
      expect(bricks.length).toBeGreaterThan(1);
      expect(c.r).toBe(0);
      expect(camp.smash(i)).toEqual([]);
    });
    const t = play(camp, 0, 11);
    expect(camp.colliders.every((c) => c.r === 0)).toBe(true);
    play(camp, t, 2);
    expect(camp.colliders.every((c) => c.r > 0)).toBe(true);
    expect(camp.smash(999)).toEqual([]);
  });
  test("waits while a sled is parked on the spot", () => {
    const camp = iceCamp(2, "large"), c = camp.colliders[0], sled = { x: c.x, z: c.z, speed: 0 };
    camp.smash(0);
    const t = play(camp, 0, 16, [sled]);
    expect(c.r).toBe(0);
    play(camp, t, 2);
    expect(c.r).toBeGreaterThan(0);
  });
});

describe("use", () => {
  test("nothing in reach gives null", () => expect(iceCamp(1, "large").near(0, 0)).toBeNull());
  test("fishing: wait, bite, catch, and every kind of catch turns up", () => {
    const camp = iceCamp(3, "small"), f = { ...of(camp, "fisher")[0] }; // A copy: the real one walks about.
    const seen = new Set<string>(), sounds: string[] = [];
    camp.onSound = cue => sounds.push(cue);
    let t = 0;
    for (let i = 0; i < 80; i++) {
      const hole = camp.near(f.x, f.z);
      if (typeof hole !== "number") throw Error("No hole");
      const line = camp.cast(hole, 0)!;
      expect(camp.cast(hole, 0)).toBeNull();
      let got = "";
      for (let frame = 0; frame < 1200 && !got; frame++) {
        const g = line.game;
        got = line.reel(1 / 60, g.phase === "bite", g.depth + g.velocity * .1 < g.fish) ?? "";
      }
      expect(line.game.phase).toBe("landed");
      expect(sounds.splice(0)).toEqual(["cast", "bite", "reel", got.includes("golden") ? "gold" : got.includes("boot") ? "boot" : "fish"]);
      seen.add(/golden|boot|little|monster|Nice one/.exec(got)?.[0] ?? `? ${got}`);
      t = play(camp, t, 3.5);
    }
    expect([...seen].sort()).toEqual(["Nice one", "boot", "golden", "little", "monster"]);
  });
});

test("detail drops to a few boxes far away and comes back", () => {
  const camp = iceCamp(1, "large");
  const shown = () => camp.group.children.filter((c) => c.visible).map((c) => c.name).sort();
  const full = shown();
  camp.detail(400);
  expect(shown()).toEqual(["far"]);
  const far = camp.group.getObjectByName("far");
  expect(far instanceof THREE.Mesh && (far.geometry.index?.count ?? 0) / 3).toBeLessThan(1000);
  camp.update(1, STEP, [], 1);
  expect(shown()).toEqual(["far"]);
  camp.detail(20);
  camp.update(2, STEP, [], 0);
  expect(shown()).toEqual(full);
});

test("detail: two views in one frame, the near one stays alive whichever is drawn last", () => {
  for (const views of [[20, 400], [400, 20]]) {
    const camp = iceCamp(1, "large"), solid = camp.group.getObjectByName("solid");
    if (!(solid instanceof THREE.SkinnedMesh)) throw new Error("no solid mesh");
    const pose = () => Array.from(solid.skeleton.boneMatrices ?? []);
    let before = pose();
    for (let i = 1; i < 6; i++) {
      camp.update(i / 10, STEP, [], 1);
      const now = pose();
      expect(now).not.toEqual(before);
      before = now;
      for (const d of views) {
        camp.detail(d);
        expect(camp.group.getObjectByName("solid")?.visible).toBe(d < 100);
        expect(camp.group.getObjectByName("pool")?.visible).toBe(d < 100);
      }
    }
  }
});
