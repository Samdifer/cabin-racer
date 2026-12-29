import { expect, test } from "bun:test";
import { buyMeal, MEALS } from "../src/counter";
import { Logbook, type Pack } from "../src/logbook";
import { burnChance, butcher, cook, cooking, dress, eat, GAME, harvest, loadGame, pantry, pantryIn, SPECIES, tag, takeSnack } from "../src/pantry";

const rider = (saved: object = {}): Pack => new Logbook({ packs: [saved] }).packs[0];
const reload = (p: Pack) => rider(JSON.parse(JSON.stringify(p)));
const refused = (p: Pack, act: () => unknown, no: unknown = false) => {
  const before = structuredClone(pantry(p));
  expect(act()).toBe(no);
  expect(pantry(p)).toEqual(before);
};
const none = { raw: 0, cooked: 0, burnt: 0 };

test("one animal goes from tag to table, and every step survives a reload", () => {
  let p = rider();
  expect(tag(p, "elk")).toBe(true); p = reload(p);
  expect(pantry(p).hunt).toEqual({ step: "tag", species: "elk" });
  expect(harvest(p, "elk", 1234.5, -4248)).toBe(true); p = reload(p);
  expect(pantry(p).hunt).toEqual({ step: "down", species: "elk", x: 1234.5, z: -4248 });
  expect(dress(p)).toBe(true); p = reload(p);
  expect(pantry(p).hunt).toEqual({ step: "dressed", species: "elk" });
  expect(loadGame(p)).toBe(true); p = reload(p);
  expect(pantry(p).hunt).toEqual({ step: "loaded", species: "elk" });
  expect(butcher(p)).toBe(GAME.elk.portions); p = reload(p);
  expect(pantry(p).hunt).toBeUndefined();
  expect(pantry(p).meat).toEqual({ elk: { ...none, raw: GAME.elk.portions }, bear: none, antelope: none });
  expect(cook(p, "elk", 0.99)).toBe("cooked");
  expect(cook(p, "elk", 0)).toBe("burnt"); p = reload(p);
  expect(pantry(p).meat.elk).toEqual({ raw: GAME.elk.portions - 2, cooked: 1, burnt: 1 });
  expect(pantry(p).xp).toBe(GAME.elk.xp);
  const meal = { seconds: 0 };
  expect(eat(p, "elk", meal)).toBe(true); p = reload(p);
  expect(meal.seconds).toBe(GAME.elk.seconds);
  expect(pantry(p).meat.elk).toEqual({ raw: GAME.elk.portions - 2, cooked: 0, burnt: 1 });
});

test("each step takes only its own action, so nothing is skipped or done twice", () => {
  const actions = { harvest: (p: Pack) => harvest(p, "bear", 5386, -3084), dress, load: loadGame, butcher };
  const order = ["none", "tag", "down", "dressed", "loaded"], next = { tag: "harvest", down: "dress", dressed: "load", loaded: "butcher" };
  for (const step of order) for (const [name, act] of Object.entries(actions)) {
    const p = rider({ pantry: { hunt: { step, species: "bear", x: 5386, z: -3084 } } });
    if (next[step as keyof typeof next] === name) expect(act(p), `${name} at ${step}`).toBe(name === "butcher" ? GAME.bear.portions : true);
    else refused(p, () => act(p), name === "butcher" ? 0 : false);
  }
});

test("a rider holds one tag, and can swap or return it only before the kill", () => {
  const p = rider();
  refused(p, () => tag(p, null));
  expect(tag(p, "elk")).toBe(true);
  refused(p, () => tag(p, "elk"));
  expect(tag(p, "bear")).toBe(true);
  expect(pantry(p).hunt).toEqual({ step: "tag", species: "bear" });
  expect(tag(p, null)).toBe(true);
  expect(pantry(p).hunt).toBeUndefined();
  tag(p, "bear");
  refused(p, () => harvest(p, "elk", 0, 0));
  refused(p, () => harvest(p, "bear", NaN, 0));
  refused(p, () => harvest(p, "bear", 1234, -4248));
  expect(harvest(p, "bear", 5386, -3084)).toBe(true);
  for (const act of [() => {}, dress, loadGame]) {
    act(p);
    refused(p, () => tag(p, null)); refused(p, () => tag(p, "elk")); refused(p, () => harvest(p, "bear", 5, 5));
  }
  butcher(p);
  expect(tag(p, "antelope")).toBe(true);
  expect(pantry(p).meat.bear.raw).toBe(GAME.bear.portions);
});

test("the two riders keep separate food", () => {
  const { packs: [a, b] } = new Logbook(null);
  tag(a, "elk"); takeSnack(a);
  expect(pantry(b)).toEqual({ meat: { elk: none, bear: none, antelope: none }, snacks: 0, xp: 0 });
});

test("cooking uses one raw portion at a time and pays XP only for good ones", () => {
  const p = rider({ pantry: { meat: { antelope: { raw: 2 } } } });
  refused(p, () => cook(p, "elk", 0.99), null);
  expect(cook(p, "antelope", 0)).toBe("burnt");
  expect(pantry(p).xp).toBe(0);
  expect(cook(p, "antelope", 0.99)).toBe("cooked");
  expect(pantry(p).xp).toBe(GAME.antelope.xp);
  refused(p, () => cook(p, "antelope", 0.99), null);
});

