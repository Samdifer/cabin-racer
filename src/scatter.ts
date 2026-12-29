import * as THREE from "three";
export interface Spots { n: number; x: ArrayLike<number>; y: ArrayLike<number>; z: ArrayLike<number>; size?: ArrayLike<number>; width?: ArrayLike<number>; yaw?: ArrayLike<number>; color?: ArrayLike<number>; gone?: ArrayLike<number>; pick?: (i: number) => boolean; /** Not there just now. */ blown?: (i: number) => boolean }
interface Cell { minX: number; maxX: number; minY: number; maxY: number; minZ: number; maxZ: number; start: number; end: number }
/** A tree as a cone, for a size of 1: radius at ground level and height. */
interface Crown { radius: number; top: number }
const CELL = 128;
const CHEST = 1;
/** Draws thousands of repeated brick builds for one camera, choosing a detail level by distance every frame. */
export class Scatter {
  readonly group = new THREE.Group(); private meshes: THREE.InstancedMesh[]; private cells: Cell[] = []; private px: Float32Array; private py: Float32Array; private pz: Float32Array; private sz: Float32Array; private wd: Float32Array; private cs: Float32Array; private sn: Float32Array; private rgb: Float32Array | null = null; private orig: Int32Array; private readonly frustum = new THREE.Frustum(); private readonly planes = this.frustum.planes; private m = new THREE.Matrix4(); private n: number[]; private to2: Float64Array; private keepNear2: number; private readonly gone: Spots["gone"]; private readonly blown: Spots["blown"];
  private readonly nearIds: Int32Array | null;
  private readonly hidden = new Set<number>();
  /** The nearest mesh keeps hidden trees at the end for the shadow pass. */
  private shown = 0; private all = 0;
  constructor(s: Spots, private lods: { geo: THREE.BufferGeometry; to: number; cap: number; shadow?: boolean }[], mat: THREE.Material, private radius: number, private crown?: Crown) {
    // Kept apart from s, whose shape differs per set: reading it in update() kept throwing away the optimized code.
    this.gone = s.gone; this.blown = s.blown;
    this.nearIds = crown ? new Int32Array(lods[0].cap) : null;
    const buckets = new Map<number, number[]>();
    let count = 0;
    for (let i = 0; i < s.n; i++) {
      if (s.pick && !s.pick(i)) continue;
      if (s.size && s.size[i] <= 0) continue;
      const gx = Math.floor(s.x[i] / CELL), gz = Math.floor(s.z[i] / CELL), k = (gx + 512) * 1024 + (gz + 512);
      let b = buckets.get(k); if (!b) { b = []; buckets.set(k, b); } b.push(i); count++;
    }
    this.px = new Float32Array(count); this.py = new Float32Array(count); this.pz = new Float32Array(count);
    this.sz = new Float32Array(count); this.wd = new Float32Array(count); this.cs = new Float32Array(count); this.sn = new Float32Array(count);
    this.orig = new Int32Array(count);
    if (s.color) this.rgb = new Float32Array(count * 3);
    const col = new THREE.Color();
    let cur = 0;
    for (const b of buckets.values()) {
      const start = cur;
      let minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9, minZ = 1e9, maxZ = -1e9;
      for (const i of b) {
        const x = s.x[i], y = s.y[i], z = s.z[i], k = s.size ? s.size[i] : 1, w = s.width ? s.width[i] : k, r = radius * Math.max(k, w), a = s.yaw ? s.yaw[i] : i * 2.4;
        this.px[cur] = x; this.py[cur] = y; this.pz[cur] = z; this.sz[cur] = k; this.wd[cur] = w; this.cs[cur] = Math.cos(a); this.sn[cur] = Math.sin(a); this.orig[cur] = i;
        if (this.rgb && s.color) { col.set(s.color[i]); this.rgb[cur * 3] = col.r; this.rgb[cur * 3 + 1] = col.g; this.rgb[cur * 3 + 2] = col.b; }
        if (x - r < minX) minX = x - r; if (x + r > maxX) maxX = x + r;
        if (y - r < minY) minY = y - r; if (y + r * 2 > maxY) maxY = y + r * 2;
        if (z - r < minZ) minZ = z - r; if (z + r > maxZ) maxZ = z + r;
        cur++;
      }
      this.cells.push({ minX, maxX, minY, maxY, minZ, maxZ, start, end: cur });
    }
    this.meshes = lods.map(l => {
      const cap = Math.min(l.cap, Math.max(1, count));
      const k = new THREE.InstancedMesh(l.geo, mat, cap);
      k.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      if (this.rgb) k.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3);
      k.frustumCulled = false; k.castShadow = l.shadow ?? false; k.receiveShadow = l.shadow ?? l.to <= 100; k.count = 0; k.visible = false;
      // Set on every mesh, needed or not: one mesh with a different shape slows the loop in update() by 40%.
      const first = crown && l === lods[0]; k.onBeforeShadow = first ? () => { k.count = this.all; } : k.onBeforeShadow; k.onBeforeRender = first ? () => { k.count = this.shown; } : k.onBeforeRender;
      this.group.add(k); return k;
    });
    this.n = lods.map(() => 0);
    this.to2 = new Float64Array(lods.length);
    this.keepNear2 = lods.some(l => l.shadow) ? 75 * 75 : 0;
  }
  /** Call it after every update(). Leaves out the trees that cover the rider at `to`, never one beyond the rider; with null they are all drawn. */
  reveal(eye: THREE.Vector3, to: THREE.Vector3 | null) {
    const mesh = this.meshes[0]; this.all = this.shown = mesh.count;
    if (!this.crown || !this.nearIds) return;
    if (!to) { if (this.hidden.size) this.hidden.clear(); return; }
    const { radius, top } = this.crown, a = mesh.instanceMatrix.array, dx = to.x - eye.x, dz = to.z - eye.z, far2 = dx * dx + dz * dz || 1;
    for (let i = this.shown - 1; i >= 0; i--) {
      const b = i * 16, id = this.nearIds[i], k = a[b + 5], wide = Math.sqrt(a[b] ** 2 + a[b + 2] ** 2), rx = a[b + 12] - eye.x, rz = a[b + 14] - eye.z, was = this.hidden.has(id), along = (rx * dx + rz * dz) / far2, f = Math.max(0, along);
      // A hidden tree needs a little more room to come back, or it would flicker.
      const up = Math.max(0, (eye.y + (to.y + CHEST - eye.y) * f - a[b + 13]) / k), room = radius * (1 - up / top) * wide + (was ? 1 : 0.6);
      if (along < (was ? 1.04 : 1) && up < top && Math.hypot(rx - dx * f, rz - dz * f) < room) { this.hidden.add(id); swap(mesh, i, --this.shown); } else if (was) this.hidden.delete(id);
    }
  }
  update(cam: THREE.PerspectiveCamera, time: number, detail = 1, maxFar = Infinity) {
    const { gone, blown, nearIds, planes: pl, lods, meshes, n, px: xs, py: ys, pz: zs, sz, wd, cs, sn, rgb, orig, radius, to2, keepNear2 } = this;
    this.frustum.setFromProjectionMatrix(this.m.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    const p0 = pl[0], p1 = pl[1], p2 = pl[2], p3 = pl[3];
    const cx = cam.position.x, cz = cam.position.z, L = lods.length;
    const farLim = Math.min(lods[L - 1].to * detail, maxFar), farLim2 = farLim * farLim;
    for (let l = 0; l < L; l++) { const d = Math.min(lods[l].to * detail, maxFar); to2[l] = d * d; n[l] = 0; }
    for (let ci = 0; ci < this.cells.length; ci++) {
      const cell = this.cells[ci];
      const dx0 = cx < cell.minX ? cell.minX - cx : cx > cell.maxX ? cx - cell.maxX : 0;
      const dz0 = cz < cell.minZ ? cell.minZ - cz : cz > cell.maxZ ? cz - cell.maxZ : 0;
      const cellNear2 = dx0 * dx0 + dz0 * dz0;
      if (cellNear2 > farLim2) continue;
      let insideAll = false;
      if (cellNear2 > keepNear2) {
        let out = false; insideAll = true;
        for (let p = 0; p < 4; p++) {
          const q = pl[p], nx = q.normal.x, ny = q.normal.y, nz = q.normal.z, c = q.constant;
          const pvx = nx >= 0 ? cell.maxX : cell.minX, pvy = ny >= 0 ? cell.maxY : cell.minY, pvz = nz >= 0 ? cell.maxZ : cell.minZ;
          if (nx * pvx + ny * pvy + nz * pvz + c < 0) { out = true; break; }
          if (insideAll) {
            const nvx = nx >= 0 ? cell.minX : cell.maxX, nvy = ny >= 0 ? cell.minY : cell.maxY, nvz = nz >= 0 ? cell.minZ : cell.maxZ;
            if (nx * nvx + ny * nvy + nz * nvz + c < 0) insideAll = false;
          }
        }
        if (out) continue;
      }
      for (let j = cell.start, end = cell.end; j < end; j++) {
        const x = xs[j], z = zs[j], dx = x - cx, dz = z - cz, d2 = dx * dx + dz * dz;
        if (d2 > farLim2) continue;
        let l = 0; while (l < L && d2 > to2[l]) l++;
        if (l === L) continue;
        let k = sz[j], w = wd[j]; const y = ys[j];
        if (!insideAll && d2 > keepNear2) {
          const r = radius * Math.max(k, w), yy = y + r * 0.6;
          if (p0.normal.x * x + p0.normal.y * yy + p0.normal.z * z + p0.constant < -r) continue;
          if (p1.normal.x * x + p1.normal.y * yy + p1.normal.z * z + p1.constant < -r) continue;
          if (p2.normal.x * x + p2.normal.y * yy + p2.normal.z * z + p2.constant < -r) continue;
          if (p3.normal.x * x + p3.normal.y * yy + p3.normal.z * z + p3.constant < -r) continue;
        }
        if (blown?.(orig[j])) continue;
        if (gone) { const g = gone[orig[j]]; if (g > time) continue; if (g > 0 && time - g < 0.7) { const grown = Math.max(0.02, 1 - (1 - (time - g) / 0.7) ** 3); k *= grown; w *= grown; } }
        const mesh = meshes[l], o = n[l];
        if (o >= mesh.instanceMatrix.count) continue;
        n[l] = o + 1;
        if (l === 0 && nearIds) nearIds[o] = j;
        const a = mesh.instanceMatrix.array as Float32Array, b = o * 16, c = cs[j] * w, e = sn[j] * w;
        a[b] = c; a[b + 2] = -e; a[b + 5] = k; a[b + 8] = e; a[b + 10] = c; a[b + 12] = x; a[b + 13] = y; a[b + 14] = z; a[b + 15] = 1;
        if (rgb && mesh.instanceColor) {
          const ca = mesh.instanceColor.array as Float32Array, o3 = o * 3, j3 = j * 3;
          ca[o3] = rgb[j3]; ca[o3 + 1] = rgb[j3 + 1]; ca[o3 + 2] = rgb[j3 + 2];
        }
      }
    }
    for (let l = 0; l < L; l++) {
      const mesh = meshes[l], cnt = n[l]; mesh.count = cnt; mesh.visible = cnt > 0;
      if (cnt > 0) {
        const im = mesh.instanceMatrix; im.clearUpdateRanges(); im.addUpdateRange(0, cnt * 16); im.needsUpdate = true;
        if (mesh.instanceColor) { const ic = mesh.instanceColor; ic.clearUpdateRanges(); ic.addUpdateRange(0, cnt * 3); ic.needsUpdate = true; }
      }
    }
  }
}
function swap(mesh: THREE.InstancedMesh, i: number, j: number) {
  if (i === j) return;
  for (const at of [mesh.instanceMatrix, mesh.instanceColor]) if (at) for (let k = 0, a = at.array, w = at.itemSize; k < w; k++) { const v = a[i * w + k]; a[i * w + k] = a[j * w + k]; a[j * w + k] = v; }
}
