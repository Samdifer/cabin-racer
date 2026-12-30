import * as THREE from "three";
import { Build } from "./build";
import { Cabin, type Fixture } from "./cabin";
import { person, STANDING } from "./figure";
import { plastic } from "./light";
import { CENTER, CHAIR_OUT, chair, FLOOR, firelitPine, type Lodge, ROCKER, TABLES } from "./lodge";
import { neighbor } from "./neighbors";
import { glowMat } from "./props";
import { BOB, LORETTA } from "./rider";
import type { Circle } from "./sim";
import { damp } from "./util";
import type { Walker } from "./walk";

/** Something to use at home, in world metres. A chair is its seat: `y` is the top of it. Anything else is the floor where you stand to use it. `yaw` is which way you then look. */
export type HomeUse = { id: string; kind: "chair" | "fire" | "range" | "fridge" | "cook" | "mechanic"; x: number; y: number; z: number; yaw: number; name: string };

const REACH = 1.45, SEAT = 0.58, SWING = 1.95;
const OAK = 0x7a5230, HONEY = 0xd9a45f, DARK = 0x4a3526, IRON = 0x24272d, STEEL = 0x9aa2ac, WHITE = 0xf4f1e6, RED = 0xc4161f, GOLD = 0xf2b632, GREEN = 0x2c7a3f, BLUE = 0x2a55c8, ORANGE = 0xf28417;
const EAST = Math.PI / 2, NORTH = 0, SOUTH = Math.PI, WEST = -Math.PI / 2;

const BOB_KITCHEN = { fridge: 1.5, sink: 2.95, range: 4.6, side: 5.72, z: 8.25, stand: 6.8 }, BOB_TABLE = { x: 7.6, z: 5.6 }, DALE = { x: -5.15, z: 3.3 };
const SLO_FRIDGE = { x: -3.15, z: -4.1 }, SLO_RANGE = { x: -1.2, z: -7 }, SLO_SIDE = { x: 0.8, z: -7 }, CELIA = { x: 0.7, z: -5.75 };

