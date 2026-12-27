import { expect, test } from "bun:test";
import { KINDS } from "../../src/birds";
import { PARK as PARK_RUN } from "../../src/downhill";
import { FISH as GAME_FISH, RODS } from "../../src/fishing";
import { mammals } from "../../src/gear";
import { FAST as GAME_FAST, Logbook } from "../../src/logbook";
import { ROUTES as GAME_ROUTES } from "../../src/real";
import { cleanName as gameName } from "../../src/rider";
import { MAPS } from "../../src/valley";
import { bearerMatches } from "../convex/bearer";
import {
  advance, type ArcadeEvent, BADGES, beats, BIRDS, boardKey, cleanName, MAX_CLOCK_AHEAD_MS, COURSES, FAST, FISH, FREE, MAMMALS, MAX_POINTS, MAX_TIME_MS,
  ordersFor, PARK, parseCall, parseRequest, type RiderState, SPECIES, TRACKS,
} from "../convex/contract";

const NOW = Date.UTC(2026, 11, 25), owner = "0123456789abcdef".repeat(4);
const post = (event: unknown, more: object = {}) => parseRequest({ op: "post", seat: 0, name: "Sam", event, ...more }, NOW);
const finish = { kind: "finish", track: "quay", route: "1 lap", timeMs: 61_250, points: -250 } as const;
const play = (events: ArcadeEvent[], from: RiderState | null = null, name = "Sam") =>
  events.reduce<RiderState | null>((rider, e) => advance(rider, name, e), from)!;

test("the catalog is the game's own", () => {
  expect([...TRACKS].sort()).toEqual(MAPS.map(m => m.id).sort());
  expect(TRACKS.flatMap((t): readonly string[] => COURSES[t])).toHaveLength(114);
  expect<readonly string[]>(COURSES.real).toEqual([...Object.values(GAME_ROUTES), PARK_RUN, "Ring race", "Free ride", ...[...Object.values(GAME_ROUTES), "Ring race"].map(r => r + GAME_FAST)]);
  expect<string>(FAST).toBe(GAME_FAST);
  expect<readonly string[]>(FISH).toEqual(GAME_FISH);
  expect<readonly string[]>(MAMMALS).toEqual(mammals);
  expect<readonly string[]>(BIRDS).toEqual(KINDS.map(k => k.name));
  expect(SPECIES).toHaveLength(21);
  expect<readonly string[]>(BADGES).toEqual(new Logbook(null).achievements([], [], []).map(a => a.title));
});

test("each human earns the badges the local logbook would give", () => {
  const steps: ArcadeEvent[] = [
    { kind: "finish", track: "quay", route: FREE, timeMs: 0, points: 2499 },
    { kind: "finish", track: "real", route: PARK, timeMs: 40_000, points: 0 },
    { kind: "finish", track: "quay", route: FREE, timeMs: 0, points: 2500 },
    { kind: "finish", track: "quay", route: "1 lap", timeMs: 60_000, points: -100 },
    { kind: "finish", track: "valley", route: "Ring race", timeMs: 90_000, points: 100 },
    ...SPECIES.map((species, i): ArcadeEvent => ({ kind: "discover", track: TRACKS[Math.floor(i / 8)], species })),
    { kind: "upgrade", rod: 1 },
  ];
  const book = new Logbook(null);
  let rider: RiderState | null = null;
  for (const e of steps) {
    if (e.kind === "finish") book.record({ track: e.track, route: e.route, name: "Sam", points: e.points, time: e.timeMs / 1000 });
    if (e.kind === "discover") book.discover({ track: e.track, name: e.species, x: 0, z: 0 });
    if (e.kind === "upgrade") book.packs[0].rod = e.rod;
    rider = advance(rider, "Sam", e);
    const local = book.achievements(KINDS.map(k => k.name), GAME_FISH, mammals).filter(a => a.earned).map(a => a.title);
    expect<string[]>(rider.badges).toEqual(local);
  }
  expect(rider!.badges).toEqual([...BADGES]);
  expect(RODS).toHaveLength(3);
});

test("a 500 mph race is a course of its own, and its badges are the same", () => {
  for (const t of TRACKS) {
    const plain = COURSES[t].filter(r => !r.endsWith(FAST));
    expect<string[]>(COURSES[t].filter(r => r.endsWith(FAST))).toEqual(plain.filter(r => r !== FREE && r !== PARK).map(r => r + FAST));
  }
  const ring = `Ring race${FAST}` as const;
  expect(post({ ...finish, track: "valley", route: ring })).toMatchObject({ event: { route: ring } });
  expect(post({ ...finish, track: "quay", route: ring })).toBeNull();
  expect(post({ ...finish, route: `Free ride${FAST}` })).toBeNull();
  const book = new Logbook(null);
  book.record({ track: "valley", route: ring, name: "Sam", points: 0, time: 90 });
  const local = book.achievements(KINDS.map(k => k.name), GAME_FISH, mammals).filter(a => a.earned).map(a => a.title);
  expect(local).toContain("Through the clouds");
  expect<string[]>(play([{ kind: "finish", track: "valley", route: ring, timeMs: 90_000, points: 0 }]).badges).toEqual(local);
});

