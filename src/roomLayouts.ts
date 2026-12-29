import type { Address, Building } from "./address";
import type { Fixture, FixtureKind, FloorPlan, PlanRoom } from "./floorPlan";
import { hash2 } from "./util";

export const WALL = 5;
export const DOOR = { w: 2.4, h: 3.5 };
export const WINDOW = { w: 2.2, y0: 1.5, y1: 3.5 };
/** Which way a face looks, or which wall. North is -z, and the door is always in the south wall. */
export type Side = "N" | "E" | "S" | "W";
export const YAW: Record<Side, number> = { N: 0, E: Math.PI / 2, S: Math.PI, W: -Math.PI / 2 };

const SIZE = {
  hearth: ["fire", 2.6, 1.3, WALL], stove: ["fire", 1.8, 1.2, WALL],
  table: ["table", 3, 1.5, 1.15], chair: ["chair", 0.9, 0.9, 0.8],
  fridge: ["fridge", 1.5, 1.2, 3], range: ["range", 1.7, 1.2, 1.4], host: ["host", 1.6, 1, 2.73],
  corner: ["wall", 5, 5, WALL], divider: ["wall", 4, 0.4, 1.6],
  counter: ["shelf", 2.2, 1.2, 1.4], till: ["shelf", 4, 0.9, 1.4], books: ["shelf", 2.2, 0.7, 3], bed: ["shelf", 2.2, 3.2, 1.3], wood: ["shelf", 1.4, 1.1, 1.3],
  bottles: ["shelf", 2.4, 0.7, 3.2], piano: ["shelf", 2.4, 0.9, 1.9], skis: ["shelf", 2.4, 0.7, 2.9], blackboard: ["shelf", 6, 0.6, 3.6], desk: ["shelf", 2.4, 1.1, 1.3],
  engine: ["shelf", 3, 6, 2.8], lockers: ["shelf", 4, 0.7, 2.9], goods: ["shelf", 5, 1, 2.2], exhibit: ["shelf", 2.6, 1, 3], relief: ["shelf", 2.6, 2, 1.7],
  meat: ["shelf", 6, 1, 1.6], hooks: ["shelf", 3.6, 1, 3.4], block: ["shelf", 1.6, 1.2, 1.3], rods: ["shelf", 3.4, 0.7, 3.2], boat: ["shelf", 1.8, 4.6, 1.9],
  stall: ["shelf", 3.8, 3.6, 3.1], tack: ["shelf", 2.6, 0.7, 3], hay: ["shelf", 2.6, 2, 2], finder: ["shelf", 1.6, 1.6, 1.7], bench: ["shelf", 6, 1.2, 1.4], sled: ["shelf", 2.2, 4.6, 2.1],
} as const satisfies Record<string, readonly [FixtureKind, number, number, number]>;
export type Style = keyof typeof SIZE;
export interface Piece { style: Style; x: number; z: number; face: Side; w: number; d: number }
export interface Design { layout: string; width: number; depth: number; door: number; windows: [Side, number][]; pieces: Piece[] }

const put = (style: Style, x: number, z: number, face: Side, w: number = SIZE[style][1], d: number = SIZE[style][2]): Piece => ({ style, x, z, face, w, d });
const dining = (x: number, z: number, w = 3): Piece[] => [put("table", x, z, "S", w), ...(w < 2.6 ? [0] : [-w * 0.29, w * 0.29]).flatMap(o => [put("chair", x + o, z - 1.25, "S"), put("chair", x + o, z + 1.25, "N")])];
const pupil = (x: number, z: number): Piece[] => [put("table", x, z, "S", 1.8, 0.9), put("chair", x, z + 0.95, "N")];

