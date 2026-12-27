import type { Jump, Level } from "./levels";
import { clamp, smooth } from "./util";

export const STEP = 1.6;
export interface Track { open?: boolean; n: number; length: number; x: Float32Array; z: Float32Array; y: Float32Array; tx: Float32Array; tz: Float32Array; curve: Float32Array; half: Float32Array; line: Float32Array; pads: number[]; jumps: number[]; /** Checkpoints as samples, in riding order. The first is the start line. */ gates: number[]; /** Multiplier for the usual distance from the centre to each beam. */ wide: 1 | 2 }
/** From the middle of a checkpoint at sample k to either beam. */
export const gateHalf = (t: Track, k: number) => (t.half[k] + 1.6) * t.wide;

/** How high a jump stands `s` metres past its lip. Before the lip `s` is negative. */
export function lift({ rise, run, kind = "ramp" }: Jump, s: number) {
  if (kind === "rollers") return s > 0 && s < 64 ? rise * Math.sin((Math.PI * s) / 16) ** 2 : 0;
  if (s <= 0) return rise * Math.max(0, 1 + s / run) ** 1.6;
  if (kind === "table") return rise * 0.92 * (1 - smooth(26, 56, s));
  return kind === "double" ? rise * 0.75 * smooth(12, 28, s) * (1 - smooth(28, 58, s)) : 0;
}
/** Metres from the lip to where the last of a jump is gone. */
export const TAIL = 64;

