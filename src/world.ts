import { packTrails } from "./packTrails";
import { trails } from "./trails";
import type { Homestead } from "./homestead";
import { driveways, plots, quayEast } from "./quay";
import { grade, type Roadbed } from "./grade";
import { clamp, hash2, lerp, noise, rng, smooth } from "./util";
import type { Level, Place } from "./levels";
import { carve, mesa, SITE, summitOf } from "./canyon";
import { CLEARINGS, crown, LAKE_TRAIL, overDam } from "./crest";
import { arch, GLASS, MOUTH, NUDGE, open as gap, ROOF, SHELL, shape, type Shape } from "./stunts";
import { blur, layTrack, lift, nearest, passes, STEP, TAIL, type Track } from "./track";

export const CELL = 1.6, N = 1280, HALF = 1024, EDGE = 905;
export const SNOW = 0, TRACK = 1, ICE = 2, ROAD = 3, FOREST = 4, PAD = 5, /** Blown open by a snowball. */ CRATER = 6, /** Packed by Kitty's tiller; it and the next seven say which way the ribs run. */ GROOMED = 7;
export type Surface = "track" | "snow" | "ice";
/** A piece of land: how many cells, where its corner is, and the middle of the far land round it. */
export interface Land { cell: number; cols: number; rows: number; x0: number; z0: number; cx: number; cz: number }
export const SQUARE: Land = { cell: CELL, cols: N, rows: N, x0: -HALF, z0: -HALF, cx: 0, cz: 0 };
export interface Road { name: string; line: Place[]; width?: number; kind?: "road" | "trail" | "summit" | "piste" }
interface Head { buildings?: [number,number,number,number,number,string][]; grid?: { cell?: number; treeScale?: number; delta2?: boolean; detail?: { col: number; row: number; cols: number; rows: number }; cols: number; rows: number; x0: number; z0: number; step: number; nx: number; nz: number }; lake: number; iceAt?: number; base: number; nearScale: number; farScale: number; roads: Road[]; creek: [number, number][][]; parts: Record<string, [number, number, string]> }
export interface Trees { n: number; x: Float32Array; z: Float32Array; y: Float32Array; size: Float32Array; width?: Float32Array; kind: Uint8Array; /** Lying in bits until this time, and what time it is now. */ gone: Float32Array; now: number }
export const girth = (t: Trees, k: number) => t.width ? t.width[k] : t.size[k];
export interface House { home?: Homestead; name?: string; x: number; z: number; y: number; yaw: number; roof: number; w: number; d: number }
const standardRoof = { eave: 5.8, rise: 4 };
export const roofProfile = (h: House) => h.home ?? standardRoof;
export interface World extends Land {
  level: Level; /** Highest ground a sled can reach, and the height of Steamboat Lake: 0 at the cabin, far below on the mountain levels. */ top: number; iceY: number;
  beds: Roadbed[];
  nearbyHouses: (x:number,z:number)=>readonly House[];
  h: Float32Array; kind: Uint8Array; far: Float32Array; track: Track; trees: Trees; houses: House[]; cabinY: number; roads: Head["roads"]; creek: [number, number][];
  grid: Map<number, number[]>; cut: Float32Array; wet: boolean[]; /** How far the trail leans over, sideways metres to height. */ bank: Float32Array; /** Metres from each piece of trail to another part of it that comes by, and which part. */ near: Float32Array; twin: Int32Array; cast?: Shape;
}
export const key = (x: number, z: number) => (Math.floor(x / 8) + 2048) * 4096 + Math.floor(z / 8) + 2048;
// Include the margin a pilot needs to sense a roof before flying into it.
function neighbourhood(houses: House[]) {
  const blocks = new Map<number,House[]>(), blank: House[]=[];
  for (const h of houses) {
    const r=Math.hypot(h.w,h.d)*.5+12;
    for (let i=Math.floor((h.x-r)/64);i<=Math.floor((h.x+r)/64);i++)
      for (let j=Math.floor((h.z-r)/64);j<=Math.floor((h.z+r)/64);j++) {
        const k=i*4096+j;
        if (!blocks.has(k)) blocks.set(k,[]);
        blocks.get(k)!.push(h);
      }
  }
  return (x:number,z:number) => blocks.get(Math.floor(x/64)*4096+Math.floor(z/64)) ?? blank;
}