test("levels rise with XP, and every new level burns less until nothing burns", () => {
  expect(cooking(0).level).toBe(1);
  let xp = 0, levels = 1;
  for (let at = cooking(0); at.next !== null; at = cooking(xp)) {
    const was = SPECIES.map(s => burnChance(xp, s));
    expect(cooking(at.next - 1).level).toBe(at.level);
    xp = at.next; levels++;
    expect(cooking(xp).level).toBe(at.level + 1);
    const now = SPECIES.map(s => burnChance(xp, s));
    now.forEach((c, i) => expect(c).toBeLessThanOrEqual(was[i]));
    expect(now.reduce((a, c) => a + c)).toBeLessThan(was.reduce((a, c) => a + c));
  }
  expect(levels).toBeGreaterThan(3);
  for (const s of SPECIES) {
    expect(burnChance(0, s)).toBeGreaterThan(0); expect(burnChance(0, s)).toBeLessThan(1);
    expect(burnChance(xp, s)).toBe(0); expect(burnChance(1e9, s)).toBe(0);
    expect(cook(rider({ pantry: { xp, meat: { [s]: { raw: 1 } } } }), s, 0)).toBe("cooked");
  }
});

test("only cooked food is eaten, and never on top of a meal from any kitchen", () => {
  const p = rider({ balance: 500, pantry: { snacks: 1, meat: { bear: { raw: 1, burnt: 1 }, elk: { cooked: 2 } } } }), meal = { seconds: 0 };
  refused(p, () => eat(p, "bear", meal));
  expect(meal.seconds).toBe(0);
  expect(buyMeal(p, meal, MEALS[0])).toBe(true);
  refused(p, () => eat(p, "elk", meal)); refused(p, () => eat(p, "snack", meal));
  expect(meal.seconds).toBe(MEALS[0].seconds);
  meal.seconds = 0;
  expect(eat(p, "elk", meal)).toBe(true);
  expect(buyMeal(p, meal, MEALS[0])).toBe(false);
  expect(p.balance).toBe(500 - MEALS[0].cost);
});

test("a full pocket of free snacks is still worth less than the cheapest meal", () => {
  let p = rider(), taken = 0, seconds = 0;
  while (taken < 50 && takeSnack(p)) taken++;
  expect(taken).toBeGreaterThan(0);
  refused(p, () => takeSnack(p));
  p = reload(p);
  expect(pantry(p).snacks).toBe(taken);
  for (let i = 0; i < taken; i++) { const meal = { seconds: 0 }; expect(eat(p, "snack", meal)).toBe(true); expect(meal.seconds).toBeGreaterThan(0); seconds += meal.seconds; }
  refused(p, () => eat(p, "snack", { seconds: 0 }));
  expect(seconds).toBeLessThan(Math.min(...MEALS.map(m => m.seconds)));
});

test("packs from before the pantry load unchanged, even after someone looks inside", () => {
  const old = { balance: 40, rod: 1, light: true, cocoa: true, rifle: true }, p = rider(old);
  expect(p as object).toEqual(old);
  expect("pantry" in p).toBe(false);
  pantry(p);
  expect("pantry" in reload(p)).toBe(false);
});

test("a damaged save loses only its damaged parts", () => {
  for (const raw of [undefined, null, 7, "elk", [], {}, { meat: [], snacks: "2", xp: -5 }, { meat: { moose: { raw: 9 } } }]) expect(pantryIn(raw)).toBeUndefined();
  for (const hunt of [
    "tag", { step: "tag" }, { step: "tag", species: "moose" }, { step: "tag", species: "toString" }, { step: "tag", species: ["elk"] }, { step: "butchered", species: "elk" },
    { step: "down", species: "elk", x: 1e9, z: 0 }, { step: "down", species: "elk", x: 5386, z: -3084 },
    { step: "down", species: "elk" }, { step: "down", species: "elk", x: "1", z: 2 }, { step: "down", species: "elk", x: 1, z: null }, { step: "down", species: "elk", x: Infinity, z: 2 },
  ]) expect(pantryIn({ hunt, xp: 30 }), JSON.stringify(hunt)).toEqual({ meat: { elk: none, bear: none, antelope: none }, snacks: 0, xp: 30 });
  expect(pantryIn({
    hunt: { step: "loaded", species: "elk", x: 3, z: 4, extra: 1 }, snacks: 1e6, xp: 2.5, junk: true,
    meat: { elk: { raw: -1, cooked: 2, burnt: "3" }, bear: { raw: 1.5, burnt: 4 }, antelope: null, moose: { raw: 9 } },
  })).toEqual({ hunt: { step: "loaded", species: "elk" }, meat: { elk: { ...none, cooked: 2 }, bear: { ...none, burnt: 4 }, antelope: none }, snacks: 0, xp: 0 });
});
