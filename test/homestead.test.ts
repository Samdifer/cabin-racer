import { expect, setDefaultTimeout, test } from "bun:test";
import * as THREE from "three";
import { MeshBVH } from "three-mesh-bvh";
import { Build } from "../src/build";
import { homestead, type Homestead } from "../src/homestead";

setDefaultTimeout(60000);
const KINDS: Homestead["kind"][] = ["cabin", "loft", "cross", "barn", "garage", "shed"], ROOF = 0x7a1f1c, SNOW = 0xeaf0f8;
const SIZES = [[5, 4], [5.4, 4.2], [7, 7], [10, 5], [14, 11], [20, 12], [26, 5], [44, 23]], PITCHES = [[3, 1.15], [3, 5.5], [4.2, 2.8], [5, 3], [6.8, 1.15], [6.8, 5.5]];
const cases = KINDS.flatMap(kind => SIZES.flatMap(([w, d]) => PITCHES.map(([eave, rise]) => ({ w, d, home: { kind, eave, rise }, name: `${kind} ${w}x${d} eave ${eave} rise ${rise}` }))));

class Checked extends Build {
  put(points: [number, number, number][], faces: number[][], color: number) {
    const at = (i: number) => new THREE.Vector3(...points[i]), mid = points.reduce((s, _, i) => s.add(at(i)), new THREE.Vector3()).divideScalar(points.length), edges = new Map<string, number>(); let volume = 0;
    for (const f of faces) {
      f.forEach((a, i) => { const c = f[(i + 1) % f.length], key = a < c ? `${a},${c}` : `${c},${a}`; edges.set(key, (edges.get(key) ?? 0) + (a < c ? 1 : -1)); });
      for (let i = 2; i < f.length; i++) volume += at(f[0]).sub(mid).dot(at(f[i - 1]).sub(mid).cross(at(f[i]).sub(mid))) / 6;
    }
    expect(volume).toBeGreaterThan(0); expect([...edges.values()].every(n => n === 0)).toBe(true);
    return super.put(points, faces, color);
  }
}
function make(w: number, d: number, home: Homestead, b = new Build(), glow = new Build()) {
  homestead(b, glow, w, d, ROOF, home);
  const parts = [b, glow].map(p => p.geometry());
  return { parts, triangles: parts.reduce((n, g) => n + g.index!.count / 3, 0) };
}
function solid(w: number, d: number, home: Homestead) {
  const trees = make(w, d, home).parts.map((g, k) => ({ g, lit: k === 1, bvh: new MeshBVH(g) }));
  return (x: number, y: number, z: number, dx: number, dy: number, dz: number) => {
    const ray = new THREE.Ray(new THREE.Vector3(x, y, z), new THREE.Vector3(dx, dy, dz));
    return trees.flatMap(({ g, lit, bvh }) => { const hit = bvh.raycastFirst(ray, THREE.FrontSide); return hit ? [{ distance: hit.distance, lit, color: () => new THREE.Color().fromBufferAttribute(g.attributes.color as THREE.BufferAttribute, hit.face!.a).getHex() }] : []; }).sort((a, b) => a.distance - b.distance)[0];
  };
}

test("every home is closed, finite geometry that stays inside its plot", () => {
  for (const { w, d, home, name } of cases) {
    const { parts, triangles } = make(w, d, home, new Checked(), new Checked());
    expect(triangles, name).toBeLessThan(1000);
    let low = Infinity, high = -Infinity, ground = -Infinity, above = -Infinity;
    for (const g of parts) {
      const p = g.attributes.position, index = g.index!, v = (i: number) => new THREE.Vector3().fromBufferAttribute(p, index.getX(i));
      expect(Array.from(p.array).every(Number.isFinite), name).toBe(true);
      let thin = Infinity; for (let i = 0; i < index.count; i += 3) { const a = v(i); thin = Math.min(thin, v(i + 1).sub(a).cross(v(i + 2).sub(a)).length()); }
      expect(thin, name).toBeGreaterThan(1e-5);
      for (let i = 0; i < p.count; i++) {
        const y = p.getY(i), out = Math.max(Math.abs(p.getX(i)) - w / 2, Math.abs(p.getZ(i)) - d / 2);
        low = Math.min(low, y); high = Math.max(high, y); if (y < 2.6) ground = Math.max(ground, out); else above = Math.max(above, out);
      }
    }
    expect(ground, name).toBeLessThan(0.25); expect(above, name).toBeLessThan(0.65); expect(low, name).toBeGreaterThanOrEqual(0); expect(high, name).toBeLessThan(home.eave + home.rise + 1.6);
  }
});

