import * as THREE from "three";
import { Build } from "./build";
import { FIT, rifle } from "./figure";
import { plastic } from "./light";
import { CAP, type Shot } from "./pvp";
import type { Look } from "./rider";
import { type Rig, shape } from "./rig";

const DARK = 0x1b1d22, STEEL = 0x8b929b, GOLD = 0xffc233, matt = plastic();
const mesh = (g: THREE.BufferGeometry) => { const m = new THREE.Mesh(g, matt); m.castShadow = true; return m; }, part = (key: string, make: () => Build) => mesh(shape(key, () => make().geometry()));
export function armSled(rig: Rig) {
  const color = rig.s.color;
  const [wide, up, nose] = FIT[rig.s.model].lamp, x = wide / 2 + 0.34, body = rig.rider.parent!;
  const gun = (b: Build, x: number, y: number, z: number) => b.box(x, y, z, 0.34, 0.34, 1, DARK, true).box(x, y + 0.08, z - 0.95, 0.16, 0.16, 1, STEEL).box(x, y + 0.04, z - 1.5, 0.24, 0.24, 0.2, GOLD);
  const guns = part(`guns ${x} ${up} ${nose}`, () => gun(gun(new Build(), -x, up, nose + 1.1), x, up, nose + 1.1)), missile = part(`missile ${color}`, () => new Build().box(0, 0, 0, 0.42, 0.42, 1.5, 0xf4f6fa, true).box(0, 0.06, -0.95, 0.3, 0.3, 0.5, 0xe34d22).box(0, 0.02, 0.8, 1, 0.1, 0.4, color).box(0, -0.25, 0.8, 0.1, 0.9, 0.4, color));
  guns.position.y = -1.3; missile.position.set(1.15, -0.2, 0.5); body.add(guns, missile);
  const barrels = [guns];
  for (const wing of body.children.filter(o => o.name === "wing")) {
    const barrel = part("wing gun", () => gun(new Build(), 1, -0.36, -0.3));
    wing.add(barrel);
    barrels.push(barrel);
  }
  return { barrels, missile };
}
export function armWalker(walker: THREE.Mesh, look: Look, color: number) {
  const gun = mesh(shape(`rifle ${color} ${look.figure}`, () => rifle(look, color)));
  walker.add(gun);
  return gun;
}
export class Tracers {
  readonly mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ toneMapped: false }), CAP); private o = new THREE.Object3D(); private c = new THREE.Color();
  constructor() { this.mesh.frustumCulled = false; this.mesh.count = 0; this.mesh.setColorAt(0, this.c); }
  draw(shots: readonly Shot[], colors: readonly number[]) {
    const { o, c, mesh } = this; mesh.count = shots.length;
    shots.forEach(({ at, v, kind, by }, i) => { o.position.set(at.x, at.y, at.z); o.lookAt(at.x + v.x, at.y + v.y, at.z + v.z); if (kind === "missile") o.scale.set(0.45, 0.45, 1.8); else o.scale.set(0.14, 0.14, 3.4); o.updateMatrix(); mesh.setMatrixAt(i, o.matrix); mesh.setColorAt(i, c.set(colors[by]).lerp(WHITE, 0.35).multiplyScalar(2.5)); });
    mesh.instanceMatrix.needsUpdate = true; if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }
}
const WHITE = new THREE.Color(0xffffff);
