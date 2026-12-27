import { expect, test } from "bun:test";
import { gunzipSync } from "bun";
import { Vector3 } from "three";
import { Cabin } from "../src/cabin";
import { Kit } from "../src/kit";
import { LEVELS } from "../src/levels";
import { STARTERS } from "../src/rider";
import { idle, Sled } from "../src/sim";
import { CORNER } from "../src/tree";
import { TREES, spruce } from "../src/folk";
import { Walker } from "../src/walk";
import { buildWorld, height } from "../src/world";

const read = async (n: string) => { const g = gunzipSync(new Uint8Array(await Bun.file(`${import.meta.dir}/../assets/${n}.bin`).arrayBuffer())); return g.buffer.slice(g.byteOffset, g.byteOffset + g.byteLength) as ArrayBuffer; };
const kit = new Kit(await read("cabin")), S = Cabin.STAIRS;
test("on every map you walk straight from the snow up the stairs and in, also when you are not in the middle, and the door opens for you", async () => {
  for (const l of LEVELS) {
    const w = buildWorld(await read(l.survey), l), cabin = new Cabin(kit, w.cabinY); let bangs = 0;
    for (const off of [0, -1, 1]) {
      cabin.open = cabin.wantOpen = 0; const p = new Walker(w, cabin, [], STARTERS[0].look); p.put(-17, S.z + off, Math.PI / 2); let t = 0;
      for (; t < 8 && !p.indoors; t += 1 / 240) { if (p.x > S.x + off) p.face(Math.PI); p.step({ ...idle(), throttle: 1 }, 1 / 240); if (cabin.greet([p])) bangs++; cabin.open += (cabin.wantOpen - cabin.open) * (1 - Math.exp(-5 / 240)); }
      const why = `${l.id} ${off}: ${p.x.toFixed(1)} ${(p.y - cabin.y).toFixed(1)} ${p.z.toFixed(1)}`; expect(p.indoors, why).toBe(true); expect(t, why).toBeLessThan(4.5);
    }
    expect(bangs).toBe(3); expect(cabin.greet([{ x: 40, y: height(w, 40, 0), z: 0 }])).toBe(true); expect(cabin.wantOpen).toBe(0);
    const p = new Walker(w, cabin, [], STARTERS[0].look); cabin.open = 0; p.put(S.x, -6, Math.PI, cabin.y + 5.1); for (let i = 0; i < 480; i++) p.step({ ...idle(), throttle: 1 }, 1 / 240); expect(p.indoors).toBe(false);
  }
}, 60000);
test("a sled bounces off the stairs instead of driving through them", async () => {
  const w = buildWorld(await read(LEVELS[0].survey), LEVELS[0]), cabin = new Cabin(kit, w.cabinY);
  for (const [x, z] of [[S.foot, S.z], [S.foot + 0.8, -7], [-6, -10.8], [-2, -10]]) { const s = { x, y: w.cabinY, z, vx: 0, vz: 5 } as Sled; cabin.block(s); expect(s.x < S.foot || s.z < S.z - S.wide / 2 || s.z > -7.2).toBe(true); }
});
test("each Christmas tree fits the room, with a hand's width under the ceiling", () => {
  const cabin = new Cabin(kit, 0), at = new Vector3(); TREES.forEach((t, k) => { const m = spruce(k, 0.65); m.updateMatrix(); m.geometry.computeBoundingBox(); const b = m.geometry.boundingBox?.clone().applyMatrix4(m.matrix); if (!b) throw new Error("no tree"); const F = Cabin.FLOOR; expect(b.min.x + CORNER.x, t.name).toBeGreaterThan(F.x0); expect(b.max.z + CORNER.z, t.name).toBeLessThan(F.z1 + 0.1); expect(b.max.y).toBeGreaterThan(6.8); at.set(CORNER.x, F.y + b.max.y + 0.7, CORNER.z); expect(at.y, t.name).toBeLessThan(15.3); }); void cabin;
});
