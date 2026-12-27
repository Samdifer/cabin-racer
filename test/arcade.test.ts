import { expect, test } from "bun:test";
import { COURSES, TRACKS, FAST, LONG, PARK, parseRequest, type ArcadeRequest, type MeReply } from "../arcade/convex/contract";
import { Arcade, coursesFor, Lost, latestOnly } from "../src/arcade";
import { isClassic, lapRoute, LONG as GAME_LONG } from "../src/laps";
import { saveKey } from "../src/session";

const TAG = "0123456789abcdef".repeat(2), OTHER = "f".repeat(32), NOW = 1_800_000_000_000;
test("a new arcade starts with its own rider settings and inventory, and standalone keeps both save keys", () => {
  const storage = new Map<string, string>();
  for (const key of ["cabin-racer", "cabin-racer-logbook"]) {
    storage.set(key, "standalone"); storage.set(saveKey(key, TAG), "returning");
    expect(storage.get(saveKey(key))).toBe("standalone");
    expect(storage.get(saveKey(key, OTHER))).toBeUndefined();
    expect(storage.get(saveKey(key, TAG))).toBe("returning");
  }
});

class Store {
  readonly map = new Map<string, string>();
  constructor(private readonly full = false) {}
  get length() { return this.map.size; }
  key(i: number) { return [...this.map.keys()][i] ?? null; }
  getItem(key: string) { return this.map.get(key) ?? null; }
  setItem(key: string, value: string) { if (this.full) throw new Error("full"); this.map.set(key, value); }
  removeItem(key: string) { this.map.delete(key); }
}

function world(storage = new Store(), tag = TAG) {
  const w = {
    storage, status: 200, retryAfter: "", now: NOW, names: ["Ana", "Ben"], riders: [null, null] as MeReply["riders"], calls: 0,
    got: [] as ArcadeRequest[], tags: [] as (string | null)[],
    posts: () => w.got.flatMap(r => r.op === "post" ? [r] : []),
    open: (as = tag) => new Arcade({
      tag: as, storage, now: () => w.now, name: seat => w.names[seat], changed: () => undefined,
      renamed: (seat, name) => { w.names[seat] = name; },
      fetch: async (url, init) => {
        expect(url).toBe("/api/arcade"); w.calls++;
        if (!w.status) throw new TypeError("no connection");
        if (w.status !== 200) return new Response("{}", { status: w.status, headers: w.retryAfter ? { "retry-after": w.retryAfter } : {} });
        const request = parseRequest(JSON.parse(String(init.body)), w.now);
        if (!request) return new Response("{}", { status: 400 });
        w.got.push(request); w.tags.push(new Headers(init.headers).get("x-arcade-tag"));
        return Response.json(request.op === "me" ? { riders: w.riders } : request.op === "post" ? { ok: true } : { rows: [] });
      },
    }),
  };
  return w;
}
const lap = { track: "quay", route: "3 laps", time: 61.2345, points: 900 };

test("a finish goes up in whole milliseconds, and a free ride never has a time", async () => {
  const w = world(), arcade = w.open();
  arcade.finish(0, lap); arcade.finish(1, { track: "real", route: PARK, time: 42.0004, points: -250 });
  arcade.finish(1, { track: "park", route: "Free ride", time: 0, points: 1200 });
  await arcade.kick();
  expect(w.posts().map(p => [p.seat, p.name, p.event])).toEqual(expect.arrayContaining([
    [0, "Ana", { kind: "finish", track: "quay", route: "3 laps", timeMs: 61235, points: 900 }],
    [1, "Ben", { kind: "finish", track: "real", route: PARK, timeMs: 42000, points: -250 }],
    [1, "Ben", { kind: "finish", track: "park", route: "Free ride", timeMs: 0, points: 1200 }],
  ]));
  expect([w.posts().length, arcade.pendingCount]).toEqual([3, 0]);
});

test("results from a lost connection wait in the browser and go up on the next visit", async () => {
  const w = world(); w.status = 0;
  const before = w.open(); before.finish(0, lap); before.upgrade(1, 2);
  await before.kick();
  expect([before.pendingCount, before.trouble]).toEqual([2, "offline"]);
  w.status = 200;
  const after = w.open(); expect(after.pendingCount).toBe(2);
  await after.kick();
  expect([w.posts().length, after.pendingCount, after.trouble]).toEqual([2, 0, null]);
});