export const DESIGNS: Record<Building, readonly Design[]> = {
  home: [
    { layout: "Hearth cabin", width: 13, depth: 11, door: 1.5, windows: [["N", -1.4], ["E", -1.2], ["W", 3.9], ["S", -3.4]], pieces: [
      put("hearth", -5.85, -0.5, "E"), put("books", -4.4, -5.15, "S"), put("counter", 2.05, -4.9, "S"), put("range", 4.05, -4.9, "S"), put("fridge", 5.7, -4.9, "S"),
      ...dining(-1.5, -1.2), put("host", 3.1, -2.4, "S"), put("bed", 5.3, 3.8, "N"), put("wood", -5.95, 1.8, "E")] },
    { layout: "L-shaped cabin", width: 15, depth: 13, door: -1, windows: [["N", 0.3], ["W", -2.2], ["E", 1.4], ["S", 3.4]], pieces: [
      put("corner", 5, -4, "S"), put("hearth", 1.85, -3.9, "W"), put("fridge", -6.7, -5.9, "S"), put("range", -5.1, -5.9, "S"), put("counter", -3.1, -5.9, "S"),
      ...dining(-3.2, -0.9), put("host", -6.4, 3, "E"), put("books", 4.9, -1.15, "S"), put("bed", 6.3, 4.8, "N"), put("wood", -5.8, 5.9, "N")] },
    { layout: "Two-room cabin", width: 14, depth: 11, door: -2, windows: [["N", 3], ["E", -3.4], ["S", 4.4], ["W", 1.6], ["S", -5.4]], pieces: [
      put("divider", 1.6, -3.5, "W", 4), put("divider", 1.6, 3.25, "W", 4.5), put("hearth", -2.2, -4.85, "S"), put("fridge", -6.4, -4.75, "E"), put("range", -6.4, -3.1, "E"), put("counter", -6.4, -1.1, "E"),
      ...dining(-2.3, -0.4), put("host", -6, 2.7, "E"), put("bed", 5.8, -3.9, "S"), put("books", 6.65, 1.2, "W"), put("wood", 3, 4.95, "N")] },
    { layout: "Long galley", width: 10, depth: 16, door: 2, windows: [["N", 2.8], ["W", 1.6], ["E", 4.6], ["E", -4.6]], pieces: [
      put("hearth", 4.35, -0.5, "W"), put("fridge", -4.2, -7.4, "S"), put("range", -2.6, -7.4, "S"), put("counter", -0.5, -7.4, "S", 2.4), put("counter", -1.4, -4.4, "N", 2.8, 1.1),
      ...dining(-1.4, 0.6), put("host", 3, -4.6, "W"), put("bed", -3.8, 6.4, "N"), put("books", -4.65, -4.2, "E", 2)] },
    { layout: "Central chimney cabin", width: 14, depth: 13, door: 0, windows: [["N", 3.6], ["W", -0.8], ["E", 3.6], ["S", -4.6], ["S", 4.6]], pieces: [
      put("hearth", 0, -0.7, "S", 3, 1.4), put("divider", -2.5, -0.7, "S", 2), put("fridge", 6.4, -5.7, "W"), put("range", 6.4, -4, "W"), put("counter", 6.4, -2, "W"),
      ...dining(-4.6, 2.5), put("host", 4.2, 1.2, "W"), put("bed", -5.8, -4.9, "S"), put("books", -0.6, -6.15, "S")] },
  ],
  inn: [
    { layout: "Lodge great hall", width: 21, depth: 16, door: 0, windows: [["N", -5.2], ["W", -0.8], ["W", 4], ["E", 0.6], ["S", -5.6], ["S", 5.2]], pieces: [
      put("hearth", -0.6, -7.2, "S", 4, 1.6), put("till", 5.8, -5, "W", 4.6), put("host", 6.9, -5, "W"), put("fridge", 9.9, -7.2, "W"), put("range", 9.9, -5.5, "W"), put("counter", 9.9, -3.5, "W"),
      ...dining(-6, -1.8, 3.4), ...dining(-6, 3.4, 3.4), ...dining(4.4, 1.6, 3.4), put("books", -10.15, -5.6, "E", 2.6), put("skis", 9.2, 7.65, "N"), put("wood", -3.7, -7.4, "S")] },
    { layout: "Fireside tavern", width: 17, depth: 13, door: -4, windows: [["N", -3.6], ["W", 2.4], ["E", -2], ["S", 1.4], ["S", 5.6]], pieces: [
      put("hearth", -7.85, -2.5, "E"), put("till", 2.9, -3.2, "S", 5.6), put("host", 2.9, -4.4, "S"), put("bottles", 0.8, -6.15, "S"), put("counter", 3.5, -5.9, "S", 2.8), put("range", 5.95, -5.9, "S"), put("fridge", 7.7, -5.9, "S"),
      ...dining(-3.2, -3.4), ...dining(-0.8, 1.4), ...dining(4, 2.2), put("piano", 8.05, 2, "W")] },
  ],
  hut: [
    { layout: "Trail hut", width: 9, depth: 8, door: 1, windows: [["N", -1.2], ["E", -1.2], ["S", -2.9]], pieces: [
      put("stove", -3.9, -1.4, "E"), put("range", 2.1, -3.4, "S"), put("fridge", 3.75, -3.4, "S"), ...dining(-0.5, -0.95, 1.6), put("host", 3.8, 0.4, "W"), put("bed", -2.9, 2.9, "E")] },
    { layout: "Warming hut", width: 10, depth: 8, door: -2, windows: [["N", 3.2], ["E", 0.6], ["W", 1.4]], pieces: [
      put("hearth", 0, -3.35, "S"), put("fridge", -4.4, -3.25, "E"), put("range", -4.4, -1.6, "E"), ...dining(2.6, 0.2), put("host", 4.3, -3, "W"), put("skis", 2.8, 3.65, "N")] },
  ],
  school: [{ layout: "One-room schoolhouse", width: 16, depth: 13, door: 5, windows: [["N", 5.2], ["W", 0], ["E", 1.4], ["S", -4], ["S", 0.4]], pieces: [
    put("blackboard", -0.8, -6.2, "S"), put("desk", -2.6, -4.5, "S"), put("host", 0.6, -4.4, "S"), put("hearth", 7.35, -2.6, "W"), put("books", -7.65, -3.4, "E"), put("fridge", -7.4, 5.6, "E"), put("range", -7.4, 3.9, "E"),
    ...[-4.6, -1, 2.6].flatMap(x => [...pupil(x, -1.7), ...pupil(x, 1.7)])] }],
  station: [{ layout: "Fire station", width: 18, depth: 13, door: 5, windows: [["N", -5.4], ["W", 0.6], ["S", -4.5], ["S", 0.6]], pieces: [
    put("engine", 6.4, -2.8, "S"), put("lockers", 1.2, -6.15, "S"), put("fridge", -8.4, -5.7, "E"), put("range", -8.4, -4, "E"), put("counter", -8.4, -2, "E"), put("hearth", -8.35, 3.4, "E"),
    ...dining(-3.8, -1.6, 3.4), put("host", 1.4, -2.6, "S"), put("bed", -4.4, 5.4, "E")] }],
  store: [
    { layout: "General store", width: 18, depth: 14, door: -3, windows: [["N", -6.6], ["W", 3], ["E", 3.6], ["S", 1.4], ["S", -7]], pieces: [
      put("till", -5.7, -1, "E"), put("host", -6.9, -1, "E"), put("goods", 1.2, -3, "S"), put("goods", 1.2, 0.2, "S"), put("goods", -0.6, -6.6, "S", 7, 0.7), put("fridge", 5, -6.4, "S"), put("range", 6.8, -6.4, "S"),
      put("hearth", 8.35, -1.4, "W"), ...dining(5.4, 3.8)] },
    { layout: "L-shaped trading post", width: 16, depth: 12, door: -4, windows: [["N", 6.2], ["E", 3.6], ["S", 1], ["S", 5], ["W", 1.6]], pieces: [
      put("corner", -5.5, -3.5, "S"), put("hearth", -5.5, -0.35, "S"), put("till", 3.4, -3.4, "S"), put("host", 3.4, -4.6, "S"), put("goods", -0.7, -5.65, "S", 3.4, 0.7), put("goods", -0.6, -1, "W", 4),
      put("fridge", 7.4, -2.6, "W"), put("range", 7.4, -0.9, "W"), ...dining(3.6, 2.4)] },
  ],
  visitor: [{ layout: "Visitor center", width: 16, depth: 13, door: 0, windows: [["N", -4.4], ["N", 4.2], ["E", 2], ["W", -1.4], ["S", -4.6], ["S", 4.6]], pieces: [
    put("till", -4.4, -3.1, "S", 4.4), put("host", -4.4, -4.3, "S"), put("exhibit", 0.2, -6, "S"), put("relief", 1.8, -2.2, "S"), put("hearth", 7.35, -2.6, "W"), put("books", -7.65, 1.3, "E"), put("fridge", -7.4, 5.7, "E"), put("range", -7.4, 4, "E"),
    ...dining(4.4, 2.4)] }],
  butcher: [{ layout: "Butcher shop", width: 14, depth: 12, door: -2, windows: [["W", -1], ["E", 3], ["S", -5.2], ["S", 2.6]], pieces: [
    put("meat", -0.8, -1.2, "S"), put("host", -0.8, -2.35, "S"), put("hooks", -4.6, -5.5, "S"), put("block", -1.4, -5.4, "S"), put("range", 1, -5.4, "S"), put("fridge", 2.7, -5.4, "S"), put("counter", 5, -5.4, "S"),
    put("hearth", 6.35, -0.8, "W"), ...dining(3.6, 2.6), put("wood", -6.45, 2.2, "E")] }],
  marina: [{ layout: "Fishing shop", width: 15, depth: 12, door: -1, windows: [["N", -5], ["N", 6], ["W", 1.8], ["E", 3.4], ["S", -5], ["S", 3.4]], pieces: [
    put("till", 3.4, -3.2, "S"), put("host", 3.4, -4.4, "S"), put("rods", -1.2, -5.65, "S"), put("boat", -3.4, -0.9, "S"), put("hearth", -6.85, -2.4, "E"), put("fridge", 6.9, -2.4, "W"), put("range", 6.9, -0.7, "W"), ...dining(3.8, 2.8)] }],
  stable: [{ layout: "Horse barn", width: 17, depth: 13, door: 4, windows: [["W", -1], ["E", 2.6], ["S", -4.6], ["S", 0.4]], pieces: [
    put("stall", -6.3, -4.7, "S"), put("stall", -2.3, -4.7, "S"), put("tack", 1.7, -6.15, "S"), put("range", 4.8, -5.9, "S"), put("fridge", 6.5, -5.9, "S"), put("hearth", 7.85, -1.4, "W"), put("host", 3, -1.8, "S"), put("hay", -7.4, 2.6, "E"), ...dining(-2.8, 1.8)] }],
  lookout: [{ layout: "Lookout cab", width: 11, depth: 10, door: 0.5, windows: [["N", -3.6], ["N", 0], ["N", 3.6], ["W", -3], ["W", 0], ["E", -3], ["E", 0], ["S", -3.4]], pieces: [
    put("stove", -4.9, 3, "E"), put("finder", 1.7, -1.8, "S"), ...dining(-2.2, -1.9, 1.6), put("host", 4, -3.2, "W"), put("range", 4.9, 2.4, "W"), put("fridge", 4.9, 4.05, "W")] }],
  workshop: [{ layout: "Sled workshop", width: 17, depth: 13, door: 4, windows: [["E", 2.6], ["W", 3.6], ["S", -4.6], ["S", 0.2]], pieces: [
    put("bench", -4, -5.9, "S"), put("goods", 1.2, -6.15, "S", 3, 0.7), put("fridge", 5.2, -5.9, "S"), put("range", 6.9, -5.9, "S"), put("sled", -4.6, -1.8, "E"), put("host", 0.6, -2.8, "S"), put("hearth", 7.85, -1.2, "W"), put("lockers", -8.15, -2.4, "E", 3), ...dining(-3.2, 2.9)] }],
  tent: [{ layout: "Canvas camp", width: 10, depth: 9, door: 0, windows: [["W", 0.6], ["E", 2.4]], pieces: [
    put("stove", 0, -3.9, "S"), put("fridge", -4, -3.9, "S"), put("range", -2.2, -3.9, "S"), ...dining(-2.9, 0, 1.6), put("bed", 3.8, -2.7, "S"), put("host", 3.6, 1.2, "W"), put("wood", -4.2, 3.6, "E")] }],
};

