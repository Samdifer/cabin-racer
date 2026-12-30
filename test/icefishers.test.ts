import { describe, expect, test } from "bun:test";
import * as THREE from "three";
import { iceCamp, type IceCamp, type Line, type Mover } from "../src/icefishers";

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

interface Part { bone: number; pivot: THREE.Vector3; box: THREE.Box3 }
const visibleParts = (camp: IceCamp): Part[] => {
  const found = new Map<number, Part>(), v = new THREE.Vector3(), m = new THREE.Matrix4();
  for (const name of ["solid", "trim"]) {
    const mesh = camp.group.getObjectByName(name);
    if (!(mesh instanceof THREE.SkinnedMesh)) throw new Error(`no ${name} mesh`);
    const at = mesh.geometry.attributes.position, bone = mesh.geometry.attributes.skinIndex, all = mesh.skeleton.boneMatrices ?? [];
    for (let i = 0; i < at.count; i++) {
      const b = bone.getX(i);
      if (all[b * 16 + 15] === 0) continue;
      m.fromArray(all, b * 16);
      const part = found.get(b) ?? { bone: b, pivot: new THREE.Vector3().setFromMatrixPosition(m), box: new THREE.Box3() };
      found.set(b, part);
      part.box.expandByPoint(v.fromBufferAttribute(at, i).applyMatrix4(m));
    }
  }
  return [...found.values()];
};
const flat = (p: { x: number; z: number }, q: { x: number; z: number }) => Math.hypot(p.x - q.x, p.z - q.z);
const anglerAndStool = (camp: IceCamp, f: { x: number; z: number }) => {
  const near = visibleParts(camp).filter(p => flat(p.pivot, f) < 0.9);
  const body = near.filter(p => p.pivot.y > 0.05), stool = near.find(p => p.pivot.y === 0 && flat(p.pivot, f) < 1e-3);
  return { body, stool, top: Math.max(...body.map(p => p.box.max.y)), foot: Math.min(...body.map(p => p.box.min.y)) };
};

describe("people are the size of people", () => {
  const inOpen = (camp: IceCamp) => of(camp, "fisher").filter(f => of(camp, "hut").every(h => flat(h, f) > 4));
  test("standing fishers are about 1.8 m tall with their boots on the ice", () => {
    let standing = 0;
    for (const size of ["small", "large"] as const) for (const seed of [0, 1, 2, 3]) {
      const camp = iceCamp(seed, size);
      play(camp, 0, 1.5);
      for (const f of inOpen(camp)) {
        const { stool, top, foot } = anglerAndStool(camp, f);
        if (stool) continue;
        standing++;
        expect(top).toBeGreaterThan(1.65);
        expect(top).toBeLessThan(1.95);
        expect(Math.abs(foot)).toBeLessThan(0.05);
      }
    }
    expect(standing).toBeGreaterThan(12);
  }, SLOW);
  test("seated fishers rest on a stool of their own size with their boots on the ice", () => {
    let seated = 0;
    for (const size of ["small", "large"] as const) for (const seed of [0, 1, 2, 3]) {
      const camp = iceCamp(seed, size);
      play(camp, 0, 1.5);
      for (const f of inOpen(camp)) {
        const { body, stool, top, foot } = anglerAndStool(camp, f);
        if (!stool) continue;
        seated++;
        const seat = stool.box.max.y;
        expect(seat).toBeGreaterThan(0.25);
        expect(seat).toBeLessThan(0.5);
        expect(Math.abs(stool.box.min.y)).toBeLessThan(0.05);
        expect(Math.abs(foot)).toBeLessThan(0.05);
        expect(top).toBeGreaterThan(1.3);
        expect(top).toBeLessThan(1.7);
        const resting = body.filter(p => p.box.min.y < seat && p.pivot.y > seat && p.box.intersectsBox(stool.box));
        expect(resting.length).toBeGreaterThanOrEqual(2);
      }
    }
    expect(seated).toBeGreaterThan(8);
  }, SLOW);
  test("the line runs from the rod tip down into the hole", () => {
    for (const seed of [0, 1, 2, 3]) {
      const camp = iceCamp(seed, "small");
      play(camp, 0, 1.5);
      of(camp, "fisher").forEach((f, i) => {
        const hole = camp.holes[i], all = visibleParts(camp);
        const line = all.find(p => Math.abs(p.box.min.y - 0.06) < 1e-3 && p.pivot.y > 0.5 && flat(p.pivot, f) < 3 && p.box.distanceToPoint(new THREE.Vector3(hole.x, 0.06, hole.z)) < 0.02);
        if (!line) throw new Error("no line in the hole");
        expect(flat(line.pivot, hole)).toBeLessThan(0.8);
        expect(all.some(p => p !== line && flat(p.pivot, f) < 1.6 && p.pivot.y > 0.05 && p.box.distanceToPoint(line.pivot) < 0.05)).toBe(true);
      });
    }
  });
  test("a smashed fisher comes back the same size", () => {
    const camp = iceCamp(1, "small"), i = camp.colliders.findIndex(c => c.kind === "fisher"), f = { ...camp.colliders[i] };
    let t = play(camp, 0, 1.5);
    const before = anglerAndStool(camp, f);
    camp.smash(i);
    t = play(camp, t, 1);
    expect(anglerAndStool(camp, f).body).toEqual([]);
    play(camp, t, 13);
    const after = anglerAndStool(camp, camp.colliders[i]);
    expect(after.stool?.box.max.y).toBeCloseTo(before.stool?.box.max.y ?? NaN, 5);
    expect(after.top).toBeGreaterThan(1.3);
    expect(after.top).toBeLessThan(2.4);
  });
  test("a tip-up catch is held clear of the ice", () => {
    const camp = iceCamp(0, "small");
    let t = play(camp, 0, 1), top = 0, low = NaN;
    const idle = new Set(visibleParts(camp).map(p => p.bone));
    while (t < 20) {
      t = play(camp, t, 0.8);
      const fish = visibleParts(camp).filter(p => !idle.has(p.bone));
      const mouth = Math.max(0, ...fish.map(p => p.pivot.y));
      if (mouth > top) { top = mouth; low = Math.min(...fish.map(p => p.box.min.y)); }
    }
    expect(low).toBeGreaterThan(0.1);
  }, SLOW);
  test("the far boxes match the near people", () => {
    const camp = iceCamp(1, "small"), far = camp.group.getObjectByName("far");
    if (!(far instanceof THREE.Mesh)) throw new Error("no far mesh");
    const at = far.geometry.attributes.position;
    for (const f of of(camp, "fisher")) {
      let top = 0;
      for (let i = 0; i < at.count; i++) if (Math.hypot(at.getX(i) - f.x, at.getZ(i) - f.z) < 0.9) top = Math.max(top, at.getY(i));
      expect(top).toBeGreaterThan(1.3);
      expect(top).toBeLessThan(1.95);
    }
  });
});