test("a page from before the longer courses never sees their results, and this one sends all of them in order", async () => {
  const w = world(); w.status = 0;
  w.storage.map.set(`cabin-racer-outbox:${TAG}:${(NOW - 1000).toString(36).padStart(9, "0")}-old`, JSON.stringify({ op: "post", seat: 0, name: "Ana", event: { kind: "finish", track: "lake", route: "1 lap", timeMs: 16_000, points: 10 } }));
  const arcade = w.open(), routes = ["1 lap · long", "1 lap", "3 laps · long · 500 mph"];
  for (const route of routes) { arcade.finish(0, { ...lap, track: route === "1 lap" ? "quay" : "lake", route }); w.now += 1000; }
  await arcade.kick();
  expect(arcade.pendingCount).toBe(4);
  const seenByOldPage = [...w.storage.map].filter(([key]) => key.startsWith(`cabin-racer-outbox:${TAG}:`)).map(([, text]) => JSON.parse(text).event.route);
  expect(seenByOldPage).toEqual(["1 lap", "1 lap"]);
  w.status = 200;
  const next = w.open(), before = w.got.length; await next.kick();
  expect(w.got.slice(before).flatMap(r => r.op === "post" && r.event.kind === "finish" ? [r.event.route as string] : [])).toEqual(["1 lap", ...routes]);
  expect(next.pendingCount).toBe(0);
});

test("two open pages keep each other's results", async () => {
  const w = world(); w.status = 0;
  const a = w.open(), b = w.open(); a.finish(0, lap); b.finish(1, lap);
  await a.kick(); await b.kick();
  expect([a.pendingCount, b.pendingCount]).toEqual([2, 2]);
});

test("another pass never sends the results of the one before", async () => {
  const w = world(); w.status = 0;
  const old = w.open(); old.finish(0, lap); await old.kick();
  w.status = 200;
  const fresh = w.open(OTHER); await fresh.kick();
  expect([w.posts().length, fresh.pendingCount, old.pendingCount]).toEqual([0, 0, 1]);
  await old.kick();
  expect([w.posts().length, w.tags.at(-1)]).toEqual([1, TAG]);
});

test("a used-up pass or a changed browser keeps the results, and a refusal drops only that one", async () => {
  for (const [status, trouble] of [[401, "expired"], [409, "changed"], [503, "outage"], [403, "outage"]] as const) {
    const w = world(), arcade = w.open(); w.status = status;
    arcade.finish(0, lap); await arcade.kick();
    expect([arcade.pendingCount, arcade.trouble]).toEqual([1, trouble]);
  }
  for (const status of [400, 413, 415]) {
    const w = world(), arcade = w.open(); w.status = status;
    arcade.finish(0, lap); await arcade.kick();
    expect(arcade.pendingCount).toBe(0);
  }
});

test("a damaged entry is thrown away and the next one still goes up", async () => {
  const w = world(); w.storage.map.set(`cabin-racer-outbox:${TAG}:0`, "{broken"); w.storage.map.set(`cabin-racer-outbox:${TAG}:1`, '{"op":"me"}');
  const arcade = w.open(); arcade.finish(0, lap); await arcade.kick();
  expect([w.posts().length, arcade.pendingCount]).toEqual([1, 0]);
});

test("a busy arcade is left alone for as long as it asks", async () => {
  const w = world(), arcade = w.open(); w.status = 429; w.retryAfter = "30";
  arcade.finish(0, lap); await arcade.kick();
  const calls = w.calls; w.status = 200; w.now += 29_000; await arcade.kick();
  expect([w.calls, arcade.trouble]).toEqual([calls, "busy"]);
  w.now += 1_000; await arcade.kick();
  expect([w.posts().length, arcade.trouble]).toEqual([1, null]);
});

test("without room in the browser the results still go up", async () => {
  const w = world(new Store(true)), arcade = w.open(); arcade.finish(0, lap); arcade.rename(0); await arcade.kick();
  expect([w.posts().length, arcade.pendingCount]).toEqual([2, 0]);
});

