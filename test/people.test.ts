import { expect, setDefaultTimeout, test } from "bun:test";
import { gunzipSync } from "bun";
import { Box3, DoubleSide, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, type Object3D, PerspectiveCamera, Raycaster, Vector3 } from "three";
import type { Address } from "../src/address";
import { Cabin } from "../src/cabin";
import { Crowd } from "../src/extras";
import type { Fx } from "../src/fx";
import { eric, SantasTrees } from "../src/folk";
import { Groomer } from "../src/groomer";
import { Horses } from "../src/horse";
import { Steed } from "../src/steed";
import { Household } from "../src/household";
import { furnish, planRoom } from "../src/interior";
import { Kit } from "../src/kit";
import { LEVELS } from "../src/levels";
import { Lodge } from "../src/lodge";
import { neighbor } from "../src/neighbors";
import { Porch } from "../src/porch";
import { Rangers } from "../src/rangers";
import { realistic } from "../src/real";
import { FIGURES, HATS, type Look, STARTERS } from "../src/rider";
import { idle, Sim } from "../src/sim";
import { Tom } from "../src/tom";
import { Visits } from "../src/visits";
import { Walker } from "../src/walk";
import { Wildlife } from "../src/wildlife";
import { buildWorld } from "../src/world";
setDefaultTimeout(120_000);

const read = async (n: string) => { const g = gunzipSync(new Uint8Array(await Bun.file(`${import.meta.dir}/../${n}`).arrayBuffer())); return g.buffer.slice(g.byteOffset, g.byteOffset + g.byteLength) as ArrayBuffer; };
const page = globalThis.document, withMockDocument = <T>(make: () => T) => { Object.assign(globalThis, { document: { createElement: () => ({ getContext: () => null }) } }); try { return make(); } finally { Object.assign(globalThis, { document: page }); } };
const trail = LEVELS.find(l => l.animals.some(a => a.kind === "skiers"))!, w = buildWorld(await read(`assets/${trail.survey}.bin`), trail), real = buildWorld(await read("src/real.bin"), realistic("circuit")), kit = new Kit(await read("assets/cabin.bin")), cabin = new Cabin(kit, real.cabinY);
const trailCabin = new Cabin(kit, w.cabinY);
const LOOK = STARTERS[0].look, KID: Look = { ...LOOK, figure: "kid" };
const walker = (look = LOOK) => { const p = new Walker(w, trailCabin, [], look); p.put(300, 0, 0); return p; };
const home: Address = { id: "home-1", name: "home", kind: "home", seed: 1, role: "neighbor" };
const visit = (look = LOOK) => { const v = new Visits(planRoom, furnish); v.enter(0, { ...home, x: 24, z: 60, yaw: 0 }, look, neighbor("neighbor", 1, 0)); const scene = v.view(0, new PerspectiveCamera(), 1)!; return { v, scene }; };

const tall = (o: Object3D) => { o.updateWorldMatrix(true, false); const m = o as Mesh; m.geometry.computeBoundingBox(); return m.geometry.boundingBox!.clone().applyMatrix4(m.matrixWorld).getSize(new Vector3()).y; };
function standingMeshesBySize(root: Object3D) {
  const found: Mesh[] = [];
  root.traverse(o => { if (!(o instanceof Mesh) || o instanceof InstancedMesh) return; o.geometry.computeBoundingBox(); const b = o.geometry.boundingBox as Box3, s = b.getSize(new Vector3()); if (Math.abs(b.min.y) < 0.05 && s.y > 3 && s.y < 4 && s.x > 1.7 && s.x < 2.6 && s.z < 2.1) found.push(o); });
  return found;
}
const adult = (heights: number[], people: number) => { expect(heights.length).toBe(people); for (const h of heights) { expect(h).toBeGreaterThan(1.7); expect(h).toBeLessThan(2); } };
function thighContactY(m: Mesh) { m.updateWorldMatrix(true, false); const solid = new Mesh(m.geometry, new MeshBasicMaterial({ side: DoubleSide })); solid.matrixWorld.copy(m.matrixWorld); const from = new Vector3(0.3, 0, -0.2).applyMatrix4(m.matrixWorld); from.y -= 3; return new Raycaster(from, new Vector3(0, 1, 0)).intersectObject(solid)[0].point.y; }