/** Contact with the actual footprint, including the long sides of a barn. */
export function wall(h: House,x:number,z:number,r:number) {
  const c=Math.cos(h.yaw), s=Math.sin(h.yaw), dx=x-h.x, dz=z-h.z;
  const a=dx*c-dz*s, b=dx*s+dz*c, u=Math.abs(a)-h.w*.5, v=Math.abs(b)-h.d*.5;
  if (u>=r || v>=r) return;
  const side=u>v, amount=r-Math.max(u,v), dir=side ? Math.sign(a)||1 : Math.sign(b)||1;
  return {nx:(side ? c : s)*dir,nz:(side ? -s : c)*dir,amount};
}

/** Where a place is in the lists that have one entry for every cell. */
export const cellAt = (g: Land, x: number, z: number) => clamp(Math.floor((z - g.z0) / g.cell), 0, g.rows - 1) * g.cols + clamp(Math.floor((x - g.x0) / g.cell), 0, g.cols - 1);
/** Metres past the edge of the map, negative inside, and which way is out. The five tracks are round; the valley is a rectangle with round corners. */
export function edge(g: Land, x: number, z: number) {
  if (g.cols === N) { const d = Math.hypot(x, z); return { past: d - EDGE, x: x / (d || 1), z: z / (d || 1) }; }
  const R = 300, mx = (g.cols * g.cell) / 2, mz = (g.rows * g.cell) / 2, ox = x - g.x0 - mx, oz = z - g.z0 - mz, a = Math.abs(ox) - (mx - 120 - R), b = Math.abs(oz) - (mz - 120 - R), p = Math.max(a, 0), q = Math.max(b, 0), d = Math.hypot(p, q);
  return { past: d + Math.min(Math.max(a, b), 0) - R, x: (Math.sign(ox) * p) / (d || 1), z: (Math.sign(oz) * q) / (d || 1) };
}

function shapeLand(h: Float32Array, kind: Uint8Array, g: Land & Pick<World, "far">, near: Uint16Array, fine: Uint16Array | undefined, big: Head["grid"], drifts: boolean, lakeAt: (x: number, z: number, cell: number) => number, metre: (v: number) => number) {
  const { cols, rows, cell, x0, z0 } = g, patch = big?.detail, wide = big?.nx ?? 1024, deep = big?.nz ?? 1024, inner = big ? 90 : -930;
  const mid = (i: number, from: number) => (i + 0.5) * cell + from;
  const survey = (m: number, from: number, n: number) => clamp(big ? (m - from) / big.step : m / 2 + 511.5, 0, n - 1.01);
  const margin = (m: number, from: number, n: number) => big ? Math.min(m - from, n * cell + from - m) : -Math.abs(m);
  const xs = Float64Array.from({ length: cols }, (_, i) => mid(i, x0)), us = xs.map(x => survey(x, x0, wide)), margins = xs.map(x => margin(x, x0, cols));
  for (let j = 0, o = 0; j < rows; j++) {
    const z = mid(j, z0), v = survey(z, z0, deep), row = (v | 0) * wide, b = v - (v | 0), side = margin(z, z0, rows);
    const p = patch ? j - patch.row : -1, detailed = patch && p >= 0 && p < patch.rows, from = detailed ? patch.col : cols, to = detailed ? from + patch.cols : cols, first = detailed ? p * patch.cols - from : 0;
    for (let i = 0; i < cols; i++, o++) {
      const x = xs[i]; let y = 0;
      if (lakeAt(x, z, o)) kind[o] = ICE;
      else {
        if (fine && i >= from && i < to) y = metre(fine[first + i]);
        else { const u = us[i], a = u - (u | 0), q = row + (u | 0); y = metre(lerp(lerp(near[q], near[q + 1], a), lerp(near[q + wide], near[q + wide + 1], a), b)); }
        if (drifts) {
          y = big && y < -4 ? lerp(y, 0.5, smooth(-12, -4, y)) : Math.max(y, 0.5);  // below the dam the valley drops away under the lake
          y += (noise(x / 26, z / 26) - 0.5) * 2.2 * smooth(0.5, 6, y) + (noise(x / 9 + 50, z / 9) - 0.5) * 0.7 * smooth(0.5, 4, y);  // wind drifts
        }
      }
      const m = Math.min(margins[i], side);
      if (m < inner) y = lerp(y, farHeight(g, x, z), big ? 1 - smooth(9, 90, m) : smooth(930, 1015, -m));
      h[o] = y;
    }
  }
}

