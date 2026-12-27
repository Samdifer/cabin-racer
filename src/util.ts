export const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const wrapAngle = (a: number) => a - Math.PI * 2 * Math.round(a / (Math.PI * 2));
/** The way from a rider to a place, clockwise from their nose: 0 is ahead, a quarter turn is to the right. Height does not count. */
export const bearing = (from: { x: number; z: number; yaw: number }, to: { x: number; z: number }) => wrapAngle(Math.atan2(to.x - from.x, from.z - to.z) - from.yaw);
export const damp = (rate: number, dt: number) => 1 - Math.exp(-rate * dt);
/** Trail smoothly behind something that went from `was` to `now` during this frame. Unlike `damp` it stays the same distance behind when frames are uneven, so nothing shakes. */
export const follow = (y: number, was: number, now: number, rate: number, dt: number) => { if (dt <= 0) return y; const lag = (now - was) / dt / rate; return now - lag + (y - was + lag) * Math.exp(-rate * dt); };
/** Small seeded generator, so the same world is built every time. */
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export const hash2 = (x: number, y: number) => { let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
/** Smooth value noise, 0..1. */
export function noise(x: number, y: number) {
  const i = Math.floor(x), j = Math.floor(y), u = smooth(0, 1, x - i), v = smooth(0, 1, y - j);
  return lerp(lerp(hash2(i, j), hash2(i + 1, j), u), lerp(hash2(i, j + 1), hash2(i + 1, j + 1), u), v);
}
export function clock(t: number) {
  const hundredths = Math.round(t * 100);
  return `${Math.floor(hundredths / 6000)}:${((hundredths % 6000) / 100).toFixed(2).padStart(5, "0")}`;
}
