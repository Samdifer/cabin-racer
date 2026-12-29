import { SITES } from "./worksites";
import type { Spot } from "./extras";
import { around } from "./spots";
import { edge, height, ICE, kindAt, type World } from "./world";

/** The wild animals of Whole Valley Realistic: one fixed list for the whole map, shared by both riders. The seed moves them about and never changes how many there are. Each kind has so many groups, of so many birds. */
export const FLOCKS = { eagle: [4, 1], nest: [2, 1], hawk: [8, 1], owl: [8, 1], raven: [8, 2], jay: [8, 2], magpie: [8, 3], chickadee: [8, 4], grosbeak: [6, 3], grouse: [6, 2] } as const satisfies Record<string, readonly [groups: number, each: number]>;
export type BirdId = keyof typeof FLOCKS;
/** Bands of each of the four horse breeds, 16 in all, and of each other animal. */
export const BANDS = { breed: 4, antelope: 6, moose: 8, bear: 4 } as const;
/** Kitty's work lanes, in metres east and north. No herd lives or walks there. */
export const LANES = SITES.map(({ spawn, path, finish }) => [spawn, ...path, finish]);
/** Birds this close to Bob's cabin are the first finds, the small flocks closest. All the others keep `AWAY`, out of sight from his yard, and the eagles further still. */
const YARD = 400, PORCH = 260, AWAY = 660, SHY = 900, BLOCK = 64, STAND = 24;

export const branch = (t: World["trees"], i: number) => (t.kind[i] ? 6.7 : 11.75) * t.size[i];
export const perchable = (t: World["trees"], i: number) => branch(t, i) - 0.3 > 4.5;

