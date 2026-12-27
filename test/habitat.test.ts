import { expect, test } from "bun:test";
import { gunzipSync } from "bun";
import type { InstancedMesh } from "three";
import { Vector3 } from "three";
import { Birds, DISTRICT, KINDS } from "../src/birds";
import { BREEDS, Herds, VIEW, wildHorse } from "../src/herds";
import type { Level } from "../src/levels";
import { Chairlifts } from "../src/chairlift";
import { outing } from "../src/outing";
import { realistic } from "../src/real";
import { park } from "../src/park";
import { isStunt } from "../src/stunts";
import { MAPS } from "../src/valley";
import { buildWorld, edge, FOREST, height, key as gridKey, kindAt, N, SNOW, type World } from "../src/world";

const load = async (l: Level) => { const g = gunzipSync(new Uint8Array(await Bun.file(`${import.meta.dir}/../${l.survey === "real" ? "src" : "assets"}/${l.survey}.bin`).arrayBuffer())); return buildWorld(g.buffer.slice(g.byteOffset, g.byteOffset + g.byteLength) as ArrayBuffer, l); };
const built = (w: World) => { const was = Object.getOwnPropertyDescriptor(globalThis, "document"); Object.defineProperty(globalThis, "document", { configurable: true, value: { createElement: () => ({ getContext: () => null }) } }); try { return [...park(w).solids, ...(w.level.route ? new Chairlifts(w).solids : [])]; } finally { if (was) Object.defineProperty(globalThis, "document", was); else Reflect.deleteProperty(globalThis, "document"); } };
const maps = await Promise.all(MAPS.filter(l => !isStunt(l.id)).map(async l => { const w = await load(l), kept = [...Object.values(outing(w)), ...built(w)]; return { id: l.id, w, kept, birds: new Birds(w), herds: new Herds(w, kept) }; }));
const districts = (w: World, b: Birds) => { const out = []; for (let i = Math.floor(w.x0 / DISTRICT); i * DISTRICT < w.x0 + w.cols * w.cell; i++) for (let j = Math.floor(w.z0 / DISTRICT); j * DISTRICT < w.z0 + w.rows * w.cell; j++) out.push(...b.district(i, j)); return out; };
const spot = (b: { x: number; z: number; round?: { x: number; z: number } }) => b.round ?? b, rider = (w: World, x: number, z: number, vx = 0) => ({ x, z, y: height(w, x, z), vx, vz: 0 });
const trail = (w: World, x: number, z: number) => { const t = w.track; let d = 1e9; for (let i = 0; i < t.n; i += 3) d = Math.min(d, Math.hypot(t.x[i] - x, t.z[i] - z) - t.half[i]); return d; };
const at = (id: string) => { const m = maps.find(m => m.id === id); if (!m) throw new Error(id); return m; };