test("the entry is bare wall, front and back", () => {
  for (const { w, d, home, name } of cases) {
    const cast = solid(w, d, home); let near = Infinity, far = -Infinity;
    for (const side of [1, -1]) for (const u of [-1.42, -0.9, -0.3, 0.3, 0.9, 1.42]) for (const y of [0.05, 0.8, 1.6, 2.2, 2.53]) {
      const out = 3 - cast(-w / 5 + u, y, side * (d / 2 + 3), 0, 0, -side).distance;
      near = Math.min(near, out); far = Math.max(far, out);
    }
    expect(far, name).toBeLessThan(0.01); expect(near, name).toBeGreaterThan(-0.08);
  }
});

test("snow lies on the roof, its colour shows at the eaves, and there is light in the front", () => {
  for (const { w, d, home, name } of cases) {
    const cast = solid(w, d, home), seen = { snow: 0, roof: 0, all: 0 }; let lit = 0;
    for (let i = 0; i < 24; i++) for (let v = -d / 2 - 0.6; v < d / 2 + 0.6; v += 0.3) {
      const hit = cast(((i + 0.5) / 24 - 0.5) * (w + 0.7), 30, v, 0, -1, 0); if (!hit) continue;
      const c = hit.color(); seen.all++; if (c === SNOW) seen.snow++; if (c === ROOF) seen.roof++;
    }
    expect(seen.snow / seen.all, name).toBeGreaterThan(0.6); expect(seen.roof, name).toBeGreaterThan(0);
    for (let x = -w / 2; x < w / 2; x += 0.23) for (let y = 1.3; y < home.eave; y += 0.13) if (cast(x, y, d / 2 + 5, 0, 0, -1)?.lit) lit++;
    expect(lit, name).toBeGreaterThan(0);
  }
});

test("a home follows the frame it is given", () => {
  const home: Homestead = { kind: "cross", eave: 4, rise: 3 }, here = make(14, 11, home).parts, there = make(14, 11, home, new Build().at(50, 7, -20, 0.6), new Build().at(50, 7, -20, 0.6)).parts;
  const turn = new THREE.Matrix4().makeRotationY(0.6).setPosition(50, 7, -20);
  here.forEach((g, k) => { const p = g.attributes.position, q = there[k].attributes.position; for (let i = 0; i < p.count; i++) expect(new THREE.Vector3().fromBufferAttribute(p, i).applyMatrix4(turn).distanceTo(new THREE.Vector3().fromBufferAttribute(q, i))).toBeLessThan(1e-4); });
});

test("typical homes stay under 550 triangles, and tall lofts under 650", () => {
  for (const [kind, w, d, eave, rise] of [["cabin", 14, 11, 3.6, 3], ["cabin", 24, 10, 3.2, 2.4], ["loft", 14, 13, 6, 4.2], ["cross", 20, 12, 3.8, 3.2], ["barn", 26, 9, 4.2, 3], ["garage", 12, 10, 3.4, 2.4], ["shed", 6, 5, 3, 1.4]] as const) {
    const { triangles } = make(w, d, { kind, eave, rise }); console.log(`${kind} ${w}x${d} eave ${eave} rise ${rise}: ${triangles} triangles`);
    expect(triangles, kind).toBeLessThan(kind === "loft" ? 650 : 550);
  }
  console.log("largest of all cases: " + cases.map(c => ({ n: make(c.w, c.d, c.home).triangles, name: c.name })).sort((a, b) => b.n - a.n).slice(0, 3).map(c => `${c.name} = ${c.n}`).join("; "));
});