/** The valley in squares of 64 metres: trees in and round each square, and how far it is to the lake, a building and a road. */
interface Land { at(x: number, z: number): number; thick: Uint16Array; water: Float32Array; house: Float32Array; road: Float32Array; shore: Spot[]; open: Spot[]; trees: Trees; yardTrees: Trees; field: Spot[]; flockFallback: Trees }
type Trees = Partial<Record<BirdId, number[]>>;
/** A tree and its square. `wood` is how many others stand in the 72 metres round it: seven for half of them, over 13 for one in five. */
interface Stand { size: number; y: number; wood: number; c: number }
const lands = new WeakMap<World, Land>();
function land(w: World): Land {
  const known = lands.get(w); if (known) return known;
  const t = w.trees, cols = Math.ceil((w.cols * w.cell) / BLOCK), rows = Math.ceil((w.rows * w.cell) / BLOCK), n = cols * rows, shore: Spot[] = [], open: Spot[] = [];
  const at = (x: number, z: number) => Math.min(rows - 1, Math.max(0, Math.floor((z - w.z0) / BLOCK))) * cols + Math.min(cols - 1, Math.max(0, Math.floor((x - w.x0) / BLOCK)));
  const far = (from: (c: number) => boolean) => {
    const d = new Float32Array(n).map((_, c) => (from(c) ? 0 : 1e6)), step = (c: number, i: number, j: number, a: number, b: number) => { if (i + a >= 0 && i + a < cols && j + b >= 0 && j + b < rows) d[c] = Math.min(d[c], d[c + b * cols + a] + BLOCK * Math.hypot(a, b)); };
    for (let c = 0; c < n; c++) for (const [a, b] of [[-1, 0], [-1, -1], [0, -1], [1, -1]]) step(c, c % cols, (c / cols) | 0, a, b);
    for (let c = n - 1; c >= 0; c--) for (const [a, b] of [[1, 0], [1, 1], [0, 1], [-1, 1]]) step(c, c % cols, (c / cols) | 0, a, b);
    return d;
  };
  const wet = new Uint8Array(n), built = new Uint8Array(n), paved = new Uint8Array(n), inside = new Uint16Array(n), thick = new Uint16Array(n), mid = (c: number): Spot => ({ x: w.x0 + ((c % cols) + 0.5) * BLOCK, z: w.z0 + (((c / cols) | 0) + 0.5) * BLOCK });
  for (let c = 0; c < n; c++) { const p = mid(c); for (let a = -1.5; a < 2; a++) for (let b = -1.5; b < 2; b++) if (kindAt(w, p.x + a * 16, p.z + b * 16) === ICE) wet[c]++; }
  built[at(0, 0)] = 1; for (const h of w.houses) built[at(h.x, h.z)] = 1; for (const { x, z } of w.beds) for (let i = 0; i < x.length; i++) paved[at(x[i], z[i])] = 1;
  const fine = Math.ceil((w.cols * w.cell) / STAND), stems = new Uint16Array(fine * Math.ceil((w.rows * w.cell) / STAND)), stem = (i: number) => Math.floor((t.z[i] - w.z0) / STAND) * fine + Math.floor((t.x[i] - w.x0) / STAND);
  for (let i = 0; i < t.n; i++) if (t.size[i] > 0) { inside[at(t.x[i], t.z[i])]++; stems[stem(i)]++; }
  for (let c = 0; c < n; c++) for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) thick[c] += inside[c + b * cols + a] ?? 0;
  const water = far(c => wet[c] > 0), house = far(c => built[c] > 0), road = far(c => paved[c] > 0), trees: Trees = {}, yardTrees: Trees = {}, flockFallback: Trees = {};
  for (let c = 0; c < n; c++) { const p = mid(c); if (edge(w, p.x, p.z).past > -150) continue; if (wet[c] > 0 && wet[c] < 16 && house[c] > 120) shore.push(p); if (!wet[c] && thick[c] < 14 && water[c] > 120) open.push(p); }
  const homes: Partial<Record<BirdId, (s: Stand) => boolean>> = {
    nest: s => s.size > 1.3 && water[s.c] < 200 && house[s.c] > 450, owl: s => s.size > 1.1 && s.wood > 3 && s.wood < 13 && thick[s.c] > 25, raven: s => s.size > 1.2 && s.y > 150, jay: s => s.wood > 4 && house[s.c] < 260,
    chickadee: s => s.wood > 13, grosbeak: s => s.y > 100 && s.wood > 2 && s.wood < 10, grouse: s => s.y > 200 && s.wood > 7,
  };
  const put = (to: Trees, id: BirdId, i: number) => { (to[id] ??= []).push(i); }, lives = (id: BirdId, i: number, d: number) => { put(trees, id, i); if (d > 60 && d < (FLOCKS[id][1] > 1 ? PORCH : YARD)) put(yardTrees, id, i); };
  const evergreen = Object.entries(homes) as [BirdId, (s: Stand) => boolean][];
  for (let i = 0; i < t.n; i++) {
    if (!perchable(t, i) || edge(w, t.x[i], t.z[i]).past > -60) continue; const c = at(t.x[i], t.z[i]), o = stem(i); let wood = -1; for (let j = -fine; j <= fine; j += fine) for (let k = -1; k < 2; k++) wood += stems[o + j + k] ?? 0;
    const s: Stand = { size: t.size[i], y: t.y[i], wood, c }, d = Math.hypot(t.x[i], t.z[i]); if (t.kind[i]) { if (wood < 12 && Math.min(water[c], house[c]) < 150) lives("magpie", i, d); } else for (const [id, suits] of evergreen) if (suits(s)) lives(id, i, d);
    if (d > 60 && d < YARD) { if (t.kind[i]) { if (wood < 12) put(flockFallback, "magpie", i); } else if (wood > 6) put(flockFallback, "chickadee", i); }
  }
  const made = { at, thick, water, house, road, shore, open, trees, yardTrees, flockFallback, field: open.filter(p => { const d = Math.hypot(p.x, p.z); return d > 60 && d < YARD; }) }; lands.set(w, made); return made;
}

