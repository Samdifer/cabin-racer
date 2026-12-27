import * as THREE from "three";
/** The real cabin kit, exactly as printed: 391 bricks (the base plate becomes the snowy yard), a light shell for the open world, and both snowmobiles. */
type Entry = [vStart: number, vCount: number, fStart: number, triangles: number, fSize: number];
interface Head { index: Record<string, Entry>; shell: Record<string, string>; items: [string, number[], string, number, string][]; door: { name: string; opened: number; closed: number }; snow: { pieces: [string, number, string, string, string][] }; chapters: [number, string][]; steps: [number, string, number][] }
export const MM = 0.1;                     // 1 mm of the model is 10 cm in the game, so a stud is 0.8 m
/** Model axes are x east, y north, z up with the base plate corner at 0. */
export const toYard = new THREE.Matrix4().set(MM, 0, 0, -112 * MM, 0, 0, MM, 0, 0, -MM, 0, 112 * MM, 0, 0, 0, 1);
export const PAINT: Record<string, number> = { "#C9A27E": 0x97805f, "#161616": 0x1b1d22, "#6E8B4E": 0xe9eef6, "#9A9EA2": 0x8b929b, "#F2F2F0": 0xeeeeea };
export class Kit {
  readonly head: Head; private base: number;
  constructor(private raw: ArrayBuffer) { const n = new DataView(raw).getUint32(0, true); this.head = JSON.parse(new TextDecoder().decode(new Uint8Array(raw, 4, n))) as Head; this.base = 4 + n; }
  shape(name: string) {
    const [v, n, f, m, size] = this.head.index[name], q = new Int16Array(this.raw, this.base + v, n * 3), p = new Float32Array(n * 3); for (let i = 0; i < p.length; i++) p[i] = q[i] / 100;
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(p, 3)); g.setIndex(new THREE.BufferAttribute(size === 2 ? new Uint16Array(this.raw, this.base + f, m * 3) : new Uint32Array(this.raw, this.base + f, m * 3), 1)); return g;
  }
  /** The cabin as you ride past it and walk through it. The bake leaves out the roof frames that fill the kit's upper room. */
  shell() { return merge(Object.entries(this.head.shell).map(([c, name]) => ({ g: this.shape(name), m: toYard, color: PAINT[c] ?? 0xffffff }))); }
  /** Sled with the nose at -z, runners at y = 0. `hull` and `trim` replace the kit colours; the passenger wears the trim. */
  sled(model: "Aspen" | "Summit", hull: number, trim: number, roles: string[]) {
    const mid = model === "Aspen" ? 29 : 38, m = new THREE.Matrix4().set(0, MM, 0, 0, 0, 0, MM, 0, MM, 0, 0, -mid * MM, 0, 0, 0, 1), swap: Record<string, number> = { "#E34D22": hull, "#027F91": hull, "#168982": trim, "#EF753C": trim, "#434E5A": trim };
    return merge(this.head.snow.pieces.filter(p => p[0] === model && roles.includes(p[4])).map(p => ({ g: this.shape(p[2]), m, color: swap[p[3]] ?? parseInt(p[3].slice(1), 16) })));
  }
}
export function merge(parts: { g: THREE.BufferGeometry; m: THREE.Matrix4; /** null keeps the colours it has. */ color: number | null }[]) {
  let nv = 0, nf = 0; for (const p of parts) { nv += p.g.attributes.position.count; nf += p.g.index?.count ?? 0; }
  const pos = new Float32Array(nv * 3), col = new Float32Array(nv * 3), idx = new Uint32Array(nf), v = new THREE.Vector3(), c = new THREE.Color(); let o = 0, q = 0;
  for (const p of parts) { const a = p.g.attributes.position, own = p.color === null ? p.g.attributes.color : null, start = o; if (p.color !== null) c.set(p.color); for (let i = 0; i < a.count; i++, o++) { v.fromBufferAttribute(a, i).applyMatrix4(p.m); pos.set([v.x, v.y, v.z], o * 3); if (own) c.fromBufferAttribute(own, i); col.set([c.r, c.g, c.b], o * 3); } const f = p.g.index; if (f) for (let i = 0; i < f.count; i++) idx[q++] = f.getX(i) + start; }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("color", new THREE.BufferAttribute(col, 3)); g.setIndex(new THREE.BufferAttribute(idx, 1)); g.computeBoundingSphere(); g.computeBoundingBox(); return g;
}