/** Closed centripetal-ish spline resampled every STEP metres. z points south. */
export function layTrack({ loop: LOOP, pads, jumps, route }: Pick<Level, "loop" | "pads" | "jumps" | "route">): Track {
  const m = LOOP.length, dense: [number, number][] = [];
  if (route) {
    for (const [x,n] of LOOP) dense.push([x,-n]);
  } else for (let i = 0; i < m; i++) {
    const [a, b, c, d] = [LOOP[(i + m - 1) % m], LOOP[i], LOOP[(i + 1) % m], LOOP[(i + 2) % m]];
    for (let k = 0; k < 60; k++) {
      const t = k / 60, f = (q: 0 | 1) => 0.5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t * t + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t * t * t);
      dense.push([f(0), -f(1)]);
    }
  }
  const at = [0];
  for (let i = 1; i <= dense.length - Number(!!route); i++) { const p = dense[i % dense.length], q = dense[i - 1]; at.push(at[i - 1] + Math.hypot(p[0] - q[0], p[1] - q[1])); }
  const total = at[at.length - 1], n = Math.round(total / STEP) + Number(!!route), F = () => new Float32Array(n);
  const t: Track = { open: !!route, n, length: (n - Number(!!route)) * STEP, x: F(), z: F(), y: F(), tx: F(), tz: F(), curve: F(), half: F(), line: F(), pads: [], jumps: [], gates: [0], wide: route === "circuit" || route === "trail" ? 2 : 1 };
  for (let i = 0, j = 0; i < n; i++) {
    const s = (i / (route ? n - 1 : n)) * total; while (at[j + 1] < s) j++;
    const u = (s - at[j]) / (at[j + 1] - at[j]), p = dense[j], q = dense[(j + 1) % dense.length];
    t.x[i] = p[0] + (q[0] - p[0]) * u; t.z[i] = p[1] + (q[1] - p[1]) * u;
  }
  if (!route) for (let k = 0; k < 6; k++) { blur(t.x, 6); blur(t.z, 6); }
  const index = (i: number) => route ? clamp(i,0,n-1) : (i+n)%n;
  for (let i = 0; i < n; i++) {
    const a = index(i-1), b = index(i+1), dx = t.x[b] - t.x[a], dz = t.z[b] - t.z[a], l = Math.hypot(dx, dz);
    t.tx[i] = dx / l; t.tz[i] = dz / l;
  }
  for (let i = 0; i < n; i++) { const b = index(i+1); t.curve[i] = (t.tx[i] * t.tz[b] - t.tz[i] * t.tx[b]) / STEP; } // + turns right
  blur(t.curve, route ? 3 : 8, t.open); blur(t.curve, route ? 3 : 8, t.open);
  for (let i = 0; i < n; i++) t.line[i] = clamp(t.curve[i] * 520, -6, 6);
  for (let k = 0; k < 4; k++) blur(t.line, 24, t.open);
  if (route) {
    for (let i=0;i<n;i++) {
      const along=i*STEP, single=route==="trail" && along>535 && along<t.length-452;
      t.half[i]=single ? 1.55 : Math.hypot(t.x[i],t.z[i])<520 ? 3.5 : 4.6;
      t.line[i]=clamp(t.line[i]*.24,-t.half[i]*.5,t.half[i]*.5);
    }
    const last = n - (route === "circuit" ? 9 : 6);
    t.gates = [34];
    if (route === "road") for (let i = 162; i < last-75; i += 175) t.gates.push(i);
    else {
      const long = last-34, many = Math.round(long / (route === "circuit" ? 350 : 208));
      for (let g = 1; g < many; g++) t.gates.push(34 + Math.round(g * long / many));
    }
    t.gates.push(last);
    return t;
  }
  t.pads = pads.map(([x, y]) => nearest(t, x, -y)); t.jumps = jumps.map(j => nearest(t, j.at[0], -j.at[1]));
  // A checkpoint about every 450 m, moved on a little where a ramp or a boost pad is in the way.
  const many = Math.round(t.length / 450), busy = (i: number) => [...t.pads, ...t.jumps].some(p => Math.abs(p - i) < 28); for (let g = 1; g < many; g++) { let i = Math.round((g / many) * n); while (busy(i)) i += 4; t.gates.push(i); }
  return t;
}
/** Which checkpoint comes next for somebody this far round. After the last one it is the start line, number 0. */
export const nextGate = (t: Track, along: number) => { const g = t.gates.findIndex(i => i * STEP > along); return g < 0 ? 0 : g; };
/** For every sample: how close another part of the trail comes, up to `reach` metres, and where. Parts that follow each other do not count. */
export function passes(t: Track, reach: number) {
  const near = new Float32Array(t.n).fill(1e9), twin = new Int32Array(t.n).fill(-1); if (!reach) return { near, twin }; const at = (x: number, z: number) => Math.floor(x / reach) * 1e4 + Math.floor(z / reach), cells = new Map<number, number[]>(); for (let i = 0; i < t.n; i++) { const k = at(t.x[i], t.z[i]), l = cells.get(k); if (l) l.push(i); else cells.set(k, [i]); }
  for (let i = 0; i < t.n; i++) for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const j of cells.get(at(t.x[i] + a * reach, t.z[i] + b * reach)) ?? []) { const gap = Math.abs(i - j); if (Math.min(gap, t.n - gap) < 100) continue; const d = Math.hypot(t.x[i] - t.x[j], t.z[i] - t.z[j]); if (d < near[i]) { near[i] = d; twin[i] = j; } }
  return { near, twin };
}
export function blur(a: Float32Array, r: number, open = false) {
  const n = a.length, src = a.slice(); let sum = 0;
  if (open) {
    const at = (i: number) => src[clamp(i,0,n-1)];
    for (let i=-r;i<=r;i++) sum+=at(i);
    for (let i=0;i<n;i++) { a[i]=sum/(2*r+1); sum+=at(i+r+1)-at(i-r); }
    return;
  }
  for (let i = -r; i <= r; i++) sum += src[(i + n) % n];
  for (let i = 0; i < n; i++) { a[i] = sum / (2 * r + 1); sum += src[(i + r + 1) % n] - src[(i - r + n) % n]; }
}
export function nearest(t: Track, x: number, z: number) {
  let best = 0, d = 1e18;
  for (let i = 0; i < t.n; i++) { const e = (t.x[i] - x) ** 2 + (t.z[i] - z) ** 2; if (e < d) { d = e; best = i; } }
  return best;
}