test("a retry leaves the rider untouched, and late or repeated events end the same", () => {
  const events: ArcadeEvent[] = [
    finish, { kind: "discover", track: "quay", species: "Moose" }, { kind: "discover", track: "creek", species: "Moose" },
    { kind: "upgrade", rod: 2 }, { kind: "upgrade", rod: 1 }, { kind: "name", editedAt: 50 },
  ];
  const once = play(events);
  expect(once).toMatchObject({ rod: 2, badges: ["First tracks", "Tackle box"] });
  expect(once.finds).toHaveLength(2);
  for (const e of events) expect(advance(once, "Sam", e)).toBe(once);
  const backwards = play([...events].reverse());
  expect({ ...backwards, finds: [...backwards.finds].reverse() }).toEqual(once);
});

test("only a newer edit renames a rider", () => {
  const first = play([finish], null, "Player 1"), named = play([{ kind: "name", editedAt: 200 }], first, "Juniper");
  expect(named.name).toBe("Juniper");
  expect(play([{ ...finish, timeMs: 50_000 }], named, "Player 1").name).toBe("Juniper");
  expect(play([{ kind: "name", editedAt: 100 }], named, "Old").name).toBe("Juniper");
  expect(play([{ kind: "name", editedAt: 201 }], named, "New").name).toBe("New");
});

test("each board keeps its own best run and breaks ties with the other number", () => {
  const run = { timeMs: 60_000, points: 100 };
  for (const order of ["time", "points"] as const) expect(beats(order, run, { ...run })).toBe(false);
  expect(beats("time", { timeMs: 59_999, points: -500 }, run)).toBe(true);
  expect(beats("time", { timeMs: 60_000, points: 101 }, run)).toBe(true);
  expect(beats("time", { timeMs: 60_001, points: 9000 }, run)).toBe(false);
  expect(beats("points", { timeMs: 99_000, points: 101 }, run)).toBe(true);
  expect(beats("points", { timeMs: 59_999, points: 100 }, run)).toBe(true);
  expect(beats("points", { timeMs: 5_000, points: 99 }, run)).toBe(false);
  const keys = TRACKS.flatMap(t => COURSES[t].flatMap(r => ordersFor(r).map(o => boardKey(o, t, r))));
  expect(new Set(keys).size).toBe(221);
  expect(keys.filter(k => !k.includes(FAST))).toHaveLength(115);
});

test("the longer courses get 48 boards of their own, and the boards of the older courses keep their keys", () => {
  const longer = ["lake", "iceway", "canyon"] as const, laps = ["1 lap", "2 laps", "3 laps", "5 laps"];
  const keys = new Set(TRACKS.flatMap(t => COURSES[t].flatMap(r => ordersFor(r).map(o => boardKey(o, t, r)))));
  const wanted = (suffix: string) => longer.flatMap(t => laps.flatMap(l => ["", " · 500 mph"].flatMap(kind => ["time", "points"].map(o => `v1/${o}/${t}/${l}${suffix}${kind}`))));
  const older = wanted(""), newer = wanted(" · long");
  expect(new Set([...older, ...newer]).size).toBe(96);
  expect([...older, ...newer].filter(k => !keys.has(k))).toEqual([]);
  expect([...keys].filter(k => k.includes("long"))).toHaveLength(48);
  for (const track of TRACKS) for (const kind of ["", " · 500 mph"]) {
    const isLonger = longer.some(t => t === track), route = `1 lap · long${kind}`;
    expect(post({ ...finish, track, route }) !== null).toBe(isLonger);
    expect(parseRequest({ op: "board", order: "time", track, route }, NOW) !== null).toBe(isLonger);
  }
  expect(post({ ...finish, track: "lake", route: "1 lap · 500 mph · long" })).toBeNull();
});

test("whole, exact requests are accepted", () => {
  expect(parseRequest({ op: "me" }, NOW)).toEqual({ op: "me" });
  expect(post(finish, { seat: 1, name: "  Sam \n the   very long name" })).toEqual({ op: "post", seat: 1, name: "Sam the very l", event: finish });
  expect(post({ kind: "name", editedAt: NOW + MAX_CLOCK_AHEAD_MS })).not.toBeNull();
  expect(parseRequest({ op: "board", order: "achievements" }, NOW)).toEqual({ op: "board", order: "achievements" });
  for (const track of TRACKS) for (const route of COURSES[track]) {
    expect(post({ ...finish, track, route, timeMs: route === FREE ? 0 : 60_000 })).not.toBeNull();
    expect(parseRequest({ op: "board", order: "points", track, route }, NOW)).toEqual({ op: "board", order: "points", track, route });
    expect(parseRequest({ op: "board", order: "time", track, route }, NOW) === null).toBe(route === FREE);
  }
});

