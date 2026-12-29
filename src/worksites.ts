import type { Place } from "./levels";
import type { ShiftId } from "./logbook";

export interface Site { id: ShiftId; name: string; level: string; brief: string; reward: number; /** Where Kitty starts, the middle of the lane, where she signs off, and the work board: metres east and north. */ spawn: Place; path: Place[]; finish: Place; board: Place; heaps: { every: number; r: number; high: number } }
/** Kitty's three jobs. Every tree stays: the lanes go round them. */
export const SITES: readonly Site[] = [
  { id: "cabin", name: "Cabin meadow", level: "Easy", reward: 750, brief: "Clear Bob's meadow. The blade cuts the piles, the tiller packs what is left.", spawn: [25, 25], path: [[25, 40], [25, 78], [30, 98], [43, 111], [63, 116], [102, 116], [117, 112], [127, 103], [134, 88]], finish: [141, 74], board: [33, 29], heaps: { every: 26, r: 4.2, high: 1.4 } },
  { id: "marina", name: "Marina turnaround", level: "Medium", reward: 1000, brief: "Open the turnaround again. Slow down for the long bend to the right.", spawn: [201, 2398], path: [[189, 2408], [166, 2427], [161, 2436], [160, 2444], [164, 2453], [172, 2458], [181, 2459], [189, 2455], [194, 2450], [220, 2404]], finish: [227, 2391], board: [209, 2404], heaps: { every: 20, r: 4.6, high: 1.8 } },
  { id: "dam", name: "Dam ridge", level: "Hard", reward: 1250, brief: "Big drifts on a narrow ridge. Hold a fine line.", spawn: [2509, 564], path: [[2523, 558], [2535, 553], [2562, 541], [2587, 531], [2603, 523]], finish: [2617, 516], board: [2510, 573], heaps: { every: 12, r: 5, high: 2.6 } },
];