/** Read the baked survey and build the playable land: exaggerated relief, the carved trail, roads, yards and trees. */
export function buildWorld(raw: ArrayBuffer, L: Level): World {
  const len = new DataView(raw).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(raw, 4, len))) as Head, base = 4 + len;
  if (L.route) {
    for (const r of head.roads) {
      if (r.name === LAKE_TRAIL) r.line = overDam(r.line);
      if (r.name === "The Quay") for (const [x, n] of quayEast) r.line.push([x, n]);
    }
    for (const drive of driveways) head.roads.push({ name: "", line: drive.map(([x, n]) => [x, n]), width: 4.2, kind: "road" });
  }
  const part = (k: string) => head.parts[k];
  const u16 = (k: string) => new Uint16Array(raw, base + part(k)[0], part(k)[1]);
  const big = head.grid, cell = big?.cell ?? CELL, unit = big?.treeScale ?? 8;
  const G: Land = big ? { cell, cols: big.cols, rows: big.rows, x0: big.x0, z0: big.z0,
    cx: big.x0 + big.cols*cell/2, cz: big.z0 + big.rows*cell/2 } : SQUARE, {cols,rows} = G;
  const near = big ? unpacked(new Uint8Array(raw, base + part("near")[0], part("near")[1]), big.nx, big.delta2) : u16("near"), farRaw = big ? unpacked(new Uint8Array(raw, base + part("far")[0], part("far")[1]), 512) : u16("far"), lakeBits = new Uint8Array(raw, base + part("lake")[0], part("lake")[1]);
  const metre = (v: number, s: number) => (v / s + head.base - head.lake) * L.exag, iceY = ((head.iceAt ?? head.lake) - head.lake) * L.exag;
  const far = Float32Array.from(farRaw, v => { const y = metre(v, head.farScale); return Math.abs(y - iceY) < 1 ? iceY : y; });
  const lakeAt = (x: number, z: number, cell?: number) => { if (big) { const b = cell ?? cellAt(G, x, z); return (lakeBits[b >> 3] >> (7 - (b & 7))) & 1; } const i = clamp(Math.round((x + 1023) / 2), 0, 1023), j = clamp(Math.round((z + 1023) / 2), 0, 1023), b = j * 1024 + i; return (lakeBits[b >> 3] >> (7 - (b & 7))) & 1; };
  const patch = big?.detail, fine = patch && unpacked(new Uint8Array(raw, base + part("detail")[0], part("detail")[1]), patch.cols, true);
  const h = new Float32Array(cols * rows), kind = new Uint8Array(cols * rows);
  const px = (i: number) => (i + 0.5) * cell + G.x0, pz = (j: number) => (j + 0.5) * cell + G.z0, ci = (x: number) => clamp(Math.floor((x - G.x0) / cell), 0, cols - 1), cj = (z: number) => clamp(Math.floor((z - G.z0) / cell), 0, rows - 1);
  shapeLand(h, kind, { ...G, far }, near, fine, big, !L.route, lakeAt, v => metre(v, head.nearScale));
  if (L.id === "canyon") for (let j = cj(-4800); j <= cj(-3440); j++) for (let i = ci(-430); i <= ci(3900); i++) h[j * cols + i] = mesa(px(i), -pz(j), h[j * cols + i]);
  const flat = (cx: number, cz: number, r: number, fade: number) => {
    const y = sample(h, G, cx, cz), R = r + fade;
    for (let j = cj(cz - R); j <= cj(cz + R); j++) for (let i = ci(cx - R); i <= ci(cx + R); i++) {
      const o = j * cols + i, d = Math.hypot(px(i) - cx, pz(j) - cz), k = 1 - smooth(r, R, d); if (k > 0) h[o] = lerp(h[o], y, k); if (d < r) kind[o] = PAD;
    }
    return y;
  };
  if (!L.route) for (const r of head.roads) for (let k = 1; k < r.line.length; k++) {
    const [ax, ay] = r.line[k - 1], [bx, by] = r.line[k], L = Math.hypot(bx - ax, by - ay), steps = Math.ceil(L / 1.2);
    for (let s = 0; s <= steps; s++) {
      const x = lerp(ax, bx, s / steps), z = -lerp(ay, by, s / steps); if (!big && (Math.abs(x) > 1010 || Math.abs(z) > 1010)) continue;
      for (let j = cj(z - 3.4); j <= cj(z + 3.4); j++) for (let i = ci(x - 3.4); i <= ci(x + 3.4); i++) if (Math.hypot(px(i) - x, pz(j) - z) < 3.6 && kind[j * cols + i] === SNOW) kind[j * cols + i] = ROAD;
    }
  }
  const cabinY = flat(0, 0, 14, 12); for (const [x, north, r, fade = 14] of L.yards ?? []) flat(x, -north, r, fade);
  const houses = L.roofs.map(([x, n, deg, roof], i): House => {
    const house: House = { x, z: -n, y: flat(x, -n, 9, 9), yaw: (deg * Math.PI) / 180, roof, w: 11.2 + (i % 3) * 1.6, d: 8 + (i % 2) * 1.6 };
    if (L.id === "quay" || L.id === "creek") {
      const match = plots.find(([east, north]) => Math.hypot(x - east, n - north) < 8);
      if (match) {
        const [, , , , , color, kind, eave, rise] = match;
        house.roof = color;
        house.home = { kind, eave, rise: Math.min(rise, house.d * 0.46) };
      }
    }
    return house;
  });

  for (const [x,n,deg,width,depth,name] of head.buildings ?? []) {
    const y = flat(x,-n,Math.min(11,Math.hypot(width,depth)*.48),6);
    const roof = [0x633628,0x536071,0x40645a,0x873527,0x383e44][houses.length%5];
    houses.push({x,z:-n,y,yaw:deg*Math.PI/180,w:width,d:depth,name,roof});
  }
  for (const [x, north] of L.tents ?? []) flat(x, -north, 7, 7);

  const track = layTrack(L), T = track, n = T.n;
  const { near: beside, twin } = passes(T, big && !L.route ? 110 : 0);
  const cut = new Float32Array(n), bank = new Float32Array(n);
  const wetTrack = Array.from(T.x, (x, i) => lakeAt(x, T.z[i]));
  let near2: Float32Array | undefined, cast: Shape | undefined, before: Float32Array | undefined;
  if (L.route) crown(G, h, kind, ICE);
  const beds = L.route ? grade(head.roads,G,h,kind,(x,z)=>sample(h,G,x,z),ROAD) : [];
  if (L.route) packTrails(G, kind, trails, SNOW, ROAD);
  if (L.route) {
    for (const [x, north, degrees, w, d, roof, style, eave, rise, yard] of plots) {
      const z = -north, yaw = degrees * Math.PI / 180, y = yard ? sample(h, G, yard[0], -yard[1]) : sample(h, G, x, z);
      const c = Math.cos(yaw), s = Math.sin(yaw), reach = Math.hypot(w, d) / 2 + 13;
      for (let j = cj(z - reach); j <= cj(z + reach); j++) for (let i = ci(x - reach); i <= ci(x + reach); i++) {
        const o = j * cols + i, surface = kind[o] & 127;
        if (surface === ICE || surface === ROAD || surface === PAD) continue;
        const dx = px(i) - x, dz = pz(j) - z;
        const outside = Math.max(Math.abs(dx * c - dz * s) - w / 2, Math.abs(dx * s + dz * c) - d / 2);
        if (outside >= 9) continue;
        h[o] = lerp(y, h[o], smooth(3.6, 9, outside));
        if (outside < 3.6) kind[o] = PAD;
      }
      houses.push({ x, z, y, yaw, w, d, roof, home: { kind: style, eave, rise } });
    }
    // The approach beside the garage shares the elevation of the bottom riser.
    for (let j=cj(-40);j<=cj(40);j++) for (let i=ci(-40);i<=ci(40);i++) {
      const d=Math.hypot(px(i),pz(j)), o=j*cols+i;
      h[o]=lerp(cabinY,h[o],smooth(22,40,d));
    }
    for (let i=0;i<n;i++) T.y[i] = sample(h,G,T.x[i],T.z[i]);
    for (const house of houses) house.y=sample(h,G,house.x,house.z);
  } else {
    const meet = Float32Array.from(beside, d => 1 - smooth(22,75,d));
    for (let i = 0; i < n; i++) {
      const x = T.x[i], north = -T.z[i], wet = lakeAt(x, -north);
      for (const [e, m, far, full, deep] of L.cuts) cut[i] = Math.max(cut[i], deep * smooth(far, full, Math.hypot(x - e, north - m)));
      T.half[i] = wet ? 14 : lerp(11, 8.6, cut[i]);
      let low = 1e9; for (let k = -6; k <= 6; k += 3) low = Math.min(low, sample(h, G, x + T.tz[i] * k, T.z[i] - T.tx[i] * k));
      T.y[i] = wet ? 0 : low;
    }
    for (let i = 0; i < n; i++) cut[i] *= smooth(30, 110, beside[i]);  // no walls where another part of the trail comes by
    blur(cut, 20); blur(T.half, 18);
    for (let k = 0; k < 3; k++) blur(T.y, 16);
    for (let i = 0; i < n; i++) T.y[i] -= cut[i] * 15;
    for (let k = 0; k < 2; k++) blur(T.y, 12);
    for (let i = 0; i < n; i++) T.y[i] = wetTrack[i] ? 0 : big ? T.y[i] : Math.max(0, T.y[i]);
    blur(T.y, 5);
    for (let k = 0; big && k < 60; k++) { const y = T.y.slice(); for (let i = 0; i < n; i++) if (meet[i] > 0) T.y[i] = lerp(y[i], (y[i] + y[twin[i]]) / 2, meet[i]); if (k < 57) blur(T.y, 4); }  // where two parts meet they are level with each other
    bank.set(Float32Array.from(T.curve, (c, i) => (wetTrack[i] ? 0 : clamp(c * 14, -0.16, 0.16) * (1 - meet[i]))));
    L.jumps.forEach((J, k) => { for (let s = -Math.ceil(J.run / STEP); s <= TAIL / STEP; s++) T.y[(T.jumps[k] + s + n) % n] += lift(J, s * STEP); });
    cast = shape(L.id, T);
    near2 = new Float32Array(cols * rows).fill(1e9);
    const raw0 = before = h.slice(), REACH = 46;
    for (let i = 0; i < n; i++) {
      if (cast?.rush?.parted[i]) continue;
      const cx = T.x[i], cz = T.z[i], a = ci(cx - REACH), b = ci(cx + REACH), c = cj(cz - REACH), d = cj(cz + REACH), wall = cut[i], half = T.half[i];
      const nx = (i + 1) % n, slope = Math.abs(T.y[nx] - T.y[i]) > 1 ? 0 : (T.y[nx] - T.y[i]) / STEP;
      for (let j = c; j <= d; j++) for (let q = a; q <= b; q++) {
        const dx = px(q) - cx, dz = pz(j) - cz, e = dx * dx + dz * dz, o = j * cols + q; if (e >= near2[o] || e > REACH * REACH) continue; near2[o] = e;
        const dist = Math.sqrt(e), along = dx * T.tx[i] + dz * T.tz[i], side = -dx * T.tz[i] + dz * T.tx[i];
        const on = T.y[i] + clamp(along, -STEP, STEP) * slope - clamp(side, -half - 2, half + 2) * bank[i];
        const land = raw0[o], fade = cast?.fade[i] ?? lerp(24, 7, wall), shelf = cast?.shelf[i] ?? half + 1.5, k = smooth(shelf, shelf + fade, dist);
        const lip = wall * 5 * smooth(half + 5, half + 11, dist) * (1 - smooth(half + 14, REACH - 6, dist));
        h[o] = kind[o] === ICE && k > 0 && T.y[i] < 0.4 ? lerp(on, 0, k) : lerp(on, land + lip, k);
      }
    }
    for (let i = 0; i < n; i++) for (let j = cj(T.z[i] - 20); j <= cj(T.z[i] + 20); j++) for (let q = ci(T.x[i] - 20); q <= ci(T.x[i] + 20); q++) if (near2[j * cols + q] < (T.half[i] + 0.9) ** 2 && (px(q) - T.x[i]) ** 2 + (pz(j) - T.z[i]) ** 2 < (T.half[i] + 0.9) ** 2) kind[j * cols + q] = wetTrack[i] ? 128 + ICE : 128 + TRACK;
    for (let i = 0; i < n; i++) if (gap(cast, i)) for (let j = cj(T.z[i] - 20); j <= cj(T.z[i] + 20); j++) for (let q = ci(T.x[i] - 20); q <= ci(T.x[i] + 20); q++) {
      const dx = px(q) - T.x[i], dz = pz(j) - T.z[i]; if (Math.abs(dx * T.tx[i] + dz * T.tz[i]) <= STEP * 0.51 && Math.abs(dz * T.tx[i] - dx * T.tz[i]) < T.half[i] + 2) kind[j * cols + q] &= 127;
    }
  }

  for (const J of L.hills) { const a = (J.face * Math.PI) / 180, fx = Math.sin(a), fz = -Math.cos(a), [x, north] = J.at, R = TAIL + 8; for (let j = cj(-north - R); j <= cj(R - north); j++) for (let i = ci(x - R); i <= ci(x + R); i++) {
    const dx = px(i) - x, dz = pz(j) + north, side = Math.abs(dz * fx - dx * fz), up = lift(J, dx * fx + dz * fz); if (up <= 0 || side > RAMP + 4) continue; h[j * cols + i] += up * (1 - smooth(RAMP, RAMP + 4, side)); if (side < RAMP) kind[j * cols + i] = PAD; } }

  // Trees: real crown positions, minus the trail, roads and yards.
  const tp = new Int16Array(raw, base + part("treePos")[0], part("treePos")[1]), tk = new Uint8Array(raw, base + part("treeKind")[0], part("treeKind")[1]), ts = new Uint8Array(raw, base + part("treeSize")[0], part("treeSize")[1]), tw = part("treeWidth") && new Uint8Array(raw, base + part("treeWidth")[0], part("treeWidth")[1]);
  const keep: number[] = [], R = rng(7), open = openings(L, T), bare = L.route ? null : new Uint8Array(cols * rows), treeX = (i: number) => (big ? tp[2 * i] / unit + G.cx : tp[2 * i] / 16), treeZ = (i: number) => (big ? G.cz - tp[2 * i + 1] / unit : -tp[2 * i + 1] / 16);
  if (bare) for (let i = 0; i < n; i++) { const c = T.curve[i], out = smooth(0.004, 0.012, Math.abs(c)); if (!out) continue;  // room to run wide on the outside of a bend
    for (let s = 0; s < 20 * out; s += 1.5) { const off = -Math.sign(c) * (T.half[i] + 6 + s); bare[cellAt(G, T.x[i] - T.tz[i] * off, T.z[i] + T.tx[i] * off)] = 1; } }
  if (cast?.rush && before && bare) for (let j = cj(SITE.z[0]); j <= cj(SITE.z[1]); j++) for (let q = ci(SITE.x[0]); q <= ci(SITE.x[1]); q++) {
    const o = j * cols + q, { y, trail, bare: clear } = carve(cast.rush, px(q), pz(j), before[o], h[o]);
    h[o] = y; if (trail) kind[o] = 128 + TRACK; else if (clear) kind[o] = SNOW; if (clear) bare[o] = 1;
  }
  for (let i = 0; i < tk.length; i++) {
    const x = treeX(i), z = treeZ(i), o = cellAt(G, x, z), k = kind[o] & 127, pick = R();
    if (k === ICE || k === ROAD || k === PAD || k === TRACK || (!big && Math.hypot(x, z) > 1010) || Math.hypot(x, z) < 26 || Math.hypot(x - PLATE.x + 4, z - PLATE.z - 7) < 13) continue;
    if ((near2 && near2[o] < 17*17) || bare?.[o] || open.some(c => fromLine(c, x, z) < c.r)) continue;
    if (!big && Math.hypot(x, z) > EDGE + 40 && pick < 0.45) continue;
    if (tw && !(ts[i] && tw[i])) continue;
    keep.push(i);
  }
  // The Quay, from aerial canopy centres. Leave a clear approach to the garage, front steps and driveway.
  const yard = L.route ? [[-2,14],[-24,16],[-26,1],[-26,-4],[-57,17],[-49,27],[-73,12],[-88,16],[-96,10],
    [33,-7],[55,-20],[18,-24],[72,0],[-10,-34],[-7,-43],[-35,-46],[-63,-46],[-86,-34],[-48,-31],[-48,-68],[-36,-67]] : [];
  const count = keep.length + 1 + yard.length;
  const trees: Trees = { n: count, x: new Float32Array(count), z: new Float32Array(count), y: new Float32Array(count), size: new Float32Array(count), width: tw && new Float32Array(count), kind: new Uint8Array(count), gone: new Float32Array(count), now: 0 }, grid = new Map<number, number[]>();
  function plant(k: number, x: number, z: number, species: number, size: number, width = size) {
    trees.x[k] = x; trees.z[k] = z; trees.y[k] = sample(h, G, x, z) - 0.3; trees.kind[k] = species;
    trees.size[k] = size; if (trees.width) trees.width[k] = width; const c = key(x, z); const l = grid.get(c); if (l) l.push(k); else grid.set(c, [k]);
    const a = ci(x), b = cj(z); for (let j = b - 1; j <= b + 1; j++) for (let q = a - 1; q <= a + 1; q++) { const o = clamp(j, 0, rows - 1) * cols + clamp(q, 0, cols - 1); if (kind[o] === SNOW) kind[o] = FOREST; }
  }
  keep.forEach((i, k) => tw
    ? plant(k, treeX(i), treeZ(i), tk[i], ts[i] / 8 / (tk[i] ? 8.5 : 12), tw[i] / 128)
    : plant(k, treeX(i), treeZ(i), tk[i], 0.75 + (ts[i] / 255) * 0.5 + hash2(i, 3) * 0.45));
  // The garage faces west. Its right side as you approach is the south corner.
  plant(keep.length, -12.8, 10.8, 1, 2.15);
  yard.forEach(([x,n],k)=>plant(keep.length+1+k,x,-n,k%4===2||k===0?1:0,k===0?.8:1+hash2(k,83)*.58));
  let top = 0; for (let o = 0; o < h.length; o++) if (h[o] > top) top = h[o];
  return { ...G, level: L, beds, nearbyHouses:neighbourhood(houses), bank, near: beside, twin, top, iceY, h, kind, far, track, trees, houses, cabinY, roads: head.roads, creek: head.creek.flat(), grid, cut, wet: wetTrack.map(Boolean), cast };
}
function nearestInTube(t: Track, x: number, z: number, a: number, b: number) {
  const stride = 8, off = (i: number) => (x - t.x[i]) ** 2 + (z - t.z[i]) ** 2;
  let i = (a + b) >> 1;
  if (off(i) > ((b - i + stride) * STEP + ROOF.wide) ** 2) return -1;
  i = a;
  for (let k = a + stride; k < b + stride; k += stride) if (off(Math.min(k, b)) < off(i)) i = Math.min(k, b);
  if (off(i) > (SHELL.wide + stride * STEP) ** 2) return -1;
  for (let k = Math.max(a, i - stride), end = Math.min(b, i + stride); k <= end; k++) if (off(k) < off(i)) i = k;
  return i;
}
/** Is somebody at height `y` on the frozen lake over a tunnel, or in the air above it? */
export function onRoof(w: World, x: number, z: number, y = 0) {
  const t = w.track;
  return y > ROOF.low && !!w.cast?.tubes.some(([a, b]) => {
    const i = nearestInTube(t, x, z, a, b); if (i < 0) return false;
    const dx = x - t.x[i], dz = z - t.z[i], along = dx * t.tx[i] + dz * t.tz[i];
    return y > Math.min(-1, t.y[i] + GLASS.high) && Math.abs(dz * t.tx[i] - dx * t.tz[i]) <= ROOF.wide && (i > a || along >= -ROOF.past) && (i < b || along <= ROOF.past);
  });
}
/** Keep a point that is in one of the tunnels under the ice inside its glass. False when it is in none. */
export function indoors(w: World, at: { x: number; y: number; z: number }) {
  const t = w.track;
  for (const [a, b] of w.cast?.tubes ?? []) {
    const i = nearestInTube(t, at.x, at.z, a, b);
    if (i < 0) continue;
    const dx = at.x - t.x[i], dz = at.z - t.z[i], along = dx * t.tx[i] + dz * t.tz[i], side = dz * t.tx[i] - dx * t.tz[i];
    if ((i === a && along < -MOUTH.clear) || (i === b && along > MOUTH.clear) || Math.abs(side) > SHELL.wide) continue;
    const safe = clamp(side, 2 - GLASS.wide, GLASS.wide - 2), floor = lerp(t.y[i], t.y[i + Math.sign(along)], Math.min(1, Math.abs(along) / STEP));
    at.x -= t.tz[i] * (safe - side); at.z += t.tx[i] * (safe - side); at.y = Math.min(at.y, floor + arch(GLASS, safe) - 0.7); return true;
  }
  return false;
}
/** Where riders are built, on the lawn in front of the cabin. The camera stands to the south-west of it, so no trees there. */
export const PLATE = { x: -24, z: 4 };
function unpacked(b: Uint8Array, wide: number, delta2 = false) {
  const n = b.length / 2, a = new Uint16Array(n);
  if (delta2) {
    for (let row = 0; row < n; row += wide) {
      let diff = 0;
      for (let i = row; i < row + wide; i++) {
        const v = b[i] | (b[i + n] << 8);
        diff += (v >>> 1) ^ -(v & 1);
        a[i] = diff + (row ? a[i - wide] : 0);
      }
    }
  } else {
    for (let i = 0; i < n; i++) a[i] = (i === 0 ? 0 : i % wide ? a[i - 1] : a[i - wide]) + b[i] + (b[n + i] << 8);
  }
  return a;
}
/** Half the width of a jump out in the snow. */
export const RAMP = 5.5;

