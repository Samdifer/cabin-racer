import { expect, test } from "bun:test";
import { Fishing } from "../src/fishing";
import { Logbook, buy, equip } from "../src/logbook";
import { clock } from "../src/util";

test("finish times carry rounded hundredths into the next minute", () => {
  let elapsed = 0;
  for (let frame = 0; frame < 7200; frame++) elapsed += 1 / 120;
  expect(clock(elapsed)).toBe("1:00.00");
  expect(clock(59.994)).toBe("0:59.99");
  expect(clock(239.999)).toBe("4:00.00");
  expect(clock(600.125)).toBe("10:00.13");
});

test("a rider can switch owned rods after reloading without spending twice", () => {
  const before = new Logbook({ packs: [{ balance: 3500 }] }), p = before.packs[0];
  expect(equip(p, 1)).toBe(false);
  expect(buy(p, 1)).toBe(true);
  const left = p.balance;
  expect(equip(p, 0)).toBe(true);
  const after = new Logbook(JSON.parse(JSON.stringify(before))).packs[0];
  expect(after.rod).toBe(0);
  expect(buy(after, 1)).toBe(false);
  expect(equip(after, 1)).toBe(true);
  expect(after.balance).toBe(left);
  expect(equip(after, 2)).toBe(false);
});

test("achievements count unique finds and recover prior progress from a saved log", () => {
  const b = new Logbook(null), badges = (book: Logbook) => book.achievements(["Hawk","Eagle"], ["Trout"], ["Moose"]);
  expect(badges(b).some(a => a.earned)).toBe(false);
  for (const track of ["valley", "park", "creek"]) b.discover({track, name:"Hawk", x:0, z:0});
  b.record({track:"valley", route:"Free ride", name:"Sam", points:3000, time:0});
  const before = badges(b).filter(a => a.earned).map(a => a.title);
  expect(before).toEqual(["High score","Trail scout"]);
  b.record({track:"valley",route:"Ring race",name:"Sam",points:100,time:89});
  b.discover({track:"valley",name:"Eagle",x:0,z:0});
  const after = badges(new Logbook(JSON.parse(JSON.stringify(b))));
  expect(after.filter(a => a.earned).map(a => a.title)).toEqual(["First tracks","Through the clouds", ...before, "Sharp eyes"]);
});

test("a bite needs a hook and a fight needs both lifting and letting go", () => {
  for (const action of ["ignore", "hold", "release", "track"]) {
    const g = new Fishing(0, () => .44);
    for (let i = 0; i < 1400; i++) g.step(1/60, action !== "ignore" && g.phase === "bite", action === "hold" || (action === "track" && g.depth + .1 * g.velocity < g.fish));
    expect(g.phase, action).toBe(action === "track" ? "landed" : "lost");
  }
});
function bite() {
  const g = new Fishing(0, () => .44);
  for (let i = 0; i < 300 && g.phase === "wait"; i++) g.step(1/60, false, false);
  expect(g.phase).toBe("bite");
  return g;
}
test("a hook 4.5 seconds after the bite still catches and one after 5.5 seconds is too late", () => {
  for (const [delay, phase] of [[4.5, "fight"], [5.5, "lost"]] as const) {
    const g = bite();
    for (let i = 0; i < delay * 60; i++) g.step(1/60, false, false);
    g.step(1/60, true, false);
    expect(g.phase, `${delay} s`).toBe(phase);
  }
});
test("a rider who loses the fish for the first four seconds can still land it", () => {
  const g = bite();
  g.step(1/60, true, false);
  for (let i = 0; i < 240; i++) g.step(1/60, false, false);
  expect(g.close).toBe(false);
  for (let i = 0; i < 720; i++) g.step(1/60, false, g.depth + .1 * g.velocity < g.fish);
  expect(g.phase).toBe("landed");
});
test("upgrading a rod unlocks catches and spends only that rider's balance", () => {
  const b = new Logbook({ packs: [{ balance: 2300 }, { balance: -8, rod: 12 }] });
  expect(b.packs[1]).toEqual({ balance: 0, rod: 0, light: false });
  expect(buy(b.packs[1], 1)).toBe(false);
  expect(buy(b.packs[0], 1)).toBe(true);
  expect(buy(b.packs[0], 1)).toBe(false);
  expect(buy(b.packs[0], 2)).toBe(false);
  expect(b.packs[0].balance).toBe(1550);
  expect([0, 1, 2].map(rod => new Fishing(rod, () => .99).species)).toEqual([1, 2, 3]);
});
test("the rifle and the vehicle weapons are saved apart, for one rider at a time", () => {
  const b = new Logbook({ packs: [{ balance: 40, light: true, cocoa: true }, { rod: 1 }] }), old = structuredClone(b.packs), reload = () => new Logbook(JSON.parse(JSON.stringify(b))).packs;
  expect(old).toEqual([{ balance: 40, rod: 0, light: true, cocoa: true }, { balance: 0, rod: 1, light: false }]);
  b.packs[0].rifle = true; expect(reload()).toEqual([{ ...old[0], rifle: true }, old[1]]);
  b.packs[1].mounts = true; expect(reload()).toEqual([{ ...old[0], rifle: true }, { ...old[1], mounts: true }]);
});
test("only a real true in the save gives a rider the rifle or the vehicle weapons", () => {
  for (const fake of [false, 1, "true", null, {}, [true]]) expect(new Logbook({ packs: [{ rifle: fake, mounts: fake }, { rifle: fake, mounts: true }] }).packs).toEqual([{ balance: 0, rod: 0, light: false }, { balance: 0, rod: 0, light: false, mounts: true }]);
  expect(new Logbook({ rifle: true, mounts: true, packs: [{ rifleOut: true, mountsOn: true }] }).packs[0]).toEqual({ balance: 0, rod: 0, light: false });
});
test("top times and scores survive reload, separate routes and exclude unfinished times", () => {
  const b = new Logbook(null);
  for (let i = 1; i <= 25; i++) b.record({track:"quay",route:"1 lap", name:"R"+i, points:i*100,time:60+i});
  b.record({track:"quay",route:"Free ride", name:"Rider",points:9000,time:0});
  const copy = new Logbook(JSON.parse(JSON.stringify(b)));
  expect(copy.top("quay","1 lap","time").map(r=>r.time)).toEqual([61,62,63,64,65,66,67,68,69,70]);
  expect(copy.top("quay","1 lap","points")[0].points).toBe(2500);
  expect(copy.top("quay","Free ride","time")).toEqual([]);
  expect(copy.top("valley","1 lap","points")).toEqual([]);
});
test("the guide remembers the biggest catch at its own hole on each map", () => {
  const b = new Logbook(null);
  for (const inches of [8,15,12]) b.discover({name:"Rainbow trout",track:"quay",x:inches,z:3,inches});
  b.discover({name:"Rainbow trout",track:"valley",x:7,z:4,inches:19});
  expect(new Logbook(JSON.parse(JSON.stringify(b))).finds.map(f=>f.x)).toEqual([15,7]);
});
