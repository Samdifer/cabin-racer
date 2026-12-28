import { openSpot, type Zone } from "./spots";
import { PLATE, type World } from "./world";

export const GROVES = [
  { x: -2693, z: 78, r: 10 },
  { x: -2638, z: 88, r: 10 },
  { x: -2595, z: 60, r: 10 },
];

/** Where everything for the free ride stands on this map: worked out from the ground, so a new map needs no list of its own. */
export function outing(w: World): Record<"eric" | "horses" | "santa" | "tree", Zone> {
  const home = { x: 0, z: 0 }, taken: Zone[] = [{ ...PLATE, r: 13 }, { x: -24, z: 6, r: 9 }, { x: 26, z: -30, r: 5 }], put = (r: number, want: Omit<Parameters<typeof openSpot>[1], "r">) => { const z = { ...openSpot(w, { ...want, r }, taken), r }; taken.push(z); return z; };
  const eric = put(6, { near: home, min: 28, max: 54, toward: { x: -50, z: -34 } }), horses = put(6.5, { near: home, min: 30, max: 56, toward: { x: -50, z: 44 } }), santa = put(10, { near: home, min: 170, max: 330, climb: 1.2 });
  return { eric, horses, santa, tree: w.level.route ? GROVES[0] : put(6, { near: santa, min: 200, max: 400 }) };
}
