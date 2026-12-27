import { expect, test } from "bun:test";
import { InstancedMesh, Matrix4, PerspectiveCamera, Vector3 } from "three";
import { scatterSets } from "../src/props";
import type { World } from "../src/world";

/** Pines at [x, z, size], on flat ground, for a rider at the middle and a camera behind them, to the south. */
function wood(...trees: [number, number, number][]) {
  const n = trees.length, col = (k: number) => Float32Array.from(trees, t => t[k]);
  const set = scatterSets({ track: { open: true, n: 0 }, trees: { n, x: col(0), y: new Float32Array(n), z: col(1), size: col(2), kind: new Uint8Array(n), gone: new Float32Array(n), now: 0 } } as unknown as World)[0];
  const near = set.group.children[0] as InstancedMesh, m = new Matrix4(), rider = new Vector3();
  const seen = () => Array.from({ length: near.count }, (_, i) => { near.getMatrixAt(i, m); return trees.findIndex(t => Math.abs(t[0] - m.elements[12]) + Math.abs(t[1] - m.elements[14]) < 1e-3); }).sort((a, b) => a - b);
  const pass = (hook: "onBeforeRender" | "onBeforeShadow") => { (near[hook] as () => void)(); return seen(); };
  return { rider, view(x: number, y: number, z: number, on = true) {
    const cam = new PerspectiveCamera(62, 1.6, 0.4, 16000); cam.position.set(x, y, z); cam.lookAt(0, 2, 0); cam.updateMatrixWorld();
    set.update(cam, 0); set.reveal(cam.position, on ? rider : null); const shadow = pass("onBeforeShadow"), drawn = pass("onBeforeRender"); return { drawn, shadow };
  } };
}

test("a pine around the camera or on the way to the rider is not drawn, but keeps its shadow", () => {
  const w = wood([1.4, 5.7, 1.4], [30, 30, 1], [0.5, 9, 1.4], [-30, 20, 1]);
  expect(w.view(0, 4.7, 7.5)).toEqual({ drawn: [1, 3], shadow: [0, 1, 2, 3] });
  expect(w.view(0, 4.7, 7.5, false)).toEqual({ drawn: [0, 1, 2, 3], shadow: [0, 1, 2, 3] });
});

test("trees past the rider, beside the view, below it and far behind the camera stay", () => {
  const w = wood([0, -1.2, 1.4], [6, 4, 1], [-6, 4, 1], [0, 4, 0.2], [0, 14, 1]);
  expect(w.view(0, 4.7, 7.5).drawn).toEqual([0, 1, 2, 3, 4]);
});

test("it follows the camera round to either side", () => {
  const w = wood([5, 0, 1], [-5, 0, 1]);
  expect(w.view(7.5, 4.7, 0).drawn).toEqual([1]); expect(w.view(-7.5, 4.7, 0).drawn).toEqual([0]); expect(w.view(0, 4.7, 7.5).drawn).toEqual([0, 1]);
});

test("a tree at the edge of the view does not flicker", () => {
  const w = wood([0, 4, 1], [0, 40, 1]), at = (x: number) => { w.rider.x = x; return Number(w.view(x, 4.7, 7.5).drawn.includes(0)); };
  const path = Array.from({ length: 41 }, (_, i) => i / 10), out = path.map(at), back = path.toReversed().map(at).reverse();
  const gone = (a: number[]) => a.lastIndexOf(0); expect(out[0]).toBe(0); expect(out.at(-1)).toBe(1);
  expect(gone(out)).toBeGreaterThan(gone(back) + 2); for (const a of [out, back]) expect(a).toEqual(a.map((_, i) => +(i > gone(a))));
});