describe("two riders at one hole", () => {
  const BOBBER = 0.2, WATER = 0.66;
  const setup = () => {
    const camp = iceCamp(3, "small"), hole = camp.holes.length - 1;
    let t = 0;
    const cast = (rod = 0): Line => {
      const line = camp.cast(hole, rod);
      if (!line) throw new Error("The hole refused a line");
      return line;
    };
    const show = (seconds = 0.6) => { camp.detail(20); t = play(camp, t, seconds); };
    const over = (up: boolean) => {
      const solid = camp.group.getObjectByName("solid");
      if (!(solid instanceof THREE.SkinnedMesh)) throw new Error("no solid mesh");
      const m = solid.skeleton.boneMatrices ?? [], at = camp.holes[hole], found: { x: number; z: number }[] = [];
      for (let k = 0; k < m.length; k += 16) {
        const x = m[k + 12] - at.x, y = m[k + 13], z = m[k + 14] - at.z;
        if (m[k + 15] && Math.hypot(x, z) < WATER && y > 1 === up) found.push({ x, z });
      }
      return found;
    };
    return { camp, hole, cast, show, bobbers: () => over(false), catches: () => over(true) };
  };
  const until = (line: Line, done: (line: Line) => boolean, hook = true): string => {
    for (let frame = 0; frame < 2400; frame++) {
      const g = line.game, said = line.reel(1 / 60, hook && g.phase === "bite", g.depth + g.velocity * .1 < g.fish);
      if (said || done(line)) return said ?? "";
    }
    throw new Error("The line never got there");
  };
  const land = (line: Line) => { until(line, () => false); expect(line.game.phase).toBe("landed"); };

  test("each has a bobber and a rod of their own", () => {
    const { cast, show, bobbers } = setup();
    show();
    expect(bobbers()).toEqual([]);
    const a = cast(0), b = cast(2);
    show();
    const [p, q, ...rest] = bobbers();
    expect(rest).toEqual([]);
    expect(Math.hypot(p.x - q.x, p.z - q.z)).toBeGreaterThan(BOBBER * 2);
    for (const o of [p, q]) expect(Math.hypot(o.x, o.z) + BOBBER).toBeLessThan(WATER);
    expect(b.game.band).toBeGreaterThan(a.game.band);
    until(a, line => line.game.phase === "bite");
    expect(b.game.phase).toBe("wait");
    expect(b.game.time).toBe(0);
  });
  test("a cancelled or lost line leaves the other one in the water", () => {
    const { cast, show, bobbers } = setup();
    const a = cast(), b = cast();
    show();
    const both = bobbers();
    a.cancel();
    show(0.1);
    const [left, ...rest] = bobbers();
    expect(rest).toEqual([]);
    expect(both).toContainEqual(left);
    const again = cast();
    expect(until(again, () => false, false)).toBe("It got away!");
    show(0.1);
    expect(bobbers()).toEqual([left]);
    land(b);
  });
  test("both recast at once while their catches hang in the air", () => {
    const { camp, hole, cast, show, bobbers, catches } = setup();
    const a = cast(), b = cast();
    land(a);
    const a2 = cast();
    show();
    expect(bobbers().length).toBe(2);
    expect(catches().length).toBeGreaterThan(0);
    land(b);
    const b2 = cast();
    show();
    expect(bobbers().length).toBe(2);
    expect(camp.cast(hole, 0)).toBeNull();
    show(3.5);
    expect(catches()).toEqual([]);
    expect(bobbers().length).toBe(2);
    land(a2); land(b2);
  });
  test("two catches landed together rise apart, and each drops back into the hole", () => {
    for (const seed of [3, 4, 5, 6, 7, 8]) {
      const camp = iceCamp(seed, "small"), at = camp.holes[camp.holes.length - 1];
      const lines = [camp.cast(camp.holes.length - 1, 0), camp.cast(camp.holes.length - 1, 0)];
      for (const line of lines) { if (!line) throw new Error("The hole refused a line"); land(line); }
      const before = new Set(visibleParts(camp).map(p => p.bone));
      const hanging = () => visibleParts(camp).filter(p => !before.has(p.bone) && p.pivot.y > 0.7 && flat(p.pivot, at) < 1.6);
      for (let k = STEP; k < 2.95; k += STEP) {
        camp.update(k, STEP, [], 0);
        if (Math.round(k / STEP) % 3) continue;
        const up = hanging(), left = up.filter(p => p.pivot.x < at.x), right = up.filter(p => p.pivot.x > at.x);
        if (k > 0.4 && k < 2.5) {
          expect(left.length).toBeGreaterThan(0);
          expect(right.length).toBeGreaterThan(0);
          expect(Math.min(...right.map(p => p.box.min.x)) - Math.max(...left.map(p => p.box.max.x))).toBeGreaterThan(0);
        }
        if (k > 2.8) for (const p of up) expect(flat(p.pivot, at)).toBeLessThan(WATER);
      }
    }
  }, SLOW);
  test("a catch on its own, or beside one at another hole, stays over its hole", () => {
    const camp = iceCamp(3, "small"), here = camp.holes.length - 1;
    for (const hole of [here, 0]) { const line = camp.cast(hole, 0); if (!line) throw new Error("The hole refused a line"); land(line); }
    for (let k = STEP; k < 2.5; k += STEP) {
      camp.update(k, STEP, [], 0);
      if (k > 0.4 && Math.round(k / STEP) % 5 === 0) expect(visibleParts(camp).some(p => p.pivot.y > 1.5 && Math.abs(flat(p.pivot, camp.holes[here]) - Math.hypot(0.22, 0.22)) < 1e-3)).toBe(true);
    }
  });
  test("a finished line cannot touch the line that took its place", () => {
    const { cast, show, bobbers } = setup();
    const lost = cast();
    until(lost, () => false, false);
    const cancelled = cast();
    cancelled.cancel();
    const landed = cast();
    land(landed);
    const fish = landed.caught;
    show(3.5);
    const next = cast();
    for (const old of [lost, cancelled, landed]) { old.cancel(); expect(old.reel(9, true, true)).toBeNull(); }
    show(0.1);
    expect(bobbers().length).toBe(1);
    land(next);
    expect(landed.caught).toBe(fish);
  });
  test("reset pulls in both lines for good, and holes that do not exist take none", () => {
    const { camp, cast, show, bobbers } = setup();
    const a = cast(), b = cast();
    camp.reset();
    for (const old of [a, b]) for (let i = 0; i < 6; i++) expect(old.reel(1, false, false)).toBeNull();
    show(0.1);
    expect(bobbers()).toEqual([]);
    for (const bad of [-1, 0.5, NaN, camp.holes.length]) expect(camp.cast(bad, 0)).toBeNull();
    for (let i = 0; i < 4; i++) cast();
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
