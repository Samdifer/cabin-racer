import { expect, test } from "bun:test";
import { atButcher, fieldAction, fieldNote, nextStop, travel } from "../src/expedition";
import { GROUNDS, groundAt } from "../src/grounds";
import { Logbook, type Pack } from "../src/logbook";
import { butcher, cook, eat, GAME, harvest, SPECIES, tag } from "../src/pantry";

const stops = { visitor: { x: 1995, z: -2625 }, butcher: { x: 2726, z: -2304 } };
const resume = (p: Pack) => new Logbook({ packs: [JSON.parse(JSON.stringify(p))] }).packs[0];
const sled = () => ({ x: 0, z: 0, y: 2, dead: 0, parked: true, buried: false });

test("game grounds are disjoint and the guide never points a tag to a different species", () => {
  for (const g of GROUNDS) {
    for (const p of GROUNDS) if (p !== g) expect(Math.hypot(g.x - p.x, g.z - p.z)).toBeGreaterThan(g.radius + p.radius);
    expect(groundAt(g)).toBe(g);
    expect(groundAt({ x: g.x + g.radius + 1, z: g.z })).toBeUndefined();
    const pack = new Logbook(null).packs[0];
    tag(pack, g.species);
    expect(nextStop(pack, g)).toBe("cabin");
    pack.rifle = true;
    expect(nextStop(pack, g)).toBe(g);
    expect(fieldNote(pack, g, true, true, true)).toContain("Unit " + g.unit);
    for (const s of SPECIES) if (s !== g.species) {
      tag(pack, s);
      expect(fieldNote(pack, g, true, true, true)).toContain("Wrong area");
    }
  }
  for (const p of [stops.butcher, stops.visitor, { x: 0, z: 0 }]) expect(groundAt(p)).toBeUndefined();
});

for (const species of SPECIES) test(`${species} from the marked ground to the butcher, then to a meal across reloads`, () => {
  const own = sled(), at = { ...stops.visitor, y: 3 };
  let pack = new Logbook(null).packs[0];
  pack.rifle = true;
  tag(pack, species);
  pack = resume(pack);
  const where = nextStop(pack, at)!;
  if (typeof where === "string") throw Error("missing ground");
  const goal = travel(where, stops, pack, own)!;
  expect(groundAt(goal)?.species).toBe(species);
  expect(harvest(pack, species, goal.x, goal.z)).toBe(true);
  pack = resume(pack);
  expect(nextStop(pack, at)).toBe("harvest");
  expect(fieldAction(pack, at, own, true)).toBeUndefined();
  at.x = goal.x; at.z = goal.z;
  const dress = fieldAction(pack, at, own, true)!;
  at.z += 15;
  expect(dress.take()).toBe(false);
  at.z = goal.z;
  expect(dress.take()).toBe(true);
  expect(dress.take()).toBe(false);
  pack = resume(pack);
  expect(nextStop(pack, at)).toBe("sled");
  expect(fieldAction(pack, at, own, true)).toBeUndefined();
  Object.assign(own, at);
  expect(fieldAction(pack, at, own, false)).toBeUndefined();
  const load = fieldAction(pack, at, own, true)!;
  own.buried = true;
  expect(load.take()).toBe(false);
  own.buried = false; own.parked = false;
  expect(load.take()).toBe(false);
  own.parked = true;
  expect(load.take()).toBe(true);
  expect(load.take()).toBe(false);
  pack = resume(pack);
  expect(nextStop(pack, at)).toBe("butcher");
  expect(atButcher(own, stops)).toBe(false);
  Object.assign(own, stops.butcher);
  expect(atButcher(own, stops)).toBe(true);
  expect(butcher(pack)).toBe(GAME[species].portions);
  expect(butcher(pack)).toBe(0);
  pack = resume(pack);
  expect(nextStop(pack, at)).toBeUndefined();
  expect(cook(pack, species, 0.85)).toBe("cooked");
  expect(eat(pack, species, { seconds: 0 })).toBe(true);
  expect(resume(pack).pantry?.meat[species].raw).toBe(GAME[species].portions - 1);
});
