import { expect, test } from "bun:test";
import { gunzipSync } from "bun";
import { DepthTexture, type InstancedBufferGeometry, ShaderLib, type MeshStandardMaterial, type WebGLProgramParametersWithUniforms } from "three";
import { View } from "../src/stage";
import { Terrain } from "../src/terrain";
import { levelOf } from "../src/valley";
import { buildWorld, height } from "../src/world";

const g = gunzipSync(new Uint8Array(await Bun.file(`${import.meta.dir}/../assets/valley.bin`).arrayBuffer())), raw = g.buffer.slice(g.byteOffset, g.byteOffset + g.byteLength) as ArrayBuffer;
const FULL = 3969, TOP = 0.863;
function pair(id: string) {
  const w = buildWorld(raw, levelOf(id)), land = new Terrain(w), depth = new DepthTexture(1, 1), views = [0, 1].map(() => new View(land.view(), w, depth)), [x, z] = [w.track.x[0], w.track.z[0]];
  for (const v of views) { v.cam.position.set(x, height(w, x, z) + 6, z); v.cam.lookAt(x + w.track.tx[0] * 50, height(w, x, z), z + w.track.tz[0] * 50); }
  const compile = (m: MeshStandardMaterial) => { const s = { uniforms: {}, vertexShader: ShaderLib.standard.vertexShader, fragmentShader: ShaderLib.standard.fragmentShader } as WebGLProgramParametersWithUniforms; m.onBeforeCompile(s, null!); return s; };
  const ground = compile(land.material), studs = compile(land.studMaterial);
  const draw = (i: number, rush: number, multi = true) => { const v = views[i]; v.rush = rush; v.prepare(0, 0, 0.8, 600, 0, 0, multi); return { studs: v.land.studs.count, tiles: (v.land.mesh.geometry as InstancedBufferGeometry).instanceCount, radius: studs.uniforms.studRadius.value as number }; };
  return { views, ground, studs, draw };
}
const lake = pair("lake"), full = lake.draw(0, 0);

test("only a fast split view is reduced, and each pane keeps its own detail", () => {
  expect(full).toMatchObject({ studs: FULL, radius: 27 });
  const fast = lake.draw(0, TOP); expect(fast.radius).toBeCloseTo(13, 5); expect(fast.studs).toBeLessThan(FULL * 0.3); expect(fast.tiles).toBeLessThan(full.tiles);
  expect(lake.draw(1, 0)).toEqual(full); expect(lake.draw(0, TOP)).toEqual(fast); expect(lake.views[1].land.studs.count).toBe(FULL);
  expect(lake.draw(0, 0.45)).toMatchObject({ studs: FULL, radius: 27 });
  expect(lake.draw(0, TOP, false)).toMatchObject({ studs: FULL, radius: 27 }); expect(lake.draw(0, 0)).toEqual(full);
});

test("speeding up and slowing down is gradual and every stud inside the radius is drawn", () => {
  const { land } = lake.views[0], so = land.studs.geometry.getAttribute("so"), path = Array.from({ length: 101 }, (_, k) => k / 100), up = path.map(r => lake.draw(0, r));
  expect(path.toReversed().map(r => lake.draw(0, r)).reverse()).toEqual(up);
  up.forEach((a, k) => { if (k) { expect(a.radius).toBeLessThanOrEqual(up[k - 1].radius); expect(up[k - 1].radius - a.radius).toBeLessThan(1); } });
  for (const rush of [0, 0.6, 0.7, 0.8, TOP]) {
    const { studs, radius } = lake.draw(0, rush), drawn = new Set(Array.from({ length: studs }, (_, i) => `${so.getX(i)},${so.getY(i)}`));
    for (const fx of [0, 0.4, 0.799]) for (const fz of [0, 0.4, 0.799]) for (let j = -40; j < 40; j++) for (let i = -40; i < 40; i++)
      if (Math.hypot((i + 0.5) * 0.8 - fx, (j + 0.5) * 0.8 - fz) < radius && !drawn.has(`${i},${j}`)) throw Error(`missing stud ${i},${j} at rush ${rush}`);
  }
});

test("solid and drawn-on studs change over at the same live radius", () => {
  expect(lake.ground.uniforms.studRadius).toBe(lake.studs.uniforms.studRadius);
  expect(lake.ground.fragmentShader).toContain("smoothstep(studRadius-7.,studRadius,distance(vW.xz,focus.xz))");
  expect(lake.studs.vertexShader).toContain("1.-smoothstep(studRadius-5.,studRadius,distance(at,focus.xz))");
});

test.each(["canyon", "iceway"])("the %s keeps its terrain detail at speed", id => {
  const { draw } = pair(id), slow = draw(0, 0.55), fast = draw(0, TOP); expect(slow.studs).toBe(FULL); expect(fast.studs).toBeLessThan(FULL * 0.3); expect(fast.tiles).toBe(slow.tiles);
}, 20000);
