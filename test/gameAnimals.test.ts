import { expect, setDefaultTimeout, test } from "bun:test";
import { gunzipSync } from "bun";
import * as THREE from "three";
import { cargo, GameAnimals, RETURN, type Target } from "../src/gameAnimals";
import { drawings, tagged } from "../src/gameMesh";
import { type Ground, GROUNDS, insideGround } from "../src/grounds";
import { Kit } from "../src/kit";
import { Logbook, type Pack } from "../src/logbook";
import { butcher, dress, loadGame, SPECIES, type Species, tag } from "../src/pantry";
import { type Fighter, obstacles, type Obstacle, Practice, type Stance, type Vec } from "../src/pvp";
import { realistic } from "../src/real";
import { SLEDS, type SledId, STARTERS } from "../src/rider";
import { Rig } from "../src/rig";
import { makeSled } from "../src/sim";
import { around } from "../src/spots";
import { mammal } from "../src/wildlife";
import { buildWorld, height, key, type World } from "../src/world";
setDefaultTimeout(60_000);

const load = async (file: string) => { const g = gunzipSync(new Uint8Array(await Bun.file(`${import.meta.dir}/../${file}`).arrayBuffer())); return g.buffer.slice(g.byteOffset, g.byteOffset + g.byteLength) as ArrayBuffer; };
const world = buildWorld(await load("src/real.bin"), realistic("circuit")), DT = 1 / 60, clear: Obstacle = () => Infinity;
const solid = obstacles(world, { y: world.cabinY, bvh: { raycastFirst: () => null } });
const far = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);
const groundOf = (s: Species) => GROUNDS.find(g => g.species === s)!;

function hunt(tags: (Species | null)[], blocked = clear, w: World = world) {
  const packs = tags.map((s): Pack => { const p: Pack = { balance: 0, rod: 0, light: false, rifle: true }; if (s) tag(p, s); return p; }), taken: [number, Species][] = [];
  const game = new GameAnimals(w, packs, (seat, s) => taken.push([seat, s]));
  return { packs, taken, game, range: new Practice(blocked, game) };
}
const inside = (game: GameAnimals, g: Ground) => game.targets.filter(t => t.active && insideGround(g, t));
function shooter(at: Vec, stance: Stance = "foot", off = 60, angle = 0): Fighter {
  const x = at.x + Math.sin(angle) * off, z = at.z + Math.cos(angle) * off, gun = { x, y: height(world, x, z) + 2.3, z }, d = Math.hypot(at.x - x, at.y - gun.y, at.z - z);
  return { at: { ...gun, y: gun.y - 1 }, gun, v: { x: 0, y: 0, z: 0 }, r: 1.5, stance, aim: { x: (at.x - x) / d, y: (at.y - gun.y) / d, z: (at.z - z) / d }, fire: true, missile: false, down: false };
}
function alone(game: GameAnimals, prey: Target, stance: Stance = "foot", off = 60): Fighter {
  for (let k = 0; k < 72; k++) {
    const angle = k * Math.PI / 36, ux = Math.sin(angle), uz = Math.cos(angle);
    if (game.targets.every(t => t === prey || !t.active || far(t, prey) > 150 || Math.abs((t.x - prey.x) * uz - (t.z - prey.z) * ux) > 3)) return shooter(prey, stance, off, angle);
  }
  throw new Error("the herd stands too close together");
}
function shoot(range: Practice, riders: (Fighter | null)[], after: (Fighter | null)[] = riders.map(() => null)) {
  range.step(DT, riders); const out = []; for (let k = 0; k < 60; k++) out.push(...range.step(DT, after)); return out;
}
const scenes = (game: GameAnimals) => game.group.children.filter(o => !(o instanceof THREE.InstancedMesh) && o.visible);