test("there are seven maps to fill", () => { expect(maps.map(m => m.id).sort()).toEqual(["creek", "park", "quay", "real", "sand", "timber", "valley"]); });
test("birds live in at least five of every six wooded squares, and beside most of the trail", () => {
  for (const { id, w, birds } of maps.filter(m => m.id !== "real")) { // Realistic has a fixed roster: see roster.test.ts
    birds.reset(7); const C = 250, cell = (p: { x: number; z: number }) => `${Math.floor(p.x / C)},${Math.floor(p.z / C)}`, trees = new Map<string, number>(), t = w.trees; for (let i = 0; i < t.n; i++) if (t.size[i] > 0) { const c = cell({ x: t.x[i], z: t.z[i] }); trees.set(c, (trees.get(c) ?? 0) + 1); }
    const wooded = [...trees].filter(([, n]) => n >= 20).map(([c]) => c), far = districts(w, birds), all = [...birds.all, ...far].map(spot), cover = (list: { x: number; z: number }[]) => { const c = new Set(list.map(cell)); return wooded.filter(k => c.has(k)).length / wooded.length; };
    expect(birds.all.length, id).toBe(30); expect(cover(birds.all.map(spot)), id).toBeLessThan(0.4); expect(cover(all), id).toBeGreaterThan(5 / 6);
    let near = 0, posts = 0; for (let i = 0; i < w.track.n; i += 25) { posts++; if (all.some(b => Math.hypot(b.x - w.track.x[i], b.z - w.track.z[i]) < 125)) near++; } expect(near / posts, id).toBeGreaterThan(0.75);
    const out = far.filter(b => Math.hypot(spot(b).x, spot(b).z) > (w.cols === N ? 450 : 1000)); expect(new Set(out.map(b => b.kind)).size, id).toBe(KINDS.length);
    const trunks = far.filter(b => b.tree >= 0).map(b => b.tree); expect(new Set([...trunks, ...birds.all.filter(b => b.tree >= 0).map(b => b.tree)]).size, id).toBe(trunks.length + birds.all.filter(b => b.tree >= 0).length);
    for (const b of far) { expect(edge(w, spot(b).x, spot(b).z).past, id).toBeLessThan(0); if (b.tree >= 0) expect(!!t.kind[b.tree], id).toBe(!!KINDS[b.kind].aspen); }
  }
});
test("the same seed has the same birds and herds, whichever way you go round", () => {
  const { w, birds, herds } = at("quay"), say = (l: { kind: number | string; x: number; z: number }[]) => l.map(b => `${b.kind} ${b.x.toFixed(2)} ${b.z.toFixed(2)}`).sort();
  birds.reset(7); const one = say(districts(w, birds)); birds.reset(8); expect(say(districts(w, birds))).not.toEqual(one); birds.reset(7); for (let i = 4; i >= -5; i--) for (let j = 4; j >= -5; j--) birds.district(i, j); expect(say(districts(w, birds))).toEqual(one);
  herds.reset(7); const h = say(herds.all); herds.reset(8); expect(say(herds.all)).not.toEqual(h); herds.reset(7); expect(say(herds.all)).toEqual(h);
});
test("a bird on the wing starts a new ride at its own height, not the last one's", () => {
  for (const { id, w, birds } of maps.filter(m => m.id !== "real")) { const first = (seed: number) => { birds.reset(seed); birds.update(1 / 60, 1, [rider(w, 0, 0)]); return birds.all.filter(b => b.round).map(b => b.y); }; first(27); const a = first(51), b = first(51); expect(a.length, id).toBeGreaterThan(0); a.forEach((y, i) => expect(y, id).toBeCloseTo(b[i], 6)); birds.all.filter(q => q.round).forEach(q => expect(Math.abs(q.y - height(w, q.x, q.z) - (q.round?.y ?? 0)), id).toBeLessThan(8)); }
});
test("birds near either rider are drawn, can be seen in the glasses and marked, and stay within bounds", () => {
  for (const { id, w, birds } of maps) {
    birds.reset(3); const t = w.track, eyes = [rider(w, t.x[0], t.z[0]), rider(w, t.x[t.n >> 1], t.z[t.n >> 1])]; birds.update(1 / 60, 1, eyes); expect(birds.close.length, id).toBeGreaterThan(0); expect(birds.close.length, id).toBeLessThan(400);
    for (const m of birds.group.children as InstancedMesh[]) if (m.isInstancedMesh) expect(m.count).toBeLessThanOrEqual(96); const b = birds.close.find(b => b.tree >= 0 && !birds.all.some(o => Math.hypot(o.x - b.x, o.z - b.z) < 90)); if (!b) continue;
    const eye = new Vector3(b.x + 12, b.y + 3, b.z), got = birds.aim(eye, new Vector3(b.x, b.y + 0.5, b.z).sub(eye).normalize()); expect(got?.kind, id).toBe(b.kind); expect(birds.holds(b.tree)).toBe(true); expect(birds.mark(0, b)).toBe(true); expect(birds.mark(1, b)).toBe(true); expect(birds.mark(0, b)).toBe(false);
  }
});
test("a bird whose tree is ridden down moves to another", () => {
  const { w, birds } = at("quay"); birds.reset(3); const eyes = [rider(w, 300, 300)]; birds.update(1 / 60, 1, eyes); const b = birds.close.find(b => b.tree >= 0 && !KINDS[b.kind].aspen); if (!b) throw new Error("no bird"); const was = b.tree; w.trees.gone[was] = 1; birds.update(1 / 60, 1, eyes); w.trees.gone[was] = 0; expect(b.tree).not.toBe(was); expect(Math.hypot(w.trees.x[was] - b.x, w.trees.z[was] - b.z)).toBeLessThan(121);
});
test("the outer birds are quiet company", () => {
  const { w, birds } = at("valley"), t = w.track; birds.reset(5); let calls = 0, s = 0; for (let k = 0; k < 6000; k++) { s = (s + 1 / 3) % t.n; birds.update(1 / 60, k / 60, [0, t.n / 2].map(o => { const i = Math.floor(s + o) % t.n; return rider(w, t.x[i], t.z[i], 35); })); calls += birds.calls.splice(0).filter(c => !birds.all.some(b => b === c.bird)).length; } expect(calls).toBeLessThanOrEqual(9);
});
test("every map has all four breeds of wild horse, moose, bears and pronghorn, all over it", () => {
  for (const { id, w, herds } of maps) for (const seed of [1, 7, 42, 287]) {
    herds.reset(seed); const why = `${id} ${seed}`, kinds = new Set(herds.all.map(h => h.kind)); for (const k of [...BREEDS, "moose", "bear", "antelope"] as const) expect(kinds.has(k), `${why} ${k}`).toBe(true); expect(herds.all.filter(h => BREEDS.some(b => b === h.kind)).length, why).toBeGreaterThanOrEqual(4);
    if (id !== "real") for (const s of herds.sites.filter((_, i) => i % 7 === 0)) expect(Math.min(...herds.all.map(h => Math.hypot(h.home.x - s.x, h.home.z - s.z))), why).toBeLessThan(herds.apart); const near = herds.all.filter(h => BREEDS.some(b => b === h.kind)).map(h => Math.hypot(h.x, h.z)); expect(Math.min(...near), why).toBeLessThan(700);
    for (const h of herds.all) { expect(herds.open(h.x, h.z), why).toBe(true); expect(Math.hypot(h.x, h.z), why).toBeGreaterThan(130); } if (w.cols !== N) expect(Math.max(...herds.all.map(h => Math.hypot(h.x, h.z))), why).toBeGreaterThan(2000);
  }
});
test("no seed leaves an animal out, not even 287 on wooded Timber", () => {
  for (const { id, w, herds } of maps) for (let seed = w.cols === N ? 0 : 280; seed < 300; seed++) { herds.reset(seed); expect(new Set(herds.all.map(h => h.kind)).size, `${id} ${seed}`).toBe(7); }
});
test("herds stay on dry ground, off the trail and away from buildings and lifts, even when chased", () => {
  for (const { id, w, herds, kept } of maps) {
    herds.reset(7); for (const h of herds.all.slice(0, 14)) { let tight = 0, n = 0; for (let k = 0; k < 1500; k++) { herds.update(1 / 30, [rider(w, h.x + (k % 600 > 450 ? 40 : 200), h.z, 20)]); if (k % 50) continue; for (const a of h.all ?? []) {
      const kind = kindAt(w, a.x, a.z), why = `${id} ${h.kind} ${a.x.toFixed(0)},${a.z.toFixed(0)}`; expect(kind === SNOW || kind === FOREST, why).toBe(true); expect(trail(w, a.x, a.z), why).toBeGreaterThan(12); expect(edge(w, a.x, a.z).past, why).toBeLessThan(-10); expect(kept.every(c => Math.hypot(c.x - a.x, c.z - a.z) > c.r), why).toBe(true); expect(w.houses.every(o => Math.hypot(o.x - a.x, o.z - a.z) > 13), why).toBe(true); n++; if ([-8, 0, 8].some(p => [-8, 0, 8].some(q => (w.grid.get(gridKey(a.x + p, a.z + q)) ?? []).some(i => w.trees.size[i] > 0 && Math.hypot(w.trees.x[i] - a.x, w.trees.z[i] - a.z) < 1)))) tight++;
    } } expect(tight / Math.max(1, n), `${id} ${h.kind}`).toBeLessThan(0.05); }
  }
}, 30000);
test("a herd bolts together from a fast sled and has no solids to hit", () => {
  const { w, herds } = at("quay"); herds.reset(7); const h = herds.all.find(h => h.kind === "thoroughbred"); if (!h) throw new Error("no herd"); let run = 0, wide = 0;
  herds.update(1 / 30, [rider(w, h.x + 300, h.z)]); for (let k = 0; k < 240; k++) { herds.update(1 / 30, [rider(w, h.x + 30, h.z, 25)]); run = Math.max(run, Math.min(...(h.all ?? []).map(a => Math.hypot(a.vx, a.vz)))); wide = Math.max(wide, ...(h.all ?? []).map(a => Math.hypot(a.x - h.x, a.z - h.z))); } expect(run).toBeGreaterThan(8); expect(wide).toBeLessThan(45); expect("solids" in herds).toBe(false);
});
test("a boxed-in herd still shies from a fast sled, on safe ground", () => {
  let boxed = 0, short = 0;
  for (const { id, w, herds, kept } of maps) for (const seed of w.cols === N ? [7, 42, 287, 719, 1001] : [719]) {
    herds.reset(seed); for (const h of herds.all.slice(0, 40)) {
      herds.update(1 / 30, [rider(w, h.x + 200, h.z)]); if (h.path.length > 2) continue; if (h.path.length > 1) short++; else boxed++; const why = `${id} ${seed} ${h.kind} ${h.x.toFixed(0)},${h.z.toFixed(0)}`, gone = (h.all ?? []).map(() => 0); let tight = 0, n = 0;
      for (let k = 0; k < 240; k++) { herds.update(1 / 30, [rider(w, h.home.x + 40, h.home.z, 25)]); (h.all ?? []).forEach((a, i) => { gone[i] += Math.hypot(a.vx, a.vz) / 30; if (k % 10) return; const on = kindAt(w, a.x, a.z); if ((on !== SNOW && on !== FOREST) || trail(w, a.x, a.z) < 12 || kept.some(c => Math.hypot(c.x - a.x, c.z - a.z) < c.r)) throw new Error(why); n++; if ([-8, 0, 8].some(p => [-8, 0, 8].some(q => (w.grid.get(gridKey(a.x + p, a.z + q)) ?? []).some(i => w.trees.size[i] > 0 && Math.hypot(w.trees.x[i] - a.x, w.trees.z[i] - a.z) < 1)))) tight++; }); }
      expect(Math.min(...gone), why).toBeGreaterThan(4); expect(gone.reduce((a, b) => a + b) / gone.length, why).toBeGreaterThan(10); expect(tight / n, why).toBeLessThan(0.05);
    }
  }
  expect(boxed).toBeGreaterThan(0); expect(short).toBeGreaterThan(0);
}, 30000);
test("only herds near a rider are awake or drawn, for two riders far apart", () => {
  for (const { id, w, herds } of maps) {
    herds.reset(7); const far = [...herds.all].sort((a, b) => Math.hypot(b.x, b.z) - Math.hypot(a.x, a.z))[0], one = herds.all[0], two = [rider(w, one.x + 150, one.z), rider(w, far.x + 150, far.z)]; herds.update(1 / 60, two); expect(one.all, id).not.toBeNull(); expect(far.all, id).not.toBeNull();
    for (const h of herds.all) if (Math.min(...two.map(p => Math.hypot(p.x - h.x, p.z - h.z))) > 700) expect(h.all, id).toBeNull(); const meshes = herds.group.children as InstancedMesh[]; expect(meshes.length).toBe(14); expect(meshes.reduce((n, m) => n + m.count, 0), id).toBeLessThanOrEqual(7 * 48 * 5); for (const h of herds.all) if (h.all && h.far < VIEW) expect(meshes.some(m => m.visible)).toBe(true);
    herds.update(1 / 60, [rider(w, one.x + 5000, one.z + 5000)]); if (w.cols === N) expect(meshes.every(m => m.count === 0 && !m.visible), id).toBe(true);
  }
});
test("each rider hears the breed by name, and gets the guide page once", () => {
  const { w, herds } = at("real"); herds.reset(7); const names = { thoroughbred: "Thoroughbred", paint: "Paint", draft: "Draft", friesian: "Friesian" }; let first = true;
  for (const b of BREEDS) { const h = herds.all.find(h => h.kind === b); if (!h) throw new Error(b); for (const human of [0, 1]) { const away = rider(w, 0, 0), here = rider(w, h.x + 60, h.z); herds.sights = []; herds.update(1 / 60, human ? [away, here] : [here, away]); const s = herds.sights.filter(s => Math.hypot(s.x - h.x, s.z - h.z) < 5); expect(s.length).toBe(1); expect(s[0].human).toBe(human); expect(s[0].text).toContain(names[b]); expect(s[0].guide).toBe(first ? "Horse" : undefined); herds.sights = []; herds.update(1 / 60, human ? [away, here] : [here, away]); expect(herds.sights.length).toBe(0); } first = false; }
});
test("each breed has its own shape and coat", () => {
  const size = new Vector3(), looks = BREEDS.map(b => { const g = wildHorse(b, 1).meshes[0].geometry; g.computeBoundingBox(); g.boundingBox?.getSize(size); const c = g.getAttribute("color"); return `${size.x.toFixed(1)} ${size.y.toFixed(1)} ${c.getX(0).toFixed(2)} ${c.getY(0).toFixed(2)}`; }); expect(new Set(looks).size).toBe(4);
});
test("the other two routes in the real park have all four breeds clear of their trail too", async () => {
  for (const route of ["road", "trail"] as const) { const w = await load(realistic(route)), herds = new Herds(w, Object.values(outing(w))); herds.reset(7); for (const b of BREEDS) expect(herds.all.some(h => h.kind === b), route).toBe(true); for (const h of herds.all.slice(0, 80)) expect(trail(w, h.x, h.z), route).toBeGreaterThan(30); }
});
