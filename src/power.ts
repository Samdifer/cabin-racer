import type { Course } from "./course";
import { STEP } from "./track";
import { clamp, lerp } from "./util";
import { height, type World } from "./world";

export type PowerKind = "pin" | "smore" | "gold";
/** y is the middle of the item, not the floor under it. */
export interface Pickup { row: number; kind: PowerKind; x: number; y: number; z: number }
export interface PowerState {
  pins: number; pinTime: number;
  /** The next fresh press of Boost fills the bar and drains it at half the rate. */ primed: boolean; extended: boolean;
  gold: number;
  /** The lap the claims are for, and a bit for each row claimed in it. */ lap: number; taken: number;
  /** Boost was down in the last step of a flight. */ pressed: boolean;
  /** Where the rider was at the end of the last step. */ x: number; y: number; z: number;
}
export const newPower = (at = { x: 0, y: 0, z: 0 }): PowerState => ({ pins: 0, pinTime: 0, primed: false, extended: false, gold: 0, lap: 0, taken: 0, pressed: false, x: at.x, y: at.y, z: at.z });
export const PINS = 3, PIN_TIME = 20;
/** Metres from the rider's middle at which an item is taken, on the ground and flying. */
export const REACH = 2.2, AIR_REACH = 5;
/** Metres. A longer move in one step means the rider was put there, not ridden. */
export const PLACED = 5;

interface Point { x: number; y: number; z: number }
/** `side`: metres right of the middle of the trail or ring. */
export interface Item extends Pickup { side: number }
export interface Station extends Point { /** Metres round the trail, or flown. */ at: number; /** Index of its ring, -1 on the ground. */ ring: number; nx: number; ny: number; nz: number; items: Item[] }

/** Metres round each trail. Every row is clear of ramps, flights, pads, checkpoints and sharp bends at stock speed and at 500 mph. */
const ROWS: Record<string, readonly number[]> = {
  quay: [696, 1728, 2608, 3520, 4544, 5288],
  creek: [624, 1504, 1976, 3240],
  timber: [744, 1544, 2520, 3336, 4216, 5264],
  sand: [576, 1424, 2464, 3152, 4128],
  park: [520, 1232, 2088, 3152, 4216, 5232],
  trail: [616, 1248, 2536, 3576, 4520, 5544, 6240],
  circuit: [840, 1856, 3032, 4096, 5328, 6712, 7856, 9440, 11024, 12632, 14248, 15688, 17120, 18576, 20000, 21176, 22352, 23432, 24784, 26264, 27424, 28584, 29280, 30312, 31568, 32952, 33488],
  road: [696, 1816, 2952, 3992, 5208, 6608, 7672, 9128],
  valley: [1112, 2584, 3904, 5504, 6720, 8168, 9584, 11064, 12696, 14144, 15520, 16936, 18728, 20560, 22536, 24120, 25384, 26424, 27576, 29088, 30376, 31984, 33496, 34960, 36456, 37968, 39856, 41088, 42496],
  lake: [1440, 2384, 3768, 5144, 6512, 7936],
  iceway: [568, 1608, 2880, 4184, 5376],
  canyon: [632, 3400, 4672, 7440, 8904],
};
/** Which rings hold items, counted from 1: wide gold ones that stand still. */
const RINGS = { valley: [5, 11, 15, 22, 28, 35, 41, 47], real: [3, 6, 12, 17, 21, 27, 32, 36, 41, 46, 50] };

function offer(k: number, spread: number, outside: number): { kind: PowerKind; share: number }[] {
  const round = Math.floor(k / 3), way = k % 2 ? 1 : -1;
  if (spread < 1) return [{ kind: (["smore", "pin", "gold"] as const)[k % 3], share: 0 }];
  const [first, second]: PowerKind[] = k % 3 === 0 ? ["pin", "smore"] : ["smore", "pin"];
  if (spread < 3) return k % 3 === 1 ? [{ kind: "gold", share: outside }, { kind: round % 2 ? "pin" : "smore", share: -outside }] : [{ kind: first, share: -way }, { kind: second, share: way }];
  if (k % 3 !== 1) return [{ kind: first, share: 0 }, { kind: second, share: way }];
  return round % 3 === 2 ? [{ kind: "gold", share: 0 }, { kind: "pin", share: outside }, { kind: "smore", share: -outside }] : [{ kind: "gold", share: outside }, { kind: round % 2 ? "pin" : "smore", share: 0 }, { kind: round % 2 ? "smore" : "pin", share: -outside }];
}

export function layStations(w: World, course: Course | null): Station[] {
  const t = w.track;
  if (course) return RINGS[w.level.route ? "real" : "valley"].map((number, row) => {
    const ring = number - 1, { x, y, z, nx, ny, nz, r, at } = course.rings[ring], next = course.rings[ring + 1], flat = Math.hypot(nx, nz), spread = r / 2;
    const outside = (next.z - z) * nx - (next.x - x) * nz > 0 ? -1 : 1;
    return { at, ring, x, y, z, nx, ny, nz, items: offer(row, spread, outside).map(({ kind, share }) => ({ row, kind, side: share * spread, x: x - nz / flat * share * spread, y, z: z + nx / flat * share * spread })) };
  });
  return (ROWS[w.level.route ?? w.level.id] ?? []).map((at, row) => {
    const i = Math.round(at / STEP), x = t.x[i], z = t.z[i], nx = t.tx[i], nz = t.tz[i], spread = Math.min(5, t.half[i] - 1.5);
    let bend = 0; for (let k = i; k < i + 150; k++) { const c = t.curve[t.open ? Math.min(k, t.n - 1) : k % t.n]; if (Math.abs(c) > Math.abs(bend)) bend = c; }
    const spot = (side: number) => { const p = { x: x - nz * side, z: z + nx * side }; return { ...p, y: height(w, p.x, p.z) + 1.4, side }; };
    return { at: i * STEP, ring: -1, x, y: t.y[i], z, nx, ny: 0, nz, items: offer(row, spread, bend > 0 ? -1 : 1).map(({ kind, share }) => ({ row, kind, ...spot(share * spread) })) };
  });
}
/** Where the way from `a` to `b` goes forwards through the plane of a row. */
export function crossing(p: Station, a: Point, b: Point): Point | null {
  const past = (q: Point) => (q.x - p.x) * p.nx + (q.y - p.y) * p.ny + (q.z - p.z) * p.nz, from = past(a), to = past(b); if (from >= 0 || to < 0) return null;
  const k = from / (from - to); return { x: lerp(a.x, b.x, k), y: lerp(a.y, b.y, k), z: lerp(a.z, b.z, k) };
}
/** Did two riders touch on their way from `was` to `now`? Each point is one rider seen from the other. */
export function touched(was: Point, now: Point, flying: boolean) {
  const up = flying ? 1 : 0, dx = now.x - was.x, dy = now.y - was.y, dz = now.z - was.z, long = dx * dx + dy * dy * up + dz * dz;
  const k = long ? clamp(-(was.x * dx + was.y * dy * up + was.z * dz) / long, 0, 1) : 1, x = was.x + dx * k, y = was.y + dy * k, z = was.z + dz * k;
  return flying ? Math.hypot(x, y, z) <= 4.5 : Math.hypot(x, z) <= 3 && Math.abs(y) <= 2.6;
}
