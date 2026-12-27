import type { Circle } from "./sim";
import { around, type Zone } from "./spots";
import { rng, smooth } from "./util";
import { CRATER, PAD, type World } from "./world";

/** How deep the bowl is and how far the thrown-up snow reaches, for a blast one metre wide. */
const DEEP = 0.24, REACH = 1.3, TURNS = 16;
/** Eight stamps, used again and again and turned any way. The bowl is always the same; the rim round it is higher and lower. */
const RIMS = (r => Array.from({ length: 8 }, () => Array.from({ length: TURNS }, () => 0.035 + r() * 0.06)))(rng(41));
/** How much one stamp moves the ground at `u` blast widths from its middle and `a` turns round it, in blast widths. */
export function stamp(rim: readonly number[], u: number, a: number) {
  if (u >= REACH) return 0; if (u < 0.9) return -DEEP * (1 - (u / 0.9) ** 2);
  const at = (((a % 1) + 1) % 1) * TURNS, i = Math.floor(at), high = rim[i % TURNS] + (rim[(i + 1) % TURNS] - rim[i % TURNS]) * (at - i); return high * smooth(0.9, 1.05, u) * (1 - smooth(1.05, REACH, u));
}
interface Cell { h: number; kind: number; /** The snow that holes are dug from: the first ground, or what was piled on it. */ top: number; /** How far it was moved, and where that left it. */ off: number; now: number }
/** Holes that snowballs blow in the ground, and snow that Kitty piles and packs, until the next start. Only the cells that changed are remembered, once each, so the first ground always comes back. */
export class Craters {
  private cells = new Map<number, Cell>();
  /** `dirty` hears which cells have changed, as runs of [first, how many]. Nothing is dug under what `solid` returns at that moment. */
  constructor(private w: World, private dirty: (runs: [number, number][]) => void, private solid: () => readonly (Zone | Circle)[]) {}
  dig(x: number, z: number, r: number) {
    const { w } = this, R = r * REACH, near = this.solid().filter(c => (c.x-x)**2+(c.z-z)**2 < (R+c.r+3)**2), rim = RIMS[Math.floor(Math.random() * RIMS.length)], turn = Math.random(), runs: [number, number][] = [], cell = (v: number, n: number) => Math.min(n - 1, Math.max(0, Math.floor(v / w.cell)));
    for (const k of around(w, x, z, R)) w.trees.gone[k] = 1e9;  // they stay down until the next start, which clears this
    for (let j = cell(z - R - w.z0, w.rows); j <= cell(z + R - w.z0, w.rows); j++) {
      let first = -1, last = -1;
      for (let i = cell(x - R - w.x0, w.cols); i <= cell(x + R - w.x0, w.cols); i++) {
        const o = j * w.cols + i, px = (i + 0.5) * w.cell + w.x0, pz = (j + 0.5) * w.cell + w.z0; if ((w.kind[o] & 127) === PAD) continue;
        let d = r * stamp(rim, Math.hypot(px - x, pz - z) / r, Math.atan2(pz - z, px - x) / (Math.PI * 2) + turn); for (const c of near) d *= smooth(c.r + 0.5, c.r + 3, Math.hypot(px - c.x, pz - c.z)); if (Math.abs(d) < 0.05) continue;
        let c = this.cells.get(o); if (!c) this.cells.set(o, (c = { h: w.h[o], kind: w.kind[o], top: w.h[o], off: 0, now: w.h[o] }));
        else if (w.h[o] !== c.now) { c.h = c.top = w.h[o]; c.off = 0; if (w.kind[o] !== CRATER) c.kind = w.kind[o]; }  // an avalanche has filled it: start from the new snow
        /* The deepest hole counts, never the sum, and no rim fills one. */ const depth = c.off < 0 || d < 0 ? Math.min(c.off, d) : Math.max(c.off, d);
        if (depth===c.off && w.kind[o] === CRATER) continue;
        c.off=depth; w.h[o] = c.top + c.off; c.now = w.h[o]; w.kind[o] = CRATER; if (first < 0) first = o; last = o;
      }
      if (first >= 0) runs.push([first, last - first + 1]);
    }
    if (runs.length) this.dirty(runs);
  }
  above(o: number) { const c = this.cells.get(o); return c ? this.w.h[o] - c.h : 0; }
  /** Gives a cell another surface, `up` metres above its first ground, or as high as it is. `show` draws it. */
  lay(o: number, kind: number, up?: number) {
    const { w } = this; let c = this.cells.get(o); if (!c) this.cells.set(o, (c = { h: w.h[o], kind: w.kind[o], top: w.h[o], off: 0, now: w.h[o] }));
    if (up !== undefined) { c.top = w.h[o] = c.h + up; c.now = w.h[o]; c.off = 0; } w.kind[o] = kind;
  }
  /** The first ground of these cells, holes and all. `show` draws it. */
  undo(cells: Iterable<number>) { for (const o of cells) { const c = this.cells.get(o); if (!c) continue; this.w.h[o] = c.h; this.w.kind[o] = c.kind; this.cells.delete(o); } }
  /** The ground as it was. Before an avalanche is taken back, because it may lie underneath. */
  reset() { if (!this.cells.size) return; const all = [...this.cells.keys()]; this.undo(all); this.show(all); }
  show(cells: Iterable<number>) {
    const runs: [number, number][] = [];
    for (const o of [...cells].sort((a, b) => a - b)) { const run = runs[runs.length - 1]; if (run && o % this.w.cols !== 0 && o === run[0] + run[1]) run[1]++; else runs.push([o, 1]); }
    if (runs.length) this.dirty(runs);
  }
}
