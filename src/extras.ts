import * as THREE from "three";
import { plastic } from "./light";
import { calf } from "./calf";
import { STANDING } from "./figure";
import { figure, glowMat } from "./props";
import { damp } from "./util";
import { gateHalf } from "./track";
import { edge, height, type World } from "./world";

export type Spot = { x: number; z: number };
/** Baby moose hidden around the survey, one of them inside the cabin where only a rider on foot can go. */
export class Calves {
  readonly group = new THREE.Group(); readonly spots: { x: number; y: number; z: number; found: boolean; what: string; mesh: THREE.Group }[] = [];
  constructor(w: World, camp: Spot | undefined) {
    let top = { x: 0, z: 0 }, best = -1; for (let x = w.x0 + 184; x <= w.x0 + w.cols * w.cell - 184; x += 20) for (let z = w.z0 + 184; z <= w.z0 + w.rows * w.cell - 184; z += 20) if (edge(w, x, z).past < -40 && height(w, x, z) > best) { best = height(w, x, z); top = { x, z }; }
    const t = w.track, big = w.level.jumps.reduce((b, j, i, all) => (j.rise > all[b].rise ? i : b), 0), jump = t.jumps[big], far = w.houses.filter(h => edge(w, h.x, h.z).past < -30).sort((a, b) => Math.hypot(b.x, b.z) - Math.hypot(a.x, a.z)), mid = w.creek[Math.floor(w.creek.length / 2)] ?? [300, 300];
    const list: [string, number, number, number?][] = [["Inside the cabin", 6.2, 4.6, w.cabinY + 5.7], ["Highest summit", top.x, top.z], ...(jump===undefined ? [] : [["Under the biggest jump", t.x[jump] - t.tz[jump] * 22, t.z[jump] + t.tx[jump] * 22] as [string,number,number]]), ["Behind the cabin", 26, -30],
      ...(w.level.calves?.map(([what, x, north]): [string, number, number] => [what, x, -north]) ?? [["Fishing camp", camp?.x ?? -100, camp?.z ?? -500], ["Middle of the lake", -60, -800], ["Farthest neighbour", far[0].x + 11, far[0].z], ["Out past the west shore", far[3].x, far[3].z - 11], ["Creek bed", mid[0], mid[1]], ["South woods", 60, 790]] satisfies [string, number, number][])];
    const geo = calf(), mat = plastic(), ring = new THREE.TorusGeometry(1.9, 0.09, 6, 28), glow = glowMat(0xffc233, 2.2);
    for (const [what, x, z, y] of list) { const mesh = new THREE.Group(), body = new THREE.Mesh(geo, mat), halo = new THREE.Mesh(ring, glow); body.castShadow = true; halo.rotation.x = Math.PI / 2; halo.position.y = 0.3; mesh.add(body, halo); if (y) mesh.scale.setScalar(0.55); mesh.position.set(x, y ?? height(w, x, z) + 0.5, z); this.group.add(mesh); this.spots.push({ x, y: mesh.position.y, z, found: false, what, mesh }); }
  }
  get found() { return this.spots.filter(s => s.found).length; }
  reset() { for (const s of this.spots) { s.found = false; s.mesh.visible = true; } }
  update(clock: number) { this.spots.forEach((s, i) => { if (!s.found) { s.mesh.rotation.y = clock * 1.6 + i; s.mesh.position.y = s.y + Math.sin(clock * 2.2 + i) * 0.25; } }); }
  take(x: number, y: number, z: number) { const s = this.spots.find(q => !q.found && Math.hypot(q.x - x, q.z - z) < (q.what === "Inside the cabin" ? 1.7 : 4) && Math.abs(q.y - y) < 6); if (s) { s.found = true; s.mesh.visible = false; } return s; }
}

const CM = new THREE.Matrix4(), CQ = new THREE.Quaternion(), CUP = new THREE.Vector3(0, 1, 0), CP = new THREE.Vector3(), CONE = new THREE.Vector3(STANDING, STANDING, STANDING);
/** The crowd at the start gate. They bounce when somebody comes and jump clear when somebody comes at them. */
export class Crowd {
  readonly group = new THREE.Group(); private people: { x: number; z: number; ox: number; oz: number; out: number; yaw: number; beat: number; mesh: THREE.InstancedMesh; at: number }[] = []; private cx = 0; private cz = 0; private settled = false;
  constructor(private w: World) {
    const t = w.track, coats = [0xe34d22, 0x027f91, 0xf2a900, 0x7c3f98], meshes = coats.map((c, i) => { const m = new THREE.InstancedMesh(figure(c, 0x27313f, coats[(i + 1) % 4], i % 2), plastic(), 16); m.castShadow = true; m.count = 0; this.group.add(m); return m; });
    for (let k = 0; k < 60; k++) { const i = (t.n + t.gates[0] - 22 + Math.floor(k / 2) * 2) % t.n, s = k % 2 ? 1 : -1, off = s * ((t.wide === 2 ? gateHalf(t, i) + 5 : t.half[i] + 4) + ((k * 7) % 5) * 0.9), x = t.x[i] - t.tz[i] * off, z = t.z[i] + t.tx[i] * off, mesh = meshes[(k * 3 + Math.floor(k / 4)) % 4]; if (mesh.count >= 16 || w.houses.some(h => Math.hypot(h.x - x, h.z - z) < 11)) continue; this.people.push({ x, z, ox: -t.tz[i] * s, oz: t.tx[i] * s, out: 0, yaw: Math.atan2(-t.tz[i] * s, t.tx[i] * s), beat: k * 1.7, mesh, at: mesh.count++ }); }
    if (this.people.length) {
      let sx = 0, sz = 0; for (const o of this.people) { sx += o.x; sz += o.z; } this.cx = sx / this.people.length; this.cz = sz / this.people.length;
      const cy = height(w, this.cx, this.cz); let r = 0; for (const o of this.people) r = Math.max(r, Math.hypot(o.x - this.cx, o.z - this.cz) + 12);
      for (const m of meshes) m.boundingSphere = new THREE.Sphere(new THREE.Vector3(this.cx, cy + 2, this.cz), r);
    }
  }
  update(dt: number, clock: number, sleds: Spot[]) {
    if (this.settled && sleds.every(s => Math.hypot(s.x - this.cx, s.z - this.cz) > 220)) return;
    this.settled = true;
    for (const o of this.people) { let d = 1e9; for (const s of sleds) d = Math.min(d, Math.hypot(s.x - o.x, s.z - o.z)); o.out += ((d < 8 ? 5 : 0) - o.out) * damp(d < 8 ? 9 : 1.5, dt); const x = o.x + o.ox * o.out, z = o.z + o.oz * o.out, hop = d < 8 ? Math.abs(Math.sin(clock * 9)) * 1.4 : d < 90 ? Math.abs(Math.sin(clock * 6 + o.beat)) * 0.7 : Math.abs(Math.sin(clock * 1.6 + o.beat)) * 0.08; o.mesh.setMatrixAt(o.at, CM.compose(CP.set(x, height(this.w, x, z) + hop, z), CQ.setFromAxisAngle(CUP, o.yaw + Math.sin(clock + o.beat) * 0.2), CONE)); }
    for (const c of this.group.children) if (c instanceof THREE.InstancedMesh) c.instanceMatrix.needsUpdate = true;
  }
}
