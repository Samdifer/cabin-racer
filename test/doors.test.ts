import { afterAll, describe, expect, setDefaultTimeout, test } from "bun:test";
import { gunzipSync } from "bun";
import { Box3, type Mesh, PerspectiveCamera, Raycaster, Vector3 } from "three";
import type { Door } from "../src/address";
import type { Cabin } from "../src/cabin";
import { campSolids, placeCamps } from "../src/camps";
import { Chairlifts } from "../src/chairlift";
import { Doors } from "../src/doors";
import { eric as ericsHut, SantasTrees } from "../src/folk";
import { Horses } from "../src/horse";
import type { Level } from "../src/levels";
import { outing } from "../src/outing";
import { Outpost, signposts } from "../src/outpost";
import { park } from "../src/park";
import { village } from "../src/props";
import { STARTERS } from "../src/rider";
import { idle } from "../src/sim";
import { around, clearTrees } from "../src/spots";
import { TreeHunt } from "../src/tree";
import { MAPS } from "../src/valley";
import { Walker } from "../src/walk";
import { buildWorld, edge, height, wall } from "../src/world";

setDefaultTimeout(60000);
const had = Object.getOwnPropertyDescriptor(globalThis, "document");
Object.assign(globalThis, { document: { createElement: () => ({ getContext: () => null }) } });
afterAll(() => { if (had) Object.defineProperty(globalThis, "document", had); else Reflect.deleteProperty(globalThis, "document"); });

async function load(level: Level) {
  const file = level.survey === "real" ? "../src/real.bin" : `../assets/${level.survey}.bin`;
  const g = gunzipSync(new Uint8Array(await Bun.file(`${import.meta.dir}/${file}`).arrayBuffer()));
  const w = buildWorld(g.buffer.slice(g.byteOffset, g.byteOffset + g.byteLength) as ArrayBuffer, level);
  const signs = level.outpost ? signposts(w.track) : []; for (const p of signs) for (const d of [0, 9]) clearTrees(w, { x: p.x - p.tx * d, z: p.z - p.tz * d, r: 6.5 });
  const places = outing(w), lifts = level.route ? new Chairlifts(w) : null, site = park(w), camps = placeCamps(w), ice = campSolids(camps, () => {}); ice.sync();
  const eric = ericsHut(w, places.eric), santa = new SantasTrees(w, places.santa), herd = new Horses(w, places.horses), hunt = new TreeHunt(w, santa.samples, santa, places.tree, w.cabinY);
  const outpost = level.outpost ? new Outpost(w, signs) : null, doors = new Doors(w, camps, places, lifts, outpost);
  const solids = [...ice.huts, ...site.solids, ...lifts?.solids ?? [], ...outpost?.solids ?? [], ...eric.solids, ...santa.solids, ...herd.solids, ...hunt.solids];
  return { w, level, doors, camps, lifts, outpost, eric, santa, solids, site };
}
type Made = Awaited<ReturnType<typeof load>>;
const cabin = (y: number) => ({ y, bvh: { shapecast: () => false, raycastFirst: () => null }, leafBox: () => new Box3() }) as unknown as Cabin;

function wayOut({ w, solids, outpost }: Made, d: Door) {
  const near = [...solids, ...outpost?.lodge?.walkSolids ?? []].filter(c => c.r > 0 && Math.hypot(c.x - d.x, c.z - d.z) < c.r + 45);
  const free = (x: number, z: number) => edge(w, x, z).past < 69
    && !w.nearbyHouses(x, z).some(h => w.level.route ? wall(h, x, z, 0.55) : Math.hypot(h.x - x, h.z - z) < 7.45)
    && !around(w, x, z, 1.15).some(k => w.trees.size[k] > 0) && !near.some(c => Math.hypot(c.x - x, c.z - z) < c.r + 0.55);
  if (!free(d.x, d.z)) return null;
  const S = 0.6, id = (i: number, j: number) => (i + 100) * 201 + j + 100, back = new Map([[id(0, 0), -1]]), queue: [number, number][] = [[0, 0]];
  for (const [i, j] of queue) {
    if (Math.hypot(i, j) * S >= 30) { const path: { x: number; z: number }[] = []; for (let k = id(i, j); k >= 0; k = back.get(k)!) path.push({ x: d.x + (Math.floor(k / 201) - 100) * S, z: d.z + (k % 201 - 100) * S }); return path; }
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const k = id(i + a, j + b); if (!back.has(k) && free(d.x + (i + a) * S, d.z + (j + b) * S)) { back.set(k, id(i, j)); queue.push([i + a, j + b]); } }
  }
  return null;
}

