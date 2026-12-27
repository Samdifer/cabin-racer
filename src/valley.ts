/** The whole valley: every track of the game on one map for free riding, joined by the snowmobile trails that really run round Steamboat Lake to the Steamboat Lake Outpost.
 *  Lake, shores, roads and trails lie where they are in the world. Hahns Peak and Sand Mountain stand closer than they do, so that a sled can reach them on one tank. */
import { realistic } from "./real";
import { type Animal, type Jump, type Level, LEVELS, type Place } from "./levels";
import { STUNTS } from "./stunts";
import { layTrack, nearest, STEP, TAIL, type Track } from "./track";

/** Where each track's own middle lies on the big map, metres east and north of the cabin. tools: ~/.cabin-racer-valley/tools/bake.py puts the ground in the same places. */
const SITE = { quay: [0, 0], creek: [0, 0], timber: [2780, 4000], sand: [-2200, 900], park: [260, 2250] } as const;
const [QUAY, CREEK, TIMBER, SAND, PARK] = LEVELS, move = (l: Level, [x, n]: Place): Place => [x + SITE[l.id as keyof typeof SITE][0], n + SITE[l.id as keyof typeof SITE][1]];
/** Points `from` up to and including `to` of a track, going round past its end when need be. */
const part = (l: Level, from: number, to: number): Place[] => Array.from({ length: ((to - from + l.loop.length) % l.loop.length) + 1 }, (_, i) => move(l, l.loop[(from + i) % l.loop.length]));

/** The Steamboat Lake Outpost, SLO to everybody who rides there. Lodge, hotel and cabins stand on their real spots. */
export const SLO = { lodge: [3485, 1898, 6] as [number, number, number], pumps: [3440, 1864] as Place };
/** What the signs along the trail name. */
export const TOWNS: [name: string, at: Place][] = [["SAND MOUNTAIN", [-1480, 470]], ["SLO", SLO.pumps], ["HAHNS PEAK", [2240, 3500]], ["STATE PARK", [640, 2935]], ["WEST SHORE", [-704, 1658]], ["THE QUAY", [130, 38]]];
const TOUR: Place[] = [
  ...part(QUAY, 0, 42),
  [290, -60], ...part(CREEK, 3, 23), [-660, -240], [-720, -150], [-765, -50], [-785, 60],
  [-860, 150], [-1000, 200], [-1130, 230], [-1200, 330], [-1350, 420], [-1480, 470],                                   // west to Sand Mountain
  ...part(SAND, 29, 27), [-1500, 310], [-1350, 290], [-1200, 270], [-1000, 290], [-860, 270], [-700, 230], [-580, 205], [-465, 185], [-365, 235],
  [-250, 285], [-191, 225], [-90, 190], [21, 195], [190, 195], [310, 165], [430, 150], [540, 150], [620, 185], [700, 230], [780, 300], [888, 343],   // the marked trail along the south shore and the dam
  [976, 327], [1197, 322], [1353, 325], [1418, 267], [1550, 236], [1727, 218], [1905, 210], [2082, 232], [2238, 259], [2328, 325], [2397, 470], [2470, 640], [2475, 760], [2416, 850], [2363, 978], [2348, 1088], [2362, 1221], [2425, 1288], [2529, 1489], [2609, 1624], [2678, 1713], [2705, 1869], [2750, 2005], [2850, 2058], [2962, 2055], [3072, 2026],
  [3190, 1985], [3270, 1920], [3345, 1868], [3440, 1840], [3540, 1842], [3608, 1895], [3630, 1985], [3595, 2070], [3500, 2110], [3380, 2108], [3250, 2085], [3080, 2098],   // round the Outpost
  [2900, 2118], [2740, 2118], [2586, 2112], [2477, 2185], [2325, 2358], [2190, 2470], [2110, 2560], [2130, 2645], [2200, 2715], [2223, 2810], [2185, 3030],
  [2180, 3380], [2240, 3500], ...part(TIMBER, 28, 26), [2080, 3550], [2085, 3400], [2075, 3230], [2005, 3115], [1880, 3080], [1740, 3120],              // Hahns Peak
  [1540, 3240], [1240, 3370], [1120, 3385], [1030, 3290], [960, 3060], [820, 2960], [640, 2935],                                                       // the county roads to the park
  ...part(PARK, 12, 10), [600, 2870], [590, 2970], [520, 3040], [410, 3050], [200, 2990], [-70, 2960], [-340, 2770], [-480, 2700], [-590, 2580], [-660, 2480],
  [-671, 2377], [-670, 2222], [-585, 2047], [-510, 1927], [-323, 1842], [-276, 1788], [-304, 1721], [-592, 1693], [-704, 1658], [-716, 1591], [-506, 1341], [-523, 1274], [-482, 1120], [-529, 998], [-817, 977], [-907, 946], [-909, 847], [-767, 728], [-515, 567],   // the west shore
  [-470, 440], [-410, 315], [-340, 240], [-265, 200], [-195, 115], [-140, 20], [-70, -40], [30, -50], [150, -72], [215, -5], [130, 38],
];