const apart = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.z - b.z), gap = (p: Spot, from: readonly Spot[]) => from.reduce((m, o) => Math.min(m, apart(o, p)), 1e9), clear = (p: Spot, list: readonly Spot[], d: number) => list.every(o => apart(o, p) >= d);
function choose<T>(pool: readonly T[], spot: (t: T) => Spot, fits: (t: T) => boolean, kin: readonly Spot[], r: () => number): T | null {
  const any = (l: readonly T[]) => l[Math.floor(r() * l.length)], own = (t: T) => gap(spot(t), kin); let some: T[] = [];
  for (let i = 0; pool.length && i < 200 && some.length < 5; i++) { const t = any(pool); if (fits(t)) some.push(t); }
  if (!some.length) { const all = pool.filter(fits); if (all.length) some = [0, 1, 2, 3, 4].map(() => any(all)); }
  return some.reduce<T | null>((best, t) => (best === null || own(t) > own(best) ? t : best), null);
}
/** The one that fits farthest from everything in `from`. Never one on the very same spot. */
function farthest<T>(pool: readonly T[], spot: (t: T) => Spot, fits: (t: T) => boolean, from: readonly Spot[]): T | null {
  let best: T | null = null, far = 0; for (const t of pool) { const d = gap(spot(t), from); if (d > far && fits(t)) { far = d; best = t; } } return best;
}
/** Place `n` of them about `room` apart. When a few tries find no way, take the widest of 32 spreads that each start anywhere and go on with the farthest place left. Fewer than `n` only when fewer places fit. */
export function fill<T>(n: number, room: number, pool: readonly T[], spot: (t: T) => Spot, fits: (t: T) => boolean, r: () => number): T[] {
  const grow = (list: T[], next: (kin: Spot[]) => T | null) => { while (list.length < n) { const t = next(list.map(spot)); if (t === null) break; list.push(t); } return list; };
  for (let d = room; d > room * 0.85; d *= 0.95) for (let go = 0; go < 6; go++) { const list = grow([], kin => choose(pool, spot, t => fits(t) && clear(spot(t), kin, d), kin, r)); if (list.length === n) return list; }
  const left = pool.filter(fits); let best: T[] = [], wide = 0;
  for (let go = 0; left.length && go < 32; go++) { const list = grow([left[Math.floor(r() * left.length)]], kin => farthest(left, spot, () => true, kin)), d = Math.min(...list.map((t, i) => gap(spot(t), list.slice(0, i).map(spot)))); if (d > wide) { wide = d; best = list; } }
  return best;
}