test("a rider on foot is as tall as a person, whatever they wear, and a kid is shorter", () => {
  for (const figure of Object.keys(FIGURES) as Look["figure"][]) for (const hat of Object.keys(HATS) as Look["hat"][]) {
    const h = tall(walker({ ...LOOK, figure, hat }).mesh), kid = figure === "kid"; expect(h).toBeGreaterThan(kid ? 1.4 : 1.7); expect(h).toBeLessThan(kid ? 1.75 : 2);
  }
  expect(tall(walker(KID).mesh) / tall(walker().mesh)).toBeCloseTo(0.86, 1);
});
test("the eyes of a rider on foot are in the head", () => { const p = walker(), up = p.eyes(new Vector3()).y - p.y; expect(up).toBeGreaterThan(1.4); expect(up).toBeLessThan(1.7); });
test("everybody who stands around outdoors is as tall as a person", () => {
  adult(withMockDocument(() => [eric(w, { x: 60, z: 60 }), new SantasTrees(w, { x: 90, z: 60 })]).flatMap(h => standingMeshesBySize(h.group)).map(tall), 2);
  adult(standingMeshesBySize(new Tom(w, kit, new Sim(w)).group).map(tall), 1); adult(standingMeshesBySize(new Groomer(w, null).group).map(tall), 1);
  const fx: Pick<Fx, "puff"> = { puff() {} }; adult(standingMeshesBySize(new Rangers(w, kit, fx, () => []).group).map(tall), 2);
});
test("the crowd and the skiers on the hill are as tall as people", () => {
  const crowd = new Crowd(w), wild = new Wildlife(w, () => {}), m = new Matrix4(); crowd.update(1 / 60, 0, []);
  for (const root of [crowd.group, wild.group]) {
    const people: number[] = []; root.traverse(o => { if (!(o instanceof InstancedMesh) || !o.count) return; o.geometry.computeBoundingBox(); const b = o.geometry.boundingBox!; if (Math.abs(b.min.y) > 0.05 || Math.abs(b.max.y - 3.67) > 0.05) return; o.getMatrixAt(0, m); people.push((b.max.y - b.min.y) * new Vector3().setFromMatrixScale(m).y); });
    expect(people.length).toBeGreaterThan(0); adult(people, people.length);
  }
});
test("everybody who stands indoors is as tall as a person", () => {
  const lodge = withMockDocument(() => new Lodge(real)), house = withMockDocument(() => new Household(cabin, lodge)); adult(standingMeshesBySize(house.group).map(tall), 2); adult(standingMeshesBySize(lodge.group).map(tall), 2);
  const { scene } = visit(), names = scene.children.filter(o => o.name === "host"); adult(names.map(tall), 1);
});
test("a guest stands as tall as a person and sits with the thighs on the cushion, big or small", () => {
  for (const look of [LOOK, KID]) {
    const { v, scene } = visit(look), body = scene.children.filter((o): o is Mesh => o instanceof Mesh).at(-1)!, chair = v.get(0)!.plan.fixtures.find(f => f.kind === "chair")!; expect(tall(body)).toBeLessThan(2); expect(tall(body)).toBeGreaterThan(1.4);
    Object.assign(v.get(0)!.pose, { x: chair.x, z: chair.z }); expect(v.sit(0, chair)).toBe(true); expect(body.position.x).toBe(chair.x); expect(thighContactY(body)).toBeGreaterThan(0.57); expect(thighContactY(body)).toBeLessThan(0.65);
    v.stand(0); expect(body.position.y).toBeCloseTo(0);
  }
});
test("a rider sits on a bench, a chair lift or a saddle, and is as tall as before after getting off", () => {
  for (const look of [LOOK, KID]) {
    const p = walker(look), h = tall(p.mesh), y = p.y; p.sit(300, y, 0, 0); expect(thighContactY(p.mesh) - y).toBeGreaterThan(0.58); expect(thighContactY(p.mesh) - y).toBeLessThan(0.64); p.put(300, 0, 0); expect(tall(p.mesh)).toBeCloseTo(h);
    const horse = new Horses(w, { x: 300, z: 0 }).all[0]; p.saddle(horse); p.step(idle(), 1 / 60);
    expect(tall(p.mesh)).toBeLessThan(1.95);
    expect(thighContactY(p.mesh) - horse.y).toBeCloseTo(2.48, 1);
    const racehorse = new Steed(0x996633, 0xbb8844, look);
    expect(tall(racehorse.rider)).toBeCloseTo(tall(p.mesh), 2);
    expect(thighContactY(racehorse.rider)).toBeCloseTo(2.5 * 1.15, 1);
    p.saddle(null); expect(tall(p.mesh)).toBeCloseTo(h);
  }
});
test("Bob and Dody shrink with their rocking chairs", () => { const porch = withMockDocument(() => new Porch()), box = new Box3(); let pairs = 0; for (const g of porch.group.children) if (g.children.length === 2) { pairs++; const [chair, body] = g.children; expect(body.getWorldScale(new Vector3()).y).toBeCloseTo(chair.getWorldScale(new Vector3()).y); expect(box.setFromObject(body).getSize(new Vector3()).y).toBeLessThan(2.05); } expect(pairs).toBe(2); });