export const roll = (building: Address, salt: number, n: number) => Math.floor(hash2(building.seed, salt) * n);
const FLIP: Record<Side, Side> = { N: "N", S: "S", E: "W", W: "E" };
export function design(building: Address): Design {
  const all = DESIGNS[building.kind], d = all[roll(building, 11, all.length)];
  if (roll(building, 23, 2)) return d;
  return { ...d, door: -d.door, windows: d.windows.map(([side, at]) => [FLIP[side], side === "N" || side === "S" ? -at : at]), pieces: d.pieces.map(p => ({ ...p, x: -p.x, face: FLIP[p.face] })) };
}

const fixture = (p: Piece): Fixture => { const [kind, , , height] = SIZE[p.style], turned = p.face === "E" || p.face === "W"; return { kind, x: p.x, z: p.z, yaw: YAW[p.face], w: turned ? p.d : p.w, d: turned ? p.w : p.d, height }; };
/** Fixtures come in the order of the design's pieces, with the exit last. */
export const planRoom: PlanRoom = (building): FloorPlan => {
  const { layout, width, depth, door, pieces } = design(building), z = depth / 2 - 1.5;
  return { layout, width, depth, arrivals: [{ x: door - 0.75, z, yaw: 0 }, { x: door + 0.75, z, yaw: 0 }], fixtures: [...pieces.map(fixture), { kind: "exit", x: door, z: depth / 2, yaw: 0, w: DOOR.w, d: 0.4, height: DOOR.h }] };
};