export interface Perch { id: BirdId; tree: number }
export interface Circle extends Spot { id: BirdId; r: number; y: number; at: number; dir: 1 | -1 }
export function flocks(w: World, r: () => number): { perches: Perch[]; circles: Circle[] } {
  const l = land(w), t = w.trees, bob = { x: 0, z: 0 }, tree = (i: number): Spot => ({ x: t.x[i], z: t.z[i] }), self = (p: Spot) => p, perches: Perch[] = [], circles: Circle[] = [], groups: Spot[] = [], used = new Set<number>();
  const soar = (id: BirdId, p: Spot) => { const R = 28 + r() * 16; let top = height(w, p.x, p.z); for (let a = 0; a < 8; a++) top = Math.max(top, height(w, p.x + Math.cos(a * 0.785) * R, p.z + Math.sin(a * 0.785) * R)); circles.push({ ...p, id, r: R, y: top + 30 + r() * 14, at: r() * 6, dir: r() < 0.5 ? -1 : 1 }); groups.push(p); };
  const mates = (id: BirdId, i: number) => { const p = tree(i), n = FLOCKS[id][1]; if (n === 1) return used.has(i) ? [] : [i]; const all = around(w, p.x, p.z, 30).filter(k => !used.has(k) && perchable(t, k) && !!t.kind[k] === (id === "magpie") && edge(w, t.x[k], t.z[k]).past < -30).sort((a, b) => apart(tree(a), p) - apart(tree(b), p)); return all.length < n || all[0] !== i ? [] : all.slice(0, n); };
  const settle = (id: BirdId, i: number) => { for (const k of mates(id, i)) { used.add(k); perches.push({ id, tree: k }); } groups.push(tree(i)); };
  for (const p of fill(FLOCKS.eagle[0], 1200, l.shore, self, q => apart(q, bob) > SHY, r)) soar("eagle", p);
  for (const i of fill(FLOCKS.nest[0], 1500, l.trees.nest ?? [], tree, k => apart(tree(k), bob) > SHY && clear(tree(k), groups, 200), r)) settle("nest", i);
  // The first finds by the cabin: an owl, a hawk, and two of the three small flocks. That makes seven to nine birds.
  const skip = (["jay", "magpie", "chickadee"] as const)[Math.floor(r() * 3)];
  for (const id of ["hawk", "owl", "jay", "magpie", "chickadee", "raven", "grosbeak", "grouse"] as const) {
    const [count] = FLOCKS[id], early = (["hawk", "owl", "jay", "magpie", "chickadee"] as BirdId[]).includes(id) && id !== skip, own: Spot[] = [];
    const add = <T>(pool: readonly T[], close: readonly (readonly T[])[], spot: (t: T) => Spot, lives: (t: T) => boolean, take: (t: T) => void) => {
      const n = own.length, fits = (near: boolean, room: number, way: boolean) => (t: T) => { const p = spot(t), d = apart(p, bob), q = l.road[l.at(p.x, p.z)]; return (near || d > AWAY) && (!way || near || (n % 2 ? q > 300 : q < 130)) && clear(p, groups, room) && clear(p, own, near ? 0 : room * 3) && lives(t); };
      for (const from of early && !n ? [...close, pool] : [pool]) {
        const near = from !== pool; let t: T | null = null; for (const [room, way] of [[180, true], [180, false], [90, false], [40, false]] as const) { t = choose(from, spot, fits(near, room, way), own, r); if (t !== null) break; }
        t ??= farthest(from, spot, fits(near, 0, false), groups); if (t !== null) { own.push(spot(t)); take(t); return true; }
      }
      return false;
    };
    // Once a kind has no place left at any distance, the next group of it has none either.
    let more = true; while (more && own.length < count) more = id === "hawk" ? add(l.open, [l.field], self, () => true, p => soar(id, p)) : add(l.trees[id] ?? [], [l.yardTrees[id] ?? [], l.flockFallback[id] ?? []], tree, k => mates(id, k).length > 0, k => settle(id, k));
  }
  return { perches, circles };
}

export type BandKind<B extends string> = B | "moose" | "bear" | "antelope";
export function bands<B extends string>(w: World, sites: readonly (Spot & { wood: number })[], breeds: readonly B[], r: () => number): (Spot & { kind: BandKind<B> })[] {
  const l = land(w), bob = { x: 0, z: 0 }, all: (Spot & { kind: BandKind<B> })[] = [], first = Math.floor(r() * breeds.length);
  const add = (kind: BandKind<B>, n: number, fits: (s: Spot & { wood: number }, c: number, d: number) => boolean) => {
    const own: Spot[] = [], self = (q: Spot) => q, suits = (q: Spot & { wood: number }) => fits(q, l.at(q.x, q.z), apart(q, bob));
    for (let k = 0; k < n; k++) {
      let s: (Spot & { wood: number }) | null = null; for (const room of [700, 500, 300, 150]) { s = choose(sites, self, q => suits(q) && clear(q, all, room), own, r); if (s) break; }
      s ??= farthest(sites, self, suits, all); if (!s) break; all.push({ x: s.x, z: s.z, kind }); own.push(s);
    }
  };
  const meadow = (s: { wood: number }, c: number) => s.wood < 2 && l.thick[c] < 25;
  add(breeds[first], 1, (s, c, d) => meadow(s, c) && d < 650);
  add("bear", BANDS.bear, (s, c, d) => l.thick[c] > 40 && l.house[c] > 400 && l.road[c] > 250 && d > 1500);
  add("moose", BANDS.moose, (s, c, d) => l.water[c] < 500 && l.thick[c] > 20 && d > AWAY);
  add("antelope", BANDS.antelope, (s, c, d) => s.wood < 1 && l.thick[c] < 8 && height(w, s.x, s.z) < 40 && d > AWAY);
  for (const b of breeds) add(b, BANDS.breed - all.filter(h => h.kind === b).length, (s, c, d) => meadow(s, c) && d > 900);
  return all;
}