test("each ground has its own small herd on open snow, and no moose", () => {
  const { game } = hunt([null, null]);
  expect(new Set(game.targets.map(t => t.species))).toEqual(new Set<Species>(["elk", "bear", "antelope"]));
  for (const g of GROUNDS) { const herd = inside(game, g); expect(herd.length).toBeGreaterThanOrEqual(3); expect(herd.length).toBeLessThanOrEqual(6); for (const t of herd) expect(t.species).toBe(g.species); }
  expect(GROUNDS.reduce((n, g) => n + inside(game, g).length, 0)).toBe(game.targets.length);
});
test("herds feed and wander for minutes, near the middle, clear of trees and standing on the land", () => {
  const { game } = hunt([null]), start = game.targets.map(t => ({ x: t.x, z: t.z })), rest = new Set<number>(); let still = 0;
  for (let k = 0; k < 180 * 30; k++) {
    const was = game.targets.map(t => ({ x: t.x, z: t.z })); game.update(1 / 30);
    game.targets.forEach((t, i) => { if (far(t, was[i]) < 1e-6) { still++; rest.add(i); } });
    if (k % 15) continue;
    for (const t of game.targets) {
      const g = GROUNDS.find(g => insideGround(g, t))!; expect(far(t, g)).toBeLessThanOrEqual(60); expect(t.y - height(world, t.x, t.z)).toBeGreaterThan(1.5); expect(t.y - height(world, t.x, t.z)).toBeLessThan(2.6);
      expect(around(world, t.x, t.z, 2.2).filter(i => world.trees.size[i] > 0)).toEqual([]);
    }
  }
  expect(rest.size).toBe(game.targets.length); expect(still / (180 * 30 * game.targets.length)).toBeGreaterThan(0.3);
  expect(game.targets.filter((t, i) => far(t, start[i]) > 5).length).toBeGreaterThan(game.targets.length / 2);
});
test("a herd runs from somebody who comes close or rides in fast, stays findable, and lets a quiet hunter be", () => {
  for (const g of GROUNDS) {
    const { game } = hunt([null]), herd = inside(game, g), near = (p: { x: number; z: number }) => Math.min(...herd.map(t => far(t, p))), top = () => { let most = 0; const was = herd.map(t => ({ x: t.x, z: t.z })); return () => { herd.forEach((t, i) => { most = Math.max(most, far(t, was[i]) / DT); was[i] = { x: t.x, z: t.z }; }); return most; }; };
    const first = herd[0], quiet = { x: first.x + 100, z: first.z }, calm = top(); for (let k = 0; k < 300; k++) { game.update(DT, [quiet]); calm(); } expect(calm()).toBeLessThan(3);
    const close = { x: herd[0].x + 6, z: herd[0].z }, run = top(); for (let k = 0; k < 480; k++) { game.update(DT, [close]); run(); }
    expect(run()).toBeGreaterThan(6); expect(near(close)).toBeGreaterThan(20); for (const t of herd) expect(far(t, g)).toBeLessThanOrEqual(60);
    const other = hunt([null]), flock = inside(other.game, g), sled = { x: flock[0].x + 60, z: flock[0].z, vx: -20, vz: 0 }, still = { ...sled, vx: 0 }, at = flock.map(t => ({ x: t.x, z: t.z })); for (let k = 0; k < 120; k++) other.game.update(DT, [sled]); expect(flock.some((t, i) => far(t, at[i]) > 8)).toBe(true);
    const same = hunt([null]), idle = inside(same.game, g); for (let k = 0; k < 120; k++) same.game.update(DT, [still]); expect(idle.every((t, i) => far(t, at[i]) < 5)).toBe(true);
  }
});
for (const species of SPECIES) for (const stance of ["foot", "scope"] as const) test(`a ${stance} shot with the right tag takes one ${species}`, () => {
  const { packs, taken, game, range } = hunt([species]), [prey] = inside(game, groundOf(species)), { x, z } = prey, events = shoot(range, [alone(game, prey, stance)]);
  expect(taken).toEqual([[0, species]]); expect(packs[0].pantry?.hunt).toEqual({ step: "down", species, x, z }); expect(prey.active).toBe(false); expect(range.shots).toEqual([]);
  expect(events).toHaveLength(1); const [e] = events; if (e.kind !== "spark") throw new Error(e.kind); expect(far(e.at, prey)).toBeLessThan(2.5);
  const [next] = inside(game, groundOf(species)); shoot(range, [shooter(next, stance)]); expect(taken).toHaveLength(1); expect(next.active).toBe(true);
});
test("nothing but a rifle on foot, the right tag and the right ground counts, and those rounds fly as they always did", () => {
  const elk = groundOf("elk"), cases: [string, Species | null, Species, (f: Fighter, p: Pack) => void][] = [
    ["no tag", null, "elk", () => {}], ["bear tag on elk ground", "bear", "elk", () => {}], ["elk tag on bear ground", "elk", "bear", () => {}], ["pronghorn tag on bear ground", "antelope", "bear", () => {}],
    ["sled guns", "elk", "elk", f => { f.stance = "sled"; }], ["guns in the air", "elk", "elk", f => { f.stance = "air"; }], ["a missile", "elk", "elk", f => { f.stance = "sled"; f.fire = false; f.missile = true; }], ["no rifle", "elk", "elk", (_, p) => { delete p.rifle; }],
    ["a tag used up", "elk", "elk", (_, p) => { p.pantry!.hunt = { step: "dressed", species: "elk" }; }],
  ];
  for (const [why, held, on, change] of cases) {
    const { packs, taken, game, range } = hunt([held]), [prey] = inside(game, groundOf(on)), f = shooter(prey), plain = new Practice(clear); change(f, packs[0]); const before = structuredClone(packs[0].pantry?.hunt);
    for (let k = 0; k < 60; k++) { const me = k ? null : f; expect(range.step(DT, [me]), why).toEqual(plain.step(DT, [me])); expect(range.shots, why).toEqual(plain.shots); }
    expect(taken, why).toEqual([]); expect(packs[0].pantry?.hunt, why).toEqual(before); expect(game.targets.every(t => t.active), why).toBe(true);
  }
  const { taken, game, range } = hunt(["elk"]), [prey] = inside(game, elk), out = shooter(prey, "scope", elk.radius + 70); expect(insideGround(elk, out.at)).toBe(false); shoot(range, [out]); expect(taken).toEqual([]);
  const long = shooter(prey, "scope", elk.radius - 60); expect(insideGround(elk, long.at)).toBe(true); shoot(range, [long]); expect(taken).toHaveLength(1);
});
test("what counts is how the shot was fired, not what the rider did while it flew", () => {
  const ride = (from: Stance, to: Stance) => { const { taken, game, range } = hunt(["elk"]), [prey] = inside(game, groundOf("elk")), f = shooter(prey, from, 100); shoot(range, [f], [{ ...f, stance: to, fire: false }]); return taken.length; };
  expect(ride("sled", "foot")).toBe(0); expect(ride("air", "foot")).toBe(0); expect(ride("foot", "sled")).toBe(1);
  const { packs, taken, game, range } = hunt(["elk"]), [prey] = inside(game, groundOf("elk")); range.step(DT, [shooter(prey, "foot", 100)]); tag(packs[0], "bear"); for (let k = 0; k < 60; k++) range.step(DT, [null]); expect(taken).toEqual([]); expect(prey.active).toBe(true);
});
test("a wall or a hill in between saves the animal", () => {
  const wall: Obstacle = (a, b) => far(a, b) > 0 ? 0.5 : Infinity, w = hunt(["elk"], wall), [safe] = inside(w.game, groundOf("elk")); shoot(w.range, [shooter(safe)]); expect(w.taken).toEqual([]); expect(safe.active).toBe(true);
  const probe = hunt([null]).game, hidden = GROUNDS.flatMap(g => inside(probe, g).flatMap(t => Array.from({ length: 24 }, (_, k) => ({ g, i: probe.targets.indexOf(t), off: 190, a: k * Math.PI / 12 })))).find(({ g, i, off, a }) => {
    const t = probe.targets[i], f = shooter(t, "scope", off, a); return insideGround(g, f.at) && solid(f.gun, t) < 0.9;
  });
  if (!hidden) throw new Error("no hill between any herd and its edge");
  for (const [blocked, n] of [[solid, 0], [clear, 1]] as const) { const { taken, game, range } = hunt([hidden.g.species], blocked); shoot(range, [shooter(game.targets[hidden.i], "scope", hidden.off, hidden.a)]); expect(taken).toHaveLength(n); }
  let open = 0; for (const g of GROUNDS) { const { taken, game, range } = hunt([g.species], solid), [t] = inside(game, g); for (let k = 0; k < 12 && !taken.length; k++) shoot(range, [shooter(t, "foot", 60, k * Math.PI / 6)]); open += taken.length; } expect(open).toBe(GROUNDS.length);
});
function oneTree({ kind = 0, size = 1, width = size }: { kind?: number; size?: number; width?: number } = {}) {
  const one = (v: number) => Float32Array.of(v), trees = { n: 1, x: one(0), z: one(0), y: one(0), size: one(size), width: one(width), kind: Uint8Array.of(kind), gone: one(0), now: 0 }, grid = new Map<number, number[]>(), w: World = { ...world, trees, grid };
  return { w, trees, put(x: number, z: number) { grid.clear(); grid.set(key(x, z), [0]); trees.x[0] = x; trees.z[0] = z; trees.y[0] = height(world, x, z) - 0.3; } };
}
const along = (f: Fighter, to: Vec, k: number, side = 0) => { const dx = to.x - f.gun.x, dz = to.z - f.gun.z, d = Math.hypot(dx, dz); return [f.gun.x + dx * k - dz / d * side, f.gun.z + dz * k + dx / d * side] as const; };
function trial(species: Species, w: World, set: (f: Fighter, prey: Target) => void, blocked = clear, off = 60) {
  const { taken, game, range } = hunt([species], blocked, w), [prey] = inside(game, groundOf(species)), f = alone(game, prey, "foot", off); set(f, prey);
  const lit = game.aimed(0, f, blocked), events = shoot(range, [f]); return { lit, took: taken.length === 1, events, left: range.shots.length, f, prey };
}
for (const species of SPECIES) for (const stance of ["foot", "scope"] as const) test(`the sight lights up on ${species} from ${stance}, only while the round would hit, and changes nothing`, () => {
  const { packs, taken, game, range } = hunt([null, species]), twin = hunt([null, species]), [prey] = inside(game, groundOf(species)), f = { ...alone(game, prey, stance), fire: false }, before = structuredClone([packs, f]);
  for (let k = 0; k < 50; k++) expect(game.aimed(1, f, clear)).toBe(true);
  expect(game.aimed(1, { ...f, aim: { x: -f.aim.x, y: f.aim.y, z: -f.aim.z } }, clear)).toBe(false); expect(game.aimed(1, { ...f, aim: { x: 0, y: 1, z: 0 } }, clear)).toBe(false);
  expect([packs, f]).toEqual(before); expect(taken).toEqual([]); expect(range.shots).toEqual([]);
  for (let k = 0; k < 600; k++) { game.update(DT); twin.game.update(DT); } expect(game.targets.map(t => ({ ...t }))).toEqual(twin.game.targets.map(t => ({ ...t })));
  const g = alone(game, prey, stance); expect(game.aimed(1, g, clear)).toBe(true); shoot(range, [null, g]); expect(taken).toEqual([[1, species]]); expect(game.aimed(1, g, clear)).toBe(false);
});
test("the sight stays dark for whatever could not take the animal", () => {
  const cases: [string, Species | null, Species, (f: Fighter, p: Pack) => void][] = [
    ["no tag", null, "elk", () => {}], ["bear tag on elk ground", "bear", "elk", () => {}], ["elk tag on bear ground", "elk", "bear", () => {}], ["sled guns", "elk", "elk", f => { f.stance = "sled"; }], ["guns in the air", "elk", "elk", f => { f.stance = "air"; }],
    ["no rifle", "elk", "elk", (_, p) => { delete p.rifle; }], ["a tag used up", "elk", "elk", (_, p) => { p.pantry!.hunt = { step: "dressed", species: "elk" }; }], ["a rider who is down", "elk", "elk", f => { f.down = true; }],
  ];
  for (const [why, held, on, change] of cases) { const { packs, game } = hunt([held]), [prey] = inside(game, groundOf(on)), f = alone(game, prey); change(f, packs[0]); expect(game.aimed(0, f, clear), why).toBe(false); expect(game.aimed(1, f, clear), why).toBe(false); }
  const { game } = hunt(["elk"]), g = groundOf("elk"), [prey] = inside(game, g); expect(game.aimed(0, shooter(prey, "scope", g.radius + 70), clear)).toBe(false);
  expect(insideGround(g, shooter(prey, "foot", 220, 0).at) || insideGround(g, shooter(prey, "foot", 220, Math.PI).at)).toBe(true);
  for (const angle of [0, Math.PI]) expect(game.aimed(0, shooter(prey, "foot", 220, angle), clear)).toBe(false);
});
test("a long frame cannot extend the rifle’s reach past the sight", () => {
  const { w } = oneTree({ size: 0 });
  const { taken, game, range } = hunt(["elk"], clear, w), [prey] = inside(game, groundOf("elk"));
  const f = alone(game, prey, "foot", 210);
  expect(insideGround(groundOf("elk"), f.at)).toBe(true);
  expect(game.aimed(0, f, clear)).toBe(false);
  range.step(DT, [f]);
  range.step(.4, [null]);
  range.step(.06, [null]);
  expect(range.shots).toHaveLength(0);
  expect(taken).toEqual([]);
  expect(prey.active).toBe(true);
});
test("a standing trunk in between stops the round where it stands, well before the animal", () => {
  for (const kind of [0, 1]) for (const k of [0.1, 0.5, 0.9, 0.97]) {
    const t = oneTree({ kind }), hit = trial("elk", t.w, (f, prey) => t.put(...along(f, prey, k)), clear, 100); expect(hit).toMatchObject({ lit: false, took: false, left: 0 }); expect(hit.prey.active).toBe(true);
    expect(hit.events).toHaveLength(1); const [e] = hit.events; if (e.kind !== "spark") throw new Error(e.kind); expect(far(e.at, { x: t.trees.x[0], z: t.trees.z[0] })).toBeCloseTo(kind ? 0.27 : 0.4, 1);
  }
  const open: [string, ReturnType<typeof oneTree>, number, number][] = [["beside the line", oneTree(), 0.5, 0.6], ["a slim tree", oneTree({ size: 1.5, width: 0.4 }), 0.5, 0.3], ["behind the animal", oneTree(), 1.06, 0], ["lower than the line", oneTree({ size: 0.1, width: 1 }), 0.5, 0], ["not there", oneTree({ size: 0, width: 1 }), 0.5, 0]];
  for (const [why, t, k, side] of open) expect(trial("elk", t.w, (f, prey) => t.put(...along(f, prey, k, side))), why).toMatchObject({ lit: true, took: true });
  const stout = oneTree({ size: 1.5, width: 1 }); expect(trial("elk", stout.w, (f, prey) => stout.put(...along(f, prey, 0.5, 0.3)))).toMatchObject({ lit: false, took: false });
});
test("a round fired straight up meets only a trunk that stands right there", () => {
  for (const [side, n] of [[0, 1], [5, 0]] as const) { const t = oneTree({ size: 1.5 }), { events } = trial("elk", t.w, f => { f.aim = { x: 0, y: 1, z: 0 }; t.put(f.gun.x + side, f.gun.z); }); expect(events).toHaveLength(n); }
});
test("a felled tree is no cover until it stands again", () => {
  for (const [gone, now, free] of [[14, 3, true], [Infinity, 3, true], [14, 14, false], [14, 20, false]] as const) { const t = oneTree(); t.trees.gone[0] = gone; t.trees.now = now; expect(trial("elk", t.w, (f, prey) => t.put(...along(f, prey, 0.5))), `${gone} ${now}`).toMatchObject({ lit: free, took: free }); }
});
test("the sight looks for walls up to the animal and no farther, and only with an animal in front", () => {
  let from: Vec = { x: 0, y: 0, z: 0 }, looks = 0; const wallAt = (d: number): Obstacle => (a, b) => { looks++; const was = far(from, a), k = (d - was) / (far(from, b) - was); return k >= 0 && k <= 1 ? k : Infinity; };
  for (const [d, free] of [[50, false], [65, true]] as const) { const t = oneTree(); t.put(0, 0); expect(trial("elk", t.w, f => { from = f.gun; }, wallAt(d))).toMatchObject({ lit: free, took: free }); }
  const { game } = hunt(["elk"]), [prey] = inside(game, groundOf("elk")), f = alone(game, prey); looks = 0; expect(game.aimed(0, { ...f, aim: { x: -f.aim.x, y: f.aim.y, z: -f.aim.z } }, wallAt(50))).toBe(false); expect(looks).toBe(0);
});
test("on the real land the sight and the shot agree, also for a hunter on the move", () => {
  const room = (f: Fighter, to: Vec, off: number) => { let least = Infinity; for (let d = 2; d < off - 2; d += 0.5) { const k = d / off, x = f.gun.x + (to.x - f.gun.x) * k, z = f.gun.z + (to.z - f.gun.z) * k; least = Math.min(least, f.gun.y + (to.y - f.gun.y) * k - height(world, x, z)); } return Math.abs(least); };
  let yes = 0, wood = 0, hill = 0;
  for (const g of GROUNDS) for (const blocked of [clear, solid]) {
    const { packs, taken, game, range } = hunt([g.species], blocked);
    for (let k = 0; k < 72; k++) {
      game.reset(); packs[0].pantry = undefined; tag(packs[0], g.species); taken.length = 0;
      const herd = inside(game, g), prey = herd[k % herd.length], scope = k % 2 > 0, off = scope ? 170 : 90, f = shooter(prey, scope ? "scope" : "foot", off, k * Math.PI / 36); if (k % 3 === 0) f.v = { x: 4, y: 0, z: -3 };
      if (blocked === solid && room(f, prey, off) < 0.2) continue;
      const lit = game.aimed(0, f, blocked); shoot(range, [f]); expect(taken.length, `${g.name} ${k}`).toBe(lit ? 1 : 0); if (lit) yes++; else if (k % 3) { if (blocked === clear) wood++; else hill++; }
    }
  }
  expect(yes).toBeGreaterThan(300); expect(wood).toBeGreaterThan(5); expect(hill).toBeGreaterThan(wood);
});
test("two riders cannot share one animal, and one rider cannot take two", () => {
  const same = hunt(["elk", "elk"]), [prey] = inside(same.game, groundOf("elk")); shoot(same.range, [alone(same.game, prey), alone(same.game, prey)]);
  expect(same.taken).toEqual([[0, "elk"]]); expect(same.packs[1].pantry?.hunt).toEqual({ step: "tag", species: "elk" });
  const each = hunt(["elk", "bear"]), [a] = inside(each.game, groundOf("elk")), [b] = inside(each.game, groundOf("bear")); shoot(each.range, [shooter(a), shooter(b)]); expect(each.taken).toEqual([[0, "elk"], [1, "bear"]]); expect(scenes(each.game)).toHaveLength(0); each.game.update(DT); expect(scenes(each.game)).toHaveLength(2);
  const greedy = hunt(["elk"]), [one, two] = inside(greedy.game, groundOf("elk")), first = alone(greedy.game, one), second = alone(greedy.game, two); greedy.range.step(DT, [first]); greedy.range.step(0.01, [null]);
  const [shot] = greedy.range.shots, twin = { ...shot, at: { ...second.gun }, v: { x: second.aim.x * 480, y: second.aim.y * 480, z: second.aim.z * 480 } }; greedy.range.shots.push(twin); greedy.game.fired(twin, second);
  for (let k = 0; k < 60; k++) greedy.range.step(DT, [null]); expect(greedy.taken).toHaveLength(1); expect([one, two].filter(t => t.active)).toHaveLength(1);
});
test("a solo outing hides the second rider’s harvest until both riders return", () => {
  const { game, packs, range } = hunt(["elk", "bear"]);
  const [elk] = inside(game, groundOf("elk")), [bear] = inside(game, groundOf("bear"));
  shoot(range, [alone(game, elk), alone(game, bear)]);
  game.update(DT);
  const shown = () => scenes(game).map(m => [m.position.x, m.position.z]);
  const pair = [[elk.x, elk.z], [bear.x, bear.z]];
  expect(shown()).toEqual(pair);
  const saved = JSON.stringify(packs);
  game.reset(1); game.update(DT);
  expect(shown()).toEqual([pair[0]]);
  game.reset(2); game.update(DT);
  expect(shown()).toEqual(pair);
  expect(JSON.stringify(packs)).toBe(saved);
});
test("the tagged animal waits where it fell, also after a reload, and is gone once dressed", () => {
  const { packs, game, range } = hunt(["bear"]), [prey] = inside(game, groundOf("bear")), { x, z } = prey; shoot(range, [alone(game, prey)]); game.update(DT);
  const book = new Logbook(JSON.parse(JSON.stringify({ packs, runs: [], finds: [] }))), later = new GameAnimals(world, book.packs, () => {});
  for (const g of [game, later]) { const [scene, ...more] = scenes(g); expect(more).toEqual([]); expect(scene.position.toArray()).toEqual([x, height(world, x, z), z]); g.reset(); expect(scenes(g)).toEqual([scene]); }
  expect(dress(book.packs[0])).toBe(true); later.update(DT); expect(scenes(later)).toEqual([]); expect(loadGame(book.packs[0])).toBe(true); expect(butcher(book.packs[0])).toBeGreaterThan(0);
});
test("another animal takes its place later, away from the rider, and can be hunted again", () => {
  const { packs, taken, game, range } = hunt(["antelope"]), g = groundOf("antelope"), [prey] = inside(game, g); shoot(range, [alone(game, prey)]); const rider = { x: prey.x, z: prey.z };
  for (let t = 0; t < RETURN - 1; t += 0.05) game.update(0.05, [rider]); expect(prey.active).toBe(false); for (let t = 0; t < 1.1; t += 0.05) game.update(0.05, [rider]); expect(prey.active).toBe(true); expect(far(prey, rider)).toBeGreaterThan(20); expect(far(prey, g)).toBeLessThanOrEqual(60);
  dress(packs[0]); loadGame(packs[0]); butcher(packs[0]); tag(packs[0], "antelope"); shoot(range, [shooter(prey)]); expect(taken).toHaveLength(2);
});
test("a running animal is hit where it is drawn", () => {
  const { taken, game, range } = hunt(["elk"]), g = groundOf("elk"), herd = inside(game, g); for (let k = 0; k < 40; k++) game.update(DT, [{ x: herd[0].x + 5, z: herd[0].z }]);
  const m = new THREE.Matrix4(), body = game.group.children[0] as THREE.InstancedMesh, i = 0; body.getMatrixAt(i, m); const drawn = new THREE.Vector3().setFromMatrixPosition(m); expect(far(drawn, game.targets[i])).toBeLessThan(0.01);
  shoot(range, [shooter(herd[0], "scope", 40)]); expect(taken).toHaveLength(1);
});
test("shapes are sound, and an elk is lighter and taller in the antlers than a moose", () => {
  const { all } = drawings({ elk: 1, bear: 1, antelope: 1 }), sizeOf = (g: THREE.BufferGeometry) => { g.computeBoundingBox(); return g.boundingBox!.getSize(new THREE.Vector3()); };
  const shapes = [...SPECIES.flatMap(s => all[s].meshes.map(m => m.geometry)), ...SPECIES.map(s => tagged(s).geometry)];
  for (const g of shapes) { expect(Array.from(g.getAttribute("position").array).every(Number.isFinite)).toBe(true); expect(g.index!.count % 3).toBe(0); expect(g.getAttribute("color").count).toBe(g.getAttribute("position").count); }
  const [body, , , head] = all.elk.meshes, moose = sizeOf(mammal("moose", 1).meshes[0].geometry), antlers = sizeOf(head.geometry); expect(sizeOf(body.geometry).x).toBeLessThan(moose.x / 3); expect(antlers.y).toBeGreaterThan(antlers.x); expect(moose.x).toBeGreaterThan(moose.y);
  for (const s of SPECIES) { const g = tagged(s).geometry; g.computeBoundingBox(); expect(g.boundingBox!.min.y).toBeGreaterThan(-0.2); }
});
test("the parcel rides behind the rider on every sled, leans with it, and shows only when asked", async () => {
  const kit = new Kit(await load("assets/cabin.bin")), look = STARTERS[0].look;
  for (const horse of [false, true]) for (const id of Object.keys(SLEDS) as SledId[]) {
    const s = makeSled(0, { model: id }), rig = new Rig(s, kit, world, look, 0xffc233, horse), box = cargo(rig); expect(box.visible).toBe(false); expect(box.parent).toBe(rig.rider.parent); expect(box.position.z).toBeGreaterThan(rig.rider.position.z);
    rig.group.updateMatrixWorld(true); const flat = rig.group.worldToLocal(box.getWorldPosition(new THREE.Vector3())); expect(flat.y).toBeGreaterThan(0.3); expect(flat.y).toBeLessThan(3.2); rig.dispose();
  }
});