export interface Line { a: Place; b: Place; r: number }                      // x and z here, not north
export const fromLine = ({ a, b }: Line, x: number, z: number) => { const dx = b[0] - a[0], dz = b[1] - a[1], k = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1), 0, 1); return Math.hypot(x - a[0] - dx * k, z - a[1] - dz * k); };
/** Ground kept free of trees: game trails, grazing meadows, jumps and ski runs. */
export function openings(L: Level, t: Track): Line[] {
  const yards = [...(L.tents ?? []).map(([x, n]) => [x, n, 9]), ...(L.calves ?? []).map(([, x, n]) => [x, n, 5])].map(([x, n, r]): Line => ({ a: [x, -n], b: [x, -n], r }));
  for (const { at: [x, n], face } of L.hills) { const a = (face * Math.PI) / 180, p = (s: number): Place => [x + Math.sin(a) * s, -n - Math.cos(a) * s]; yards.push({ a: p(-60), b: p(120), r: 12 }); }  // the run-up and the landing of a jump
  if (L.route) yards.push(...CLEARINGS.map(([[x, n], [u, m], r]): Line => ({ a: [x, -n], b: [u, -m], r })));
  if (L.slide) { const i = nearest(t, L.slide[0], -L.slide[1]), side = (s: number): Place => [t.x[i] - t.tz[i] * s, t.z[i] + t.tx[i] * s]; yards.push({ a: side(-150), b: side(30), r: 56 }); }  // nothing grows where avalanches run
  return yards.concat(L.animals.flatMap((a): Line[] => {
    if (a.kind === "skiers") return a.run.slice(1).map((p, i) => ({ a: [a.run[i][0], -a.run[i][1]], b: [p[0], -p[1]], r: 13 }));
    const at: Place = [a.at[0], -a.at[1]]; if (a.kind === "antelope") return [{ a: at, b: at, r: 32 }];
    const i = nearest(t, ...at), w = t.half[i] + a.reach, side = (s: number): Place => [t.x[i] - t.tz[i] * s, t.z[i] + t.tx[i] * s]; return [{ a: side(-w), b: side(w), r: 6 }];
  }));
}