const made = new Map<string, Promise<Made>>();
const get = (l: Level) => { const m = made.get(l.id) ?? load(l); made.set(l.id, m); return m; };

for (const level of MAPS) describe(level.id, () => {
  test("a walker gets to every door from 30 m away", async () => {
    const m = await get(level), { w, doors, solids, outpost } = m, p = new Walker(w, cabin(w.cabinY), solids, STARTERS[0].look, "stand", outpost?.lodge), bad: string[] = [];
    for (const d of doors.all) {
      const path = wayOut(m, d); if (!path) { bad.push(`${d.id} is shut in`); continue; }
      p.put(path[0].x, path[0].z, 0); let i = 1;
      for (let t = 0; t < 40 * 60 && i < path.length; t++) {
        const q = path[i], dx = q.x - p.x, dz = q.z - p.z; if (Math.hypot(dx, dz) < 0.4) { i++; continue; }
        p.face(Math.atan2(dx, -dz)); p.step({ ...idle(), throttle: 0.5 }, 1 / 60);
      }
      if (doors.near(p.x, p.z) !== d) bad.push(`${d.id}: stopped ${Math.hypot(p.x - d.x, p.z - d.z).toFixed(1)} m off, near ${doors.near(p.x, p.z)?.id}`);
    }
    expect(bad).toEqual([]);
  });

  if (level.id === "real") test("the rider stays in view while walking out from under the shop and park roofs", async () => {
    const { w, doors, site, solids } = await get(level);
    const p = new Walker(w, cabin(w.cabinY), solids, STARTERS[0].look);
    p.entrances = doors.entrances;
    const cam = new PerspectiveCamera(), ray = new Raycaster(), dir = new Vector3();
    const shops = ["school", "clark", "glen", "butcher"];
    const street = village({ ...w, houses: w.houses.filter((_, i) => shops.includes(doors.all[i].id)) });
    street.updateMatrixWorld(true);
    site.group.updateMatrixWorld(true);
    for (const id of [...shops, "visitor", "marina"]) {
      const d = doors.get(id)!, scene = shops.includes(id) ? street : site.group;
      p.put(d.x, d.z, Math.PI - d.yaw);
      let blocked = 0;
      for (let t = 0; t < 120; t++) {
        p.look(cam, 1 / 60, 844 / 390, false);
        dir.set(p.x, p.y + 2, p.z).sub(cam.position);
        ray.far = dir.length();
        if (ray.far > .05) {
          ray.set(cam.position, dir.normalize());
          if (ray.intersectObject(scene, true).length) blocked++;
        } else expect(p.atEyes).toBe(true);
        p.step({ ...idle(), throttle: 1 }, 1 / 60);
      }
      expect(blocked, id).toBe(0);
      expect(Math.hypot(p.x - d.x, p.z - d.z), id).toBeGreaterThan(6);
    }
  });

  test("every building has one door with its own id", async () => {
    const { w, doors, camps, outpost } = await get(level), ids = doors.all.map(d => d.id); expect(new Set(ids).size).toBe(ids.length); for (const d of doors.all) expect(doors.get(d.id)).toBe(d);
    const huts = camps.flatMap(c => c.camp.colliders.filter(o => o.kind === "hut")).length, extra = level.id === "real" ? 8 : level.outpost ? 2 : 0;
    expect(ids.length).toBe(w.houses.length + huts + (w.level.tents?.length ?? 0) + 2 + extra); expect(doors.get("nowhere")).toBeUndefined();
    const cast = doors.all.map(d => d.role).filter(role => !["neighbor", "rider", "visitor"].includes(role));
    expect(cast).not.toContain("mechanic");
    if (outpost?.lodge) expect(cast).not.toContain("cook");
    expect(new Set(cast).size).toBe(cast.length);
    if (huts) expect(cast).toContain("angler");
    if (level.id === "real") for (const [id, role] of [["visitor", "ranger"], ["marina", "marina"], ["butcher", "butcher"], ["barn", "stable"], ["lookout", "lookout"], ["clark", "clerk"], ["school", "visitor"]] as const) expect(doors.get(id)?.role, id).toBe(role);
  });

  if (level.id === "quay" || level.id === "creek") test("the short routes keep the familiar roads and the same neighbours as the valley", async () => {
    const { w, doors } = await get(level);
    expect(w.houses.filter(h => h.home)).toHaveLength(level.id === "quay" ? 22 : 21);
    for (const [east, name] of [[32, "Mountain Loft"], [468, "Ranch House"], [509, "Ranch Barn"], [-293, "Log Cabin"]] as const) {
      const i = w.houses.findIndex(h => h.x === east);
      expect(doors.all[i].name).toBe(name);
      expect(w.houses[i].w).toBeLessThan(15);
    }
  });

  test("house doors face out of the walls they are in, nearly all at the front", async () => {
    const { w, doors } = await get(level); let moved = 0;
    w.houses.forEach((h, i) => {
      const d = doors.all[i], c = Math.cos(h.yaw), s = Math.sin(h.yaw), dx = d.x - h.x, dz = d.z - h.z, a = dx * c - dz * s, b = dx * s + dz * c, turn = Math.round((d.yaw - h.yaw) / (Math.PI / 2));
      const out = [b - h.d / 2, a - h.w / 2, -b - h.d / 2, -a - h.w / 2][turn], along = turn % 2 ? Math.abs(b) - h.d / 2 : Math.abs(a) - h.w / 2;
      expect(out, d.id).toBeGreaterThan(0.6); expect(out, d.id).toBeLessThan(4.2); expect(along, d.id).toBeLessThan(-0.7);
      if (turn) moved++; else expect(a, d.id).toBeCloseTo(-h.w / 5, 5);
    });
    expect(moved).toBeLessThanOrEqual(Math.ceil(w.houses.length * 0.05));
  });

  test("the doors of Eric and Santa are behind them, out of earshot", async () => {
    const { doors, eric, santa } = await get(level);
    for (const [id, host] of [["eric", eric], ["santa", santa]] as const) {
      const d = doors.get(id)!; expect(Math.hypot(d.x - host.x, d.z - host.z), id).toBeGreaterThan(4.8 + 2.2);
      expect(Math.cos(d.yaw - host.yaw)).toBeCloseTo(-1); expect(doors.near(host.x, host.z)).toBeUndefined();
    }
  });

  test("a smashed fishing hut is shut until it stands again", async () => {
    const { doors, camps } = await get(level);
    camps.forEach(({ camp }, i) => camp.colliders.filter(c => c.kind === "hut").forEach((c, j) => {
      const d = doors.get(`fish-${i}-${j}`)!; expect(doors.near(d.x, d.z)).toBe(d);
      camp.smash(camp.colliders.indexOf(c)); expect(d.open?.()).toBe(false); expect(doors.near(d.x, d.z)).toBeUndefined(); expect(doors.get(d.id)).toBe(d);
      camp.reset(); expect(d.open?.()).toBe(true); expect(doors.near(d.x, d.z)).toBe(d);
    }));
  });

  test("near finds the closest door and nothing out of reach", async () => {
    const { doors } = await get(level);
    for (const d of doors.all) {
      for (let a = 0; a < 6.28; a += 0.7) { const x = d.x + Math.sin(a) * 2.1, z = d.z + Math.cos(a) * 2.1, want = doors.all.reduce((m, o) => Math.hypot(o.x - x, o.z - z) < Math.hypot(m.x - x, m.z - z) ? o : m); if (doors.near(x, z) !== want) throw new Error(`${d.id}: ${doors.near(x, z)?.id}, not ${want.id}`); }
      expect(doors.near(d.x + Math.sin(d.yaw) * 2.3, d.z + Math.cos(d.yaw) * 2.3)).not.toBe(d);
    }
  });

  test("a lantern shines beside every door, in two meshes for each tile of the map", async () => {
    const { w, doors } = await get(level), tiles = new Set(doors.all.map(d => level.route ? `${Math.floor(d.x / 900)} ${Math.floor(d.z / 900)}` : "")).size;
    expect(doors.group.children.length).toBeLessThanOrEqual(2 * tiles + 2);
    const cells = new Map<string, Vector3[]>();
    for (const g of doors.group.children.filter((_, i) => i % 2).map(o => (o as Mesh).geometry.getAttribute("position"))) for (let i = 0; i < g.count; i += 8) { const v = new Vector3().fromBufferAttribute(g, i), k = `${Math.floor(v.x / 4)} ${Math.floor(v.z / 4)}`; cells.set(k, [...cells.get(k) ?? [], v]); }
    for (const d of doors.all) {
      const close: Vector3[] = []; for (const a of [-1, 0, 1]) for (const b of [-1, 0, 1]) close.push(...cells.get(`${Math.floor(d.x / 4) + a} ${Math.floor(d.z / 4) + b}`) ?? []);
      expect(close.some(v => Math.hypot(v.x - d.x, v.z - d.z) < 1.7 && Math.abs(v.y - height(w, d.x, d.z) - 2) < 1.2), d.id).toBe(true);
    }
  });
});