test("anything else is refused", () => {
  const events: unknown[] = [
    null, [], "finish", {}, { kind: "finish" }, { ...finish, extra: 1 }, { ...finish, kind: "name" },
    { ...finish, track: "constructor" }, { ...finish, track: "moon" }, { ...finish, route: "4 laps" }, { ...finish, route: "Ring race" },
    { ...finish, timeMs: 0 }, { ...finish, timeMs: -1 }, { ...finish, timeMs: 61.25 }, { ...finish, timeMs: "61250" }, { ...finish, timeMs: MAX_TIME_MS + 1 },
    { ...finish, timeMs: NaN }, { ...finish, points: 0.5 }, { ...finish, points: MAX_POINTS + 1 }, { ...finish, points: null },
    { ...finish, route: FREE }, { kind: "discover", track: "quay", species: "Yeti" }, { kind: "discover", track: "moon", species: "Moose" },
    { kind: "upgrade", rod: 0 }, { kind: "upgrade", rod: 3 }, { kind: "name", editedAt: 0 }, { kind: "name", editedAt: NOW + MAX_CLOCK_AHEAD_MS + 1 },
  ];
  for (const e of events) expect(post(e), JSON.stringify(e)).toBeNull();
  for (const more of [{ seat: 2 }, { seat: "0" }, { name: 5 }, { name: "a".repeat(257) }, { owner }, { op: "board" }]) expect(post(finish, more), JSON.stringify(more)).toBeNull();
  for (const r of [undefined, null, [], { op: "all" }, { op: "me", owner }, { op: "board" }, { op: "board", order: "time" }, { op: "board", order: "achievements", track: "quay", route: "1 lap" }])
    expect(parseRequest(r, NOW), JSON.stringify(r)).toBeNull();
});

test("a negative zero cannot make a third seat or a second kind of nothing", () => {
  const parsed = parseRequest(JSON.parse('{"op":"post","seat":-0,"name":"Sam","event":{"kind":"finish","track":"quay","route":"Free ride","timeMs":-0,"points":-0}}'), NOW);
  if (parsed?.op !== "post" || parsed.event.kind !== "finish") throw Error("refused");
  for (const n of [parsed.seat, parsed.event.timeMs, parsed.event.points]) expect(Object.is(n, 0)).toBe(true);
});

test("names match the game's rule and are safe to store", () => {
  for (const s of ["Sam", "  Sam   the very long name ", `${"a".repeat(13)}🛷🛷`, "Zoë O'Neil", ""]) expect(cleanName(s)).toBe(gameName(s));
  expect(cleanName("a\ud800b\u0000c\u202Ed")).toBe("a b c d");
  expect(post(finish, { seat: 1, name: "  " })).toMatchObject({ name: "Player 2" });
});

test("invisible names fall back to the seat and joined emoji survive", () => {
  for (const name of ["\u200B", "\u061C\u200E\u200F", "\u2060\u202E", "\u200D\uFE0F", "\u00AD"]) {
    expect(post(finish, { name })).toMatchObject({ name: "Player 1" });
  }
  expect(cleanName("Sam\u061C\u200FM")).toBe("Sam M");
  expect(cleanName("Skier 👩‍🔧")).toBe("Skier 👩‍🔧");
});

test("a call needs the server's owner beside the request", () => {
  expect(parseCall({ owner, request: { op: "me" } }, NOW)).toEqual({ owner, request: { op: "me" } });
  for (const bad of [{ request: { op: "me" } }, { owner: owner.toUpperCase(), request: { op: "me" } }, { owner: owner + "\n", request: { op: "me" } }, { owner: owner.slice(1), request: { op: "me" } }, { owner, request: { op: "me" }, more: 1 }, { owner, request: null }])
    expect(parseCall(bad, NOW), JSON.stringify(bad)).toBeNull();
});

test("only the whole secret opens the door", async () => {
  expect(await bearerMatches("Bearer correct horse", "correct horse")).toBe(true);
  for (const header of [null, "", "Bearer ", "correct horse", "Bearer correct hors", "Bearer correct horsey", "bearer correct horse"])
    expect(await bearerMatches(header, "correct horse"), String(header)).toBe(false);
  expect(await bearerMatches("Bearer ", "")).toBe(false);
});