function fridge(b: Build, glow: Build, coat: number) {
  b.box(0, 0, 0, 1.1, 0.14, 1, IRON).box(0, 0.14, -0.46, 1.1, 2.26, 0.08, coat).box(0, 2.4, 0, 1.1, 0.12, 1, coat, true); for (const s of [-1, 1]) b.box(s * 0.51, 0.14, 0, 0.08, 2.26, 1, coat);
  glow.box(0, 0.3, -0.41, 0.9, 2, 0.02, 0xffffff); for (const y of [0.14, 0.72, 1.3, 1.86]) b.box(0, y, -0.02, 0.94, 0.05, 0.78, 0xd5e2ea);
  for (const [i, c] of [RED, GREEN, RED, GOLD].entries()) b.round(-0.33 + i * 0.22, 0.19, 0.14, 0.1, 0.08, 0.17, 8, c).box(-0.33 + i * 0.22, 0.36, 0.14, 0.03, 0.06, 0.03, DARK);
  for (let i = 0; i < 4; i++) b.bar([-0.3 + i * 0.12, 0.8, 0.28], [-0.3 + i * 0.12, 0.8, -0.12], 0.08, 0.08, ORANGE).box(-0.3 + i * 0.12, 0.78, -0.18, 0.09, 0.09, 0.1, GREEN);
  b.wedge(-0.12, 0.28, 0.02, 0.17, 0.77, 0.98, 0.98, GOLD).box(0.3, 0.77, 0, 0.2, 0.14, 0.42, 0xf39ab8);
  b.round(-0.2, 1.35, 0.06, 0.24, 0.27, 0.1, 12, HONEY).round(-0.2, 1.45, 0.06, 0.24, 0.2, 0.05, 12, 0xa8262f); for (const x of [0.18, 0.34]) for (const z of [-0.08, 0.1, 0.28]) b.round(x, 1.35, z, 0.07, 0.03, 0.14, 7, WHITE);
  for (const x of [-0.32, -0.12]) b.box(x, 1.91, 0.12, 0.16, 0.3, 0.16, WHITE).box(x, 2.01, 0.21, 0.16, 0.1, 0.02, BLUE); for (const [i, c] of [ORANGE, RED].entries()) b.round(0.14 + i * 0.22, 1.91, 0.12, 0.08, 0.08, 0.28, 8, c).round(0.14 + i * 0.22, 2.19, 0.12, 0.05, 0.05, 0.05, 8, WHITE);
}
function fridgeDoor(coat: number) {
  const b = new Build().box(0.55, 0.14, 0.05, 1.08, 2.26, 0.1, coat).box(0.55, 1.62, 0.105, 1.08, 0.04, 0.012, IRON); for (const y of [0.95, 1.75]) b.box(0.96, y, 0.15, 0.07, 0.5, 0.1, STEEL);
  for (const [i, c] of [RED, GOLD, BLUE].entries()) b.box(0.28 + i * 0.17, 1.95 + (i % 2) * 0.13, 0.11, 0.11, 0.11, 0.03, c); b.box(0.4, 1.12, 0.105, 0.34, 0.36, 0.02, WHITE);
  for (const y of [0.42, 1.1, 1.72]) { b.box(0.55, y, -0.07, 0.84, 0.06, 0.14, 0xd5e2ea); for (const [i, c] of [GREEN, WHITE, RED, GOLD].entries()) b.round(0.25 + i * 0.2, y + 0.06, -0.07, 0.055, 0.045, 0.24, 7, c); } return b.geometry();
}
function range(b: Build, glow: Build, coat: number) {
  b.box(0, 0, -0.02, 1.4, 0.12, 0.9, IRON).box(0, 0.12, 0, 1.5, 0.94, 1, coat).box(0, 1.06, 0, 1.54, 0.06, 1.02, IRON).box(0, 1.12, -0.46, 1.54, 0.34, 0.08, coat).box(0, 0.2, 0.52, 1.24, 0.56, 0.04, IRON).box(0, 0.8, 0.56, 1.1, 0.05, 0.06, STEEL);
  glow.box(0, 0.3, 0.545, 0.86, 0.32, 0.01, 0xffffff); for (let i = 0; i < 5; i++) b.box(-0.52 + i * 0.26, 0.9, 0.53, 0.11, 0.11, 0.07, i === 2 ? GOLD : WHITE);
  for (const x of [-0.4, 0.4]) for (const z of [-0.2, 0.25]) { b.round(x, 1.12, z, 0.24, 0.24, 0.03, 12, IRON); glow.round(x, 1.15, z, 0.18, 0.18, 0.015, 12, 0xffffff); }
  b.round(-0.4, 1.17, -0.2, 0.2, 0.22, 0.3, 12, RED).round(-0.4, 1.47, -0.2, 0.23, 0.18, 0.05, 12, RED).round(-0.4, 1.52, -0.2, 0.04, 0.04, 0.06, 6, IRON).round(0.4, 1.17, 0.25, 0.2, 0.24, 0.07, 12, IRON).bar([0.4, 1.22, 0.46], [0.4, 1.26, 0.86], 0.07, 0.05, OAK);
}
function worktop(b: Build, wide: number, sink: boolean) {
  b.box(0, 0, -0.03, wide, 0.12, 0.86, DARK).box(0, 0.12, 0, wide, 0.9, 0.94, HONEY).box(0, 1.02, 0, wide + 0.04, 0.1, 1.02, DARK); const n = Math.max(1, Math.round(wide / 0.7)), w = wide / n; for (let i = 0; i < n; i++) b.box((i + 0.5) * w - wide / 2, 0.2, 0.48, w - 0.08, 0.72, 0.05, 0xb98149).box((i + 0.5) * w - wide / 2, 0.78, 0.52, 0.2, 0.05, 0.05, STEEL);
  if (sink) b.box(0, 1.12, 0.05, 0.74, 0.02, 0.56, STEEL).box(0, 1.14, 0.05, 0.6, 0.005, 0.42, 0x4d6675).box(0, 1.12, -0.33, 0.08, 0.42, 0.08, STEEL).box(0, 1.5, -0.2, 0.08, 0.07, 0.32, STEEL);
  else b.box(-0.05, 1.12, 0.1, 0.5, 0.05, 0.4, OAK).round(-0.1, 1.17, 0.1, 0.17, 0.14, 0.15, 10, HONEY).round(0.24, 1.12, -0.26, 0.1, 0.13, 0.28, 8, BLUE).bar([0.22, 1.36, -0.26], [0.16, 1.7, -0.28], 0.05, 0.05, OAK).bar([0.26, 1.36, -0.26], [0.33, 1.66, -0.24], 0.05, 0.05, STEEL);
}
function table(b: Build) {
  b.round(0, 0, 0, 0.5, 0.34, 0.1, 12, DARK).round(0, 0.1, 0, 0.13, 0.13, 0.72, 8, DARK).round(0, 0.82, 0, 0.92, 0.92, 0.1, 18, HONEY).round(0, 0.92, 0, 0.26, 0.32, 0.12, 12, BLUE); for (const [x, z, c] of [[-0.11, 0.05, RED], [0.1, 0.08, GREEN], [0, -0.11, GOLD]]) b.round(x, 0.98, z, 0.11, 0.08, 0.17, 8, c);
  for (let i = 0; i < 4; i++) { const [x, z] = corner(i, 0.66); b.round(x, 0.92, z, 0.09, 0.1, 0.18, 8, i % 2 ? RED : WHITE); }
}
function corner(i: number, out: number): [x: number, z: number, turn: number] { const a = (i + 0.5) * Math.PI / 2; return [Math.sin(a) * out, Math.cos(a) * out, a + Math.PI]; }

