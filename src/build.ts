import * as THREE from "three";
export const BLOCK = [[0, 1, 2, 3], [4, 7, 6, 5], [0, 4, 5, 1], [1, 5, 6, 2], [2, 6, 7, 3], [3, 7, 4, 0]];
/** Collects coloured boxes, rounds and studs into one flat-shaded mesh. y is always the bottom of the part. */
export class Build {
  private p: number[] = []; private c: number[] = []; private f: number[] = []; private col = new THREE.Color(); private m = new THREE.Matrix4(); private v = new THREE.Vector3();
  at(x = 0, y = 0, z = 0, yaw = 0, s = 1) { this.m.makeRotationY(yaw).scale(this.v.set(s, s, s)).setPosition(x, y, z); return this; }
  put(points: [number, number, number][], faces: number[][], color: number) {
    const o = this.p.length / 3; this.col.set(color); for (const q of points) { this.v.set(...q).applyMatrix4(this.m); this.p.push(this.v.x, this.v.y, this.v.z); this.c.push(this.col.r, this.col.g, this.col.b); }
    for (const q of faces) for (let i = 2; i < q.length; i++) this.f.push(o + q[0], o + q[i - 1], o + q[i]); return this;
  }
  box(x: number, y: number, z: number, w: number, h: number, d: number, color: number, studs = false) {
    const a = x - w / 2, b = x + w / 2, e = z - d / 2, g = z + d / 2, t = y + h;
    this.put([[a, y, e], [b, y, e], [b, y, g], [a, y, g], [a, t, e], [b, t, e], [b, t, g], [a, t, g]], BLOCK, color);
    if (studs) { const nx = Math.max(1, Math.round(w / 0.8)), nz = Math.max(1, Math.round(d / 0.8)); for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) this.stud(a + ((i + 0.5) * w) / nx, t, e + ((j + 0.5) * d) / nz, color); }
    return this;
  }
  /** A square bar from a to b: limbs, pipes, struts. */
  bar(a: [number, number, number], b: [number, number, number], w: number, h: number, color: number) {
    const z = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize(), x = new THREE.Vector3(0, 1, 0).cross(z); if (x.lengthSq() < 1e-4) x.set(1, 0, 0); x.normalize(); const y = z.clone().cross(x);
    const at = (e: [number, number, number], i: number, j: number): [number, number, number] => [e[0] + (x.x * i * w + y.x * j * h) / 2, e[1] + (x.y * i * w + y.y * j * h) / 2, e[2] + (x.z * i * w + y.z * j * h) / 2];
    return this.put([at(a, -1, -1), at(a, 1, -1), at(b, 1, -1), at(b, -1, -1), at(a, -1, 1), at(a, 1, 1), at(b, 1, 1), at(b, -1, 1)], BLOCK, color);
  }
  /** A block whose front edge and back edge have their own half width and top y coordinate. */
  wedge(z0: number, z1: number, w0: number, w1: number, y: number, top0: number, top1: number, color: number) {
    return this.put([[-w0, y, z0], [w0, y, z0], [w1, y, z1], [-w1, y, z1], [-w0, top0, z0], [w0, top0, z0], [w1, top1, z1], [-w1, top1, z1]], BLOCK, color);
  }
  stud(x: number, y: number, z: number, color: number, n = 8) { return this.round(x, y, z, 0.24, 0.24, 0.18, n, color); }
  round(x: number, y: number, z: number, r0: number, r1: number, h: number, n: number, color: number) {
    const pts: [number, number, number][] = [], faces: number[][] = [], top: number[] = [], low: number[] = [];
    if (r1 === 0) {
      // One tip for the whole cone. A quad per side would add a zero-area triangle along every edge.
      pts.push([x, y + h, z]);
      for (let i = 0; i < n; i++) {
        const a = i * 2 * Math.PI / n;
        pts.push([x + Math.cos(a) * r0, y, z + Math.sin(a) * r0]);
        faces.push([i + 1, 0, (i + 1) % n + 1]);
        low.push(i + 1);
      }
      faces.push(low);
      return this.put(pts, faces, color);
    }
    for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; pts.push([x + Math.cos(a) * r0, y, z + Math.sin(a) * r0], [x + Math.cos(a) * r1, y + h, z + Math.sin(a) * r1]); const j = (i + 1) % n; faces.push([i * 2, i * 2 + 1, j * 2 + 1, j * 2]); top.unshift(i * 2 + 1); low.push(i * 2); }
    if (r1 > 0.001) faces.push(top); if (r0 > 0.001) faces.push(low); return this.put(pts, faces, color);
  }
  /** Gable roof along x. */
  gable(y: number, w: number, d: number, h: number, color: number) { const a = w / 2, e = d / 2; return this.put([[-a, y, -e], [a, y, -e], [a, y, e], [-a, y, e], [-a, y + h, 0], [a, y + h, 0]], [[0, 4, 5, 1], [2, 5, 4, 3], [0, 3, 4], [1, 5, 2], [0, 1, 2, 3]], color); }
  geometry() { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(this.c, 3)); g.setIndex(this.f); g.computeBoundingSphere(); return g; }
}