/** Metres from a place to the trail; `not` leaves out the part of it around that sample. */
function clear(t: Track, [x, n]: Place, not = -1) { let d = 1e18; for (let i = 0; i < t.n; i += 2) { const gap = Math.abs(i - not); if (not >= 0 && Math.min(gap, t.n - gap) < 100) continue; d = Math.min(d, (t.x[i] - x) ** 2 + (t.z[i] + n) ** 2); } return Math.sqrt(d); }
const line = layTrack({ loop: TOUR, pads: [], jumps: [] }), along = (i: number): Place => { const k = (i + line.n) % line.n; return [line.x[k], -line.z[k]]; };
/** Something that belongs on the trail stays when the trail still passes there, once, with `before` and `after` metres to itself. */
const mine = (p: Place, before: number, after: number) => { const i = nearest(line, p[0], -p[1]); if (Math.hypot(line.x[i] - p[0], line.z[i] + p[1]) > 14) return false; for (let s = -before; s <= after; s += 12) if (clear(line, along(i + Math.round(s / STEP)), i) < 58) return false; return true; };
const each = <T>(f: (l: Level) => T[]): T[] => LEVELS.flatMap(f), at = <T extends { at: Place }>(l: Level, o: T): T => ({ ...o, at: move(l, o.at) });
const animal = (l: Level, a: Animal): Animal[] => a.kind === "skiers" ? [{ ...a, run: a.run.map(p => move(l, p)) }] : (a.kind === "antelope" ? clear(line, move(l, a.at)) > 40 : mine(move(l, a.at), 60, 60)) ? [at(l, a)] : [];
const roofs = [...new Map(each(l => l.roofs.map((r): Level["roofs"][number] => [...move(l, [r[0], r[1]]), r[2], r[3]])).map(r => [`${r[0]} ${r[1]}`, r])).values()];

export const VALLEY: Level = {
  id: "valley", name: "Whole Valley Fantasy", board: "STEAMBOAT LAKE", sub: "EVERY TRAIL  ·  GAS AT SLO", sky: "Sunset", survey: "valley", exag: 1, sun: [284, 21], clear: 0,
  loop: TOUR, jumps: each(l => l.jumps.map(j => at(l, j))).filter((j: Jump) => mine(j.at, j.run, TAIL + 10)),
  hills: each(l => l.hills.map(h => at(l, h))).filter(h => { const a = (h.face * Math.PI) / 180; for (let s = -45; s <= 80; s += 12) if (clear(line, [h.at[0] + Math.sin(a) * s, h.at[1] + Math.cos(a) * s]) < 24) return false; return true; }),
  pads: each(l => l.pads.map(p => move(l, p))).filter(p => mine(p, 10, 10)), cuts: each(l => l.cuts.map(([x, n, ...c]): Level["cuts"][number] => [...move(l, [x, n]), ...c])),
  roofs: [...roofs, [260, 2310, 0, 0x7b3b26], [2822, 3975, 40, 0x8b5a3a], [3522, 1950, 101, 0x4b3b34], [3483, 1956, 163, 0x4b3b34], [3456, 1963, 58, 0x4b3b34], [3497, 1987, 0, 0x4b3b34], [3525, 1984, 113, 0x4b3b34], [3470, 1984, 61, 0x4b3b34], [3479, 2033, 81, 0x7b3b26], [3513, 2036, 90, 0x7b3b26]].filter((r): r is Level["roofs"][number] => clear(line, [r[0], r[1]]) > 25),
  yards: [[SLO.lodge[0], SLO.lodge[1], 22], [...SLO.pumps, 13]], outpost: true, fast: true,
  docks: PARK.docks?.map(p => move(PARK, p)), tents: PARK.tents?.map(p => move(PARK, p)).filter(p => clear(line, p) > 18), slide: SAND.slide && move(SAND, SAND.slide),
  calves: [["Behind the pumps at SLO", 3416, 1876], ["Middle of the lake", 1150, 1150], ["Out past the west shore", -930, -170], ["South woods", 60, -790], ["On the dam road", 1240, 250], ...each(l => l.calves?.map(([what, x, n]): [string, number, number] => [what === "Edge of the map" ? "Far side of Sand Mountain" : what, ...move(l, [x, n])]) ?? [])],
  animals: each(l => l.animals.flatMap(a => animal(l, a))),
};
export const MAPS: Level[] = [...LEVELS, realistic("circuit"), VALLEY, ...STUNTS];
export const levelOf = (id: string | undefined): Level => MAPS.find(l => l.id === id?.toLowerCase()) ?? LEVELS[0];