/** Kitchens, chairs and company in Bob's cabin and at the Outpost. Everything is solid for as long as `group` is in the scene. */
export class Household {
  readonly group = new THREE.Group(); readonly all: HomeUse[] = [];
  private doors = new Map<string, THREE.Object3D>();
  constructor(cabin: Cabin, private lodge: Lodge | null) {
    const inBob: Fixture[] = [], inLodge: Circle[] = []; this.bob(cabin, inBob); if (lodge) this.outpost(lodge, inLodge);
    this.group.addEventListener("added", () => { cabin.fixtures = inBob; lodge?.walkSolids.push(...inLodge); });
    this.group.addEventListener("removed", () => { cabin.fixtures = null; for (const c of inLodge) { const i = lodge?.walkSolids.indexOf(c) ?? -1; if (i >= 0) lodge?.walkSolids.splice(i, 1); } });
  }
  /** What this walker can use from here, the nearest first. Not what `taken` says somebody else has, and nothing where a counter serves you. */
  near(w: Walker, taken?: HomeUse): HomeUse | undefined {
    if (!w.indoors || w.flying || w.skis || (w.inLodge && this.lodge?.counter(w.x, w.z))) return;
    let best: HomeUse | undefined, gap = REACH;
    for (const u of this.all) { const d = Math.hypot(u.x - w.x, u.z - w.z); if (d < gap && u.id !== taken?.id && Math.abs(u.y - w.y) < 1.2) { best = u; gap = d; } }
    return best;
  }
  update(dt: number, openFridges: readonly string[]) { for (const [id, door] of this.doors) door.rotation.y += ((openFridges.includes(id) ? -SWING : 0) - door.rotation.y) * damp(6, dt); }

