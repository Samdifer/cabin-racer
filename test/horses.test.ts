/** Horse mode changes the words and the ride, never the race. */
import { expect, test } from "bun:test";
import * as THREE from "three";
import lines from "../src/lines.json";
import { asHorse } from "../src/rider";
import { RAINBOW, Rainbow } from "../src/steed";
import { restore } from "../src/ui";
import { N, SQUARE, type World } from "../src/world";

const flat = { ...SQUARE, h: new Float32Array(N * N) } as unknown as World;

test("on a horse nobody talks about sleds or engines", () => {
  const all = [...Object.values(lines), "Rebuilding"];
  expect(all.map(asHorse).filter(t => /\b(sleds?|engines?|machines?|motors?|snowmobiles?|rebuild\w*)\b/i.test(t))).toEqual([]);
  expect(all.map(asHorse).filter(t => /\ban horse|\ba a\b|your your/i.test(t))).toEqual([]);
});
test("the choice is kept, and old saves ride snowmobiles", () => {
  expect(restore({ settings: { horses: true } }).settings.horses).toBe(true);
  for (const junk of [{}, { horses: "yes" }, { horses: 1 }]) expect(restore({ settings: junk }).settings.horses).toBe(false);
});
test("a leap across the map leaves no rainbow and does not count as distance", () => {
  const r = new Rainbow(flat, 8), far = () => (r.mesh.material as THREE.ShaderMaterial).uniforms.head.value as number; expect(RAINBOW).toHaveLength(7);
  r.add(0, 0, 0, 1, 0, 0, true, 1); r.add(0, 0, 5, 1, 0, .1, true, 1); r.add(0, 0, 10, 1, 0, .2, true, 1); const before = far(); expect(before).toBeCloseTo(10, 0);
  r.add(500, 0, 400, 1, 0, .3, true, 1); expect(far()).toBe(before); r.add(500, 0, 406, 1, 0, .4, true, 1); expect(far()).toBeCloseTo(before + 6, 0);
});
