import { expect, test } from "bun:test";
import { lapKey, lapRoute, localRoutes, routeName, currentNormalRoute } from "../src/laps";
import { FAST, Logbook } from "../src/logbook";
import { MAPS } from "../src/valley";

const LONGER = ["lake", "iceway", "canyon"] as const, CLASSES = ["", FAST];

test("a very fast lap of the older course stays on view and never beats a run of today's course", () => {
  for (const track of LONGER) for (const kind of CLASSES) for (const laps of [1, 2, 3, 5]) {
    const old = laps === 1 ? "1 lap" : `${laps} laps`, route = lapRoute(track, laps) + kind;
    const book = new Logbook({ runs: [{ track, route: old + kind, name: "Old", points: 900_000, time: 1 }] });
    book.record({ track, route, name: "New", points: 100, time: 90 });
    const after = new Logbook(JSON.parse(JSON.stringify(book)));
    for (const by of ["time", "points"] as const) {
      expect(after.top(track, route, by).map(r => r.name)).toEqual(["New"]);
      expect(after.top(track, old + kind, by).map(r => [r.name, r.time, r.points])).toEqual([["Old", 1, 900_000]]);
    }
    expect(route).toBe(`${old} · long${kind}`);
    expect(routeName(track, old + kind)).toBe(`Classic · ${old}${kind}`);
    expect(routeName(track, route)).toBe(old + kind);
  }
});

test("only the three longer maps start a new saved best, and every other map keeps its key", () => {
  expect(Object.fromEntries(MAPS.map(m => [m.id, lapKey(m.id)]))).toEqual({
    quay: "lap", creek: "lap-creek", timber: "lap-timber", sand: "lap-sand", park: "lap-park", real: "lap-real", valley: "lap-valley",
    lake: "lap-lake-long", iceway: "lap-iceway-long", canyon: "lap-canyon-long",
  });
  expect([lapRoute("quay", 1), lapRoute("valley", 3), currentNormalRoute("real", "Park circuit"), currentNormalRoute("valley", "Ring race")]).toEqual(["1 lap", "3 laps", "Park circuit", "Ring race"]);
});

test("a run of the older course still counts for the achievements", () => {
  const earned = new Logbook({ runs: [{ track: "canyon", route: "1 lap", name: "Old", points: 2500, time: 30 }] }).achievements([], [], []).filter(a => a.earned).map(a => a.title);
  expect(earned).toEqual(expect.arrayContaining(["First tracks", "High score"]));
});

test("this browser's leaderboard opens on today's course, also before anybody has finished it", () => {
  const run = (track: string, route: string) => ({ track, route, name: "Sam", points: 1, time: 60 });
  const old = [run("lake", "1 lap"), run("lake", "1 lap" + FAST), run("quay", "1 lap")];
  expect(localRoutes(old, "lake", false, 3)).toEqual(["3 laps · long", "1 lap"]);
  expect(localRoutes(old, "lake", true, 3)).toEqual(["3 laps · long · 500 mph", "1 lap · 500 mph"]);
  expect(localRoutes([...old, run("lake", "5 laps · long")], "lake", false, 3)).toEqual(["5 laps · long", "1 lap"]);
  expect(localRoutes(old, "quay", false, 3)).toEqual(["1 lap"]);
  expect(localRoutes(old, "canyon", false, 3)).toEqual([]);
});

test("changing the map moves the choice to today's course and back", () => {
  expect([currentNormalRoute("lake", "2 laps"), currentNormalRoute("lake", "2 laps · 500 mph"), currentNormalRoute("canyon", "2 laps · long"), currentNormalRoute("quay", "2 laps · long · 500 mph")])
    .toEqual(["2 laps · long", "2 laps · long", "2 laps · long", "2 laps"]);
});