  private bob(cabin: Cabin, solid: Fixture[]) {
    const home = new THREE.Group(), b = new Build(), cold = new Build(), hot = new Build(), Y = Cabin.FLOOR.y, K = BOB_KITCHEN, T = BOB_TABLE, look = plastic(), add = this.adder("bob", 0, cabin.y, 0); home.position.y = cabin.y; this.group.add(home);
    for (const g of [b, cold]) g.at(K.fridge, Y, K.z, Math.PI); fridge(b, cold, 0x2aa6a6); this.door(home, "bob-fridge", 0x2aa6a6, look, K.fridge, Y, K.z, Math.PI);
    b.at(K.sink, Y, K.z, Math.PI); worktop(b, 1.7, true); for (const g of [b, hot]) g.at(K.range, Y, K.z, Math.PI); range(b, hot, WHITE); b.at(K.side, Y, K.z, Math.PI); worktop(b, 0.7, false);
    b.at().round(T.x, Y, T.z, 1.9, 1.9, 0.03, 24, 0x7d2430).round(T.x, Y + 0.03, T.z, 1.6, 1.6, 0.02, 24, 0xf3ead6).at(T.x, Y + 0.05, T.z); table(b);
    for (let i = 0; i < 4; i++) { const [x, z, turn] = corner(i, CHAIR_OUT); b.at(T.x + x, Y + 0.05, T.z + z, turn); chair(b); add("chair", `chair-${i}`, "Kitchen chair", T.x + x, Y + 0.05 + SEAT, T.z + z, Math.PI - turn); }
    for (let x = K.fridge - 0.1; x <= K.side; x += 0.45) solid.push({ x, z: K.z, r: 1.1, y: Y }); solid.push({ ...T, r: 1.95, y: Y }, { ...DALE, r: 0.95, y: 0 });
    const dale = neighbor("mechanic", 0, 0); this.company(home, person({ ...BOB, hat: "cap", face: "moustache", outfit: "overalls", hatColor: 0x2b3a55, hair: 0x6b4a2f, coat: dale.color, accent: GOLD, legs: 0x2b3a55 }, "stand"), look, DALE.x, 0.04, DALE.z, 0.45);
    add("fridge", "fridge", "Bob's fridge", K.fridge, Y, K.stand, SOUTH); add("range", "range", "Bob's range", K.range, Y, K.stand, SOUTH); add("fire", "fire", "Wood stove", 2.8, Y, 0.2, SOUTH); add("mechanic", "dale", dale.name, DALE.x, 0.04, 2.1, SOUTH);
    this.show(home, b, look, cold, hot);
  }
  private outpost(lodge: Lodge, solid: Circle[]) {
    const home = new THREE.Group(), far = new THREE.LOD(), b = new Build(), cold = new Build(), hot = new Build(), Y = FLOOR, base = lodge.floor - Y, look = firelitPine(), add = this.adder("slo", CENTER.x, base, CENTER.z), F = SLO_FRIDGE, R = SLO_RANGE, S = SLO_SIDE;
    far.position.set(CENTER.x, base, CENTER.z); far.addLevel(home, 0); far.addLevel(new THREE.Object3D(), 90); this.group.add(far); const block = (x: number, z: number, r: number) => solid.push({ x: CENTER.x + x, z: CENTER.z + z, r });
    for (const g of [b, cold]) g.at(F.x, Y, F.z, EAST); fridge(b, cold, RED); this.door(home, "slo-fridge", RED, look, F.x, Y, F.z, EAST); for (const s of [-0.3, 0.3]) block(F.x, F.z + s, 0.55);
    for (const g of [b, hot]) g.at(R.x, Y, R.z); range(b, hot, GREEN); b.at(S.x, Y, S.z); worktop(b, 1.1, false); for (const x of [R.x - 0.45, R.x, R.x + 0.45, 0.3, S.x]) block(x, R.z, 0.6);
    const celia = neighbor("cook", 0, 0); this.company(home, person({ ...LORETTA, hat: "bun", hair: 0x2f1f17, skin: 0xc68642, coat: celia.color, accent: RED, legs: WHITE }, "stand"), look, CELIA.x, Y, CELIA.z, SOUTH); block(CELIA.x, CELIA.z, 0.45);
    TABLES.forEach(([x, z], n) => { for (let i = 0; i < 4; i++) { const [dx, dz, turn] = corner(i, CHAIR_OUT); add("chair", `chair-${n}-${i}`, "Dining chair", x + dx, Y + SEAT, z + dz, Math.PI - turn); } }); add("chair", "rocker", "Rocking chair", ROCKER.x, Y + 0.6, ROCKER.z, Math.PI - ROCKER.turn);
    add("fridge", "fridge", "Guest fridge", -1.8, Y, F.z, WEST); add("range", "range", "Guest range", R.x, Y, -5.7, NORTH); add("fire", "fire", "Stone fireplace", 14.1, Y, -1, EAST); add("cook", "celia", celia.name, CELIA.x - 0.1, Y, -4.4, NORTH);
    this.show(home, b, look, cold, hot);
  }
  private adder(place: string, ox: number, oy: number, oz: number) { return (kind: HomeUse["kind"], id: string, name: string, x: number, y: number, z: number, yaw: number) => { this.all.push({ id: `${place}-${id}`, kind, name, x: ox + x, y: oy + y, z: oz + z, yaw }); }; }
  private show(home: THREE.Group, b: Build, look: THREE.Material, cold: Build, hot: Build) { const body = new THREE.Mesh(b.geometry(), look); body.castShadow = body.receiveShadow = true; home.add(body, new THREE.Mesh(cold.geometry(), glowMat(0xdff3ff, 0.9)), new THREE.Mesh(hot.geometry(), glowMat(0xff5a1c, 2.2))); }
  private company(home: THREE.Group, g: THREE.BufferGeometry, look: THREE.Material, x: number, y: number, z: number, yaw: number) { const m = new THREE.Mesh(g, look); m.position.set(x, y, z); m.rotation.y = -yaw; m.scale.setScalar(STANDING); m.castShadow = m.receiveShadow = true; home.add(m); }
  private door(home: THREE.Group, id: string, coat: number, look: THREE.Material, x: number, y: number, z: number, turn: number) {
    const stand = new THREE.Group(), leaf = new THREE.Mesh(fridgeDoor(coat), look); stand.position.set(x, y, z); stand.rotation.y = turn; leaf.position.set(-0.55, 0, 0.5); leaf.castShadow = true; stand.add(leaf); home.add(stand); this.doors.set(id, leaf);
  }
}