test("a find in every frame goes up once for each rider and map", async () => {
  const w = world(), arcade = w.open();
  for (let frame = 0; frame < 200; frame++) { arcade.discover(0, "real", "Bison"); arcade.discover(1, "real", "Bison"); }
  arcade.discover(0, "valley", "Bison"); arcade.discover(0, "valley", "Yeti");
  await arcade.kick();
  expect(w.posts().map(p => p.event.kind === "discover" ? `${p.seat} ${p.event.track}` : "").sort()).toEqual(["0 real", "0 valley", "1 real"]);
});

test("opening the game claims no name, and a confirmed one always gets a newer date", async () => {
  const w = world(), arcade = w.open(); await arcade.kick();
  expect(w.posts()).toEqual([]);
  w.names[0] = "Cleo"; arcade.rename(0); w.now -= 5_000; w.names[0] = "Dee"; arcade.rename(0); await arcade.kick();
  expect(w.posts().flatMap(p => p.event.kind === "name" ? [[p.name, p.event.editedAt]] : []).sort()).toEqual([["Cleo", NOW], ["Dee", NOW + 1]]);
});

test("a name comes back from the arcade only when it is newer or this browser has none", async () => {
  const profile = (name: string, editedAt: number) => ({ name, editedAt, badges: [] }), w = world();
  w.names = ["Ana", "Player 2"]; w.riders = [profile("Old Ana", 0), profile("Ben", 0)];
  await w.open().kick(); expect(w.names).toEqual(["Ana", "Ben"]);
  w.riders = [profile("New Ana", NOW - 10), null];
  await w.open().kick(); expect(w.names[0]).toBe("New Ana");
  const arcade = w.open(); const olderAnswer = arcade.kick(); w.names[0] = "Zoe"; arcade.rename(0); await olderAnswer; await arcade.kick();
  expect(w.names[0]).toBe("Zoe");
  w.names[0] = "Ana"; w.open();
  expect(w.names[0]).toBe("Zoe");
});

test("each ranking offers only the courses it can rank", () => {
  expect(coursesFor("quay", "time")).toEqual(["1 lap", "2 laps", "3 laps", "5 laps"]);
  expect(coursesFor("quay", "points")).toEqual(["1 lap", "2 laps", "3 laps", "5 laps", "Free ride"]);
  expect(coursesFor("real", "time")).toEqual(["Park circuit", "SLO by road", "SLO single-track", PARK, "Ring race"]);
  expect(coursesFor("quay", "points", true)).toEqual(["1 lap · 500 mph", "2 laps · 500 mph", "3 laps · 500 mph", "5 laps · 500 mph"]);
  expect(coursesFor("real", "time", true)).toEqual(["Park circuit · 500 mph", "SLO by road · 500 mph", "SLO single-track · 500 mph", "Ring race · 500 mph"]);
});

test("a late answer to an older question is ignored, also when it fails", async () => {
  const last = latestOnly(), shown: string[] = [];
  const late = Promise.withResolvers<string>(), broken = Promise.withResolvers<string>(), now = Promise.withResolvers<string>();
  const show = (p: Promise<string>) => last(p, text => shown.push(text), () => shown.push("lost"));
  const all = [show(late.promise), show(broken.promise), show(now.promise)];
  now.resolve("now"); late.resolve("late"); broken.reject(new Lost("offline")); await Promise.all(all);
  expect(shown).toEqual(["now"]);
});

test("the online boards have every race the game can record, today's courses first and the older ones after them", () => {
  expect<string>(LONG).toBe(GAME_LONG);
  const LONGER = ["lake", "iceway", "canyon"] as const;
  for (const track of TRACKS) if (track !== "real") for (const kind of ["", FAST]) for (const laps of [1, 2, 3, 5]) expect<readonly string[]>(COURSES[track]).toContain(lapRoute(track, laps) + kind);
  for (const track of LONGER) for (const fast of [false, true]) expect(coursesFor(track, "time", fast).map(r => isClassic(track, r))).toEqual([false, false, false, false, true, true, true, true]);
  for (const track of TRACKS) if (!LONGER.some(t => t === track)) expect(COURSES[track].some(r => isClassic(track, r))).toBe(false);
});