function sample(h: Float32Array, g: Land, x: number, z: number) {
  const u = clamp((x - g.x0) / g.cell - 0.5, 0, g.cols - 1.001), v = clamp((z - g.z0) / g.cell - 0.5, 0, g.rows - 1.001), i = u | 0, j = v | 0, a = u - i, b = v - j, o = j * g.cols + i, p = o + g.cols;
  return (h[o] * (1 - a) + h[o + 1] * a) * (1 - b) + (h[p] * (1 - a) + h[p + 1] * a) * b;
}
export const FAR_STEP = 48.05;
export function farHeight({ far: f, cx, cz }: Pick<World, "far" | "cx" | "cz">, x: number, z: number) {
  const u = clamp((x - cx) / FAR_STEP + 255.5, 0, 510.99), v = clamp((z - cz) / FAR_STEP + 255.5, 0, 510.99), i = u | 0, j = v | 0, a = u - i, b = v - j, o = j * 512 + i;
  return lerp(lerp(f[o], f[o + 1], a), lerp(f[o + 512], f[o + 513], a), b);
}
export const height = (w: World, x: number, z: number) => sample(w.h, w, x, z);
/** What carries somebody at height `y`: the land, the rock over the canyon tunnels, or the ice over a tunnel for those on top of it. Who hits the edge of that ice just under the top is brought up onto it. */
export function ground(w: World, x: number, z: number, y: number) { const h = height(w, x, z); if (w.cast?.rush) return Math.max(h, summitOf(x, z, y) ?? h); return h < 0 && onRoof(w, x, z, y) ? Math.min(0, y + NUDGE) : h; }
export const kindAt = (w: World, x: number, z: number) => w.kind[cellAt(w, x, z)] & 127;
