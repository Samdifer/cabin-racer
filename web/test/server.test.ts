import { expect, test } from "bun:test";
import { createHmac } from "node:crypto";
import { type Asset, Buckets, type Manifest, range, site, TAG } from "../server";

const HOME = "https://cabin.example", START = 1_800_000_000_000, SONG = Uint8Array.from({ length: 100 }, (_, i) => i);
const asset = (file: string, type: string, more: Partial<Asset> = {}): Asset => ({ file, type, bytes: SONG.length, etag: `"${file}"`, ...more });
const manifest: Manifest = {
  game: { file: "game", csp: "game-rules" },
  assets: { "/assets/art.webp": asset("art", "image/webp", { public: true }), "/radio/song.m4a": asset("song", "audio/mp4") },
};
const FAKE = { CABIN_SESSION_SECRET: "not a real secret", CONVEX_SITE_URL: "https://arcade.example", ARCADE_SERVER_SECRET: "not a real bearer" };
const RADIO = { "sec-fetch-site": "same-origin", "sec-fetch-mode": "no-cors", "sec-fetch-dest": "audio" };
const CLIP = { "sec-fetch-site": "same-origin", "sec-fetch-mode": "cors", "sec-fetch-dest": "empty" };
const PASSWORD_RELEASE = {
  rider: "__Host-cabin-rider=cd24f563ca86940c9ef0e8961ea237a8.ROklU85L7bfrTa3SFr9-6VH8BXOpFigR2ktFjEVHbLM",
  pass: "__Host-cabin-pass=1801209600.8MuKtUZVOKIOx3B7rohTg8b3BlHw1AiXXLP7rxSP6xg",
  tag: "b9abdcf593682526878bd9929f6c8a68", owner: "9624919cde2da93c0b804e61a8426b4a2c723ee2fc3f1c4833c6eefec7562c45",
};

function world(env: Record<string, string | undefined> = FAKE, reply: () => Response | Promise<Response> = () => Response.json({ ok: true })) {
  const clock = { now: START }, sent: { url: string; init: RequestInit }[] = [];
  const handle = site({
    manifest, env, now: () => clock.now, fetch: async (url, init) => { sent.push({ url, init }); return reply(); },
    read: async file => file === "game" ? new TextEncoder().encode(`${file} <meta content="${TAG}">`) : SONG,
  });
  const get = (path: string, headers: Record<string, string> = {}, method = "GET") => handle(new Request(HOME + path, { method, headers }));
  const post = (path: string, body: unknown, headers: Record<string, string> = {}) =>
    handle(new Request(HOME + path, { method: "POST", headers: { origin: HOME, "content-type": "application/json", "x-real-ip": "192.0.2.1", ...headers }, body: typeof body === "string" ? body : JSON.stringify(body) }));
  const jar = (r: Response) => r.headers.getSetCookie().map(c => c.split(";")[0]).join("; ");
  const visit = async (cookie = "") => {
    const page = await get("/", cookie ? { cookie } : {});
    return { page, cookie: jar(page) || cookie, tag: /content="([^"]*)"/.exec(await page.text())?.[1] ?? "" };
  };
  return { clock, sent, get, post, visit };
}
const errorOf = async (r: Response) => [r.status, (await r.json() as { error: string }).error];

test("opening the game creates one HttpOnly rider and renews it on return", async () => {
  const w = world(), { page, cookie, tag } = await w.visit();
  expect(page.status).toBe(200);
  expect(tag).toMatch(/^[0-9a-f]{32}$/);
  expect(page.headers.getSetCookie()).toEqual([expect.stringMatching(/^__Host-cabin-rider=[0-9a-f]{32}\.[\w-]{43}; Max-Age=34560000; Path=\/; HttpOnly; Secure; SameSite=Lax$/)]);
  expect(cookie).not.toContain(tag);
  expect(page.headers.get("cache-control")).toBe("private, no-store");
  expect(page.headers.get("content-security-policy")).toBe("game-rules");
  expect(page.headers.get("x-robots-tag")).toContain("noindex");
  const back = await w.visit(cookie);
  expect([back.tag, back.page.headers.getSetCookie()]).toEqual([tag, page.headers.getSetCookie()]);
  expect((await w.visit()).tag).not.toBe(tag);
});

test("a rider from the password release keeps the same tag and records, whatever became of the pass", async () => {
  const w = world();
  w.clock.now += 30 * 86_400_000;
  for (const cookie of [PASSWORD_RELEASE.rider, `${PASSWORD_RELEASE.rider}; ${PASSWORD_RELEASE.pass}`, `${PASSWORD_RELEASE.pass}; ${PASSWORD_RELEASE.rider}`, `__Host-cabin-pass=junk; ${PASSWORD_RELEASE.rider}`]) {
    const { page, tag } = await w.visit(cookie);
    expect(tag).toBe(PASSWORD_RELEASE.tag);
    expect(page.headers.getSetCookie().map(c => c.split(";")[0])).toEqual([PASSWORD_RELEASE.rider]);
    expect((await w.post("/api/arcade", { op: "me" }, { cookie, "x-arcade-tag": tag })).status).toBe(200);
    expect(JSON.parse(String(w.sent.at(-1)!.init.body))).toEqual({ owner: PASSWORD_RELEASE.owner, request: { op: "me" } });
  }
});

test("a missing or made-up rider gets a fresh one and cannot reach the arcade", async () => {
  const w = world(), [name, value] = PASSWORD_RELEASE.rider.split("="), [id, signed] = value.split("."), [, others] = (await w.visit()).cookie.split(".");
  const bad = ["", PASSWORD_RELEASE.pass, `${name}=`, `${name}=${id}`, `${name}=${id}.`, `${name}=${"0".repeat(32)}.${signed}`, `${name}=${id}.${others}`, `${name}=${id}.${"A".repeat(43)}`, `${name}=${value.slice(0, -1)}`, `${name}=${value}A`, `${name}=${id.toUpperCase()}.${signed}`, `cabin-rider=${value}`];
  const tags = new Set([PASSWORD_RELEASE.tag]);
  for (const cookie of bad) {
    const { page, tag } = await w.visit(cookie);
    expect([cookie, page.status, page.headers.getSetCookie().length]).toEqual([cookie, 200, 1]);
    tags.add(tag);
    expect(await errorOf(await w.post("/api/arcade", { op: "me" }, { cookie, "x-arcade-tag": PASSWORD_RELEASE.tag }))).toEqual([401, "rider"]);
  }
  expect(tags.size).toBe(bad.length + 1);
  expect(w.sent).toEqual([]);
});

test("only opening the page makes a rider", async () => {
  const w = world(), quiet = [await w.get("/", {}, "HEAD"), await w.get("/assets/art.webp"), await w.get("/radio/song.m4a", RADIO), await w.get("/radio/song.m4a", RADIO, "HEAD"), await w.get("/missing"), await w.post("/", {}), await w.post("/api/arcade", { op: "me" })];
  expect(quiet.map(r => [r.status, r.headers.getSetCookie().length])).toEqual([[200, 0], [200, 0], [200, 0], [200, 0], [404, 0], [405, 0], [401, 0]]);
  expect(quiet[0].body).toBeNull();
  expect(quiet[0].headers.get("cache-control")).toBe("private, no-store");
});

test("game files need no cookie and nothing else in the function is served", async () => {
  const w = world();
  expect((await w.get("/assets/art.webp")).headers.get("cache-control")).toStartWith("public, ");
  expect((await w.get("/radio/song.m4a?x=1", RADIO)).headers.get("cache-control")).toBe("private, no-cache, no-transform");
  for (const path of ["/game", "/game.func/index.mjs", "/manifest.json", "/files/song", "/%2e%2e/game", "//radio/song.m4a", "/api/unlock"])
    expect([path, (await w.get(path)).status]).toEqual([path, 404]);
  expect((await w.post("/api/unlock", { password: "" })).status).toBe(404);
  expect((await w.get("/api/arcade", { cookie: PASSWORD_RELEASE.rider })).status).toBe(405);
});

test("music plays inside the game and does not open on its own", async () => {
  const w = world(), song = "/radio/song.m4a", { rider } = PASSWORD_RELEASE, link = { "sec-fetch-mode": "navigate", "sec-fetch-dest": "document" };
  const ask = async (headers: Record<string, string>, method?: string) => (await w.get(song, headers, method)).status;
  for (const inGame of [RADIO, CLIP]) expect([await ask(inGame), await ask({ ...inGame, range: "bytes=0-1" }), await ask(inGame, "HEAD")]).toEqual([200, 206, 200]);
  const outside: Record<string, string>[] = [
    ...["none", "same-origin", "same-site", "cross-site"].map(from => ({ ...link, "sec-fetch-site": from })),
    ...["same-site", "cross-site"].flatMap(from => [{ ...RADIO, "sec-fetch-site": from }, { ...CLIP, "sec-fetch-site": from }]),
  ];
  const extras: Record<string, string>[] = [{}, { range: "bytes=0-1" }, { "if-none-match": '"song"' }];
  for (const headers of outside) for (const more of extras) {
    const refused = await w.get(song, { ...headers, ...more, cookie: rider });
    expect([refused.headers.get("cache-control"), ...await errorOf(refused)]).toEqual(["private, no-store", 403, "audio"]);
  }
  expect(await ask({ ...outside[0], cookie: rider }, "HEAD")).toBe(403);
  expect((await w.get("/assets/art.webp", outside[0])).status).toBe(200);
});

test("a browser that sends no fetch metadata plays music with its rider", async () => {
  const w = world(), song = "/radio/song.m4a", { rider, pass } = PASSWORD_RELEASE;
  for (const cookie of [rider, `${pass}; ${rider}`, (await w.visit()).cookie]) {
    expect((await w.get(song, { cookie })).status).toBe(200);
    expect((await w.get(song, { cookie, range: "bytes=0-1" })).status).toBe(206);
  }
  for (const cookie of ["", pass, `${rider}A`]) expect(await errorOf(await w.get(song, { cookie }))).toEqual([403, "audio"]);
});

test("no rider is made or trusted without the signing secret", async () => {
  const forged = "__Host-cabin-rider=" + "a".repeat(32) + "." + createHmac("sha256", "").update("cabin-racer/1\nbrowser\n" + "a".repeat(32)).digest("base64url");
  for (const missing of [undefined, ""]) {
    const w = world({ ...FAKE, CABIN_SESSION_SECRET: missing });
    for (const cookie of ["", PASSWORD_RELEASE.rider, forged]) {
      const { page } = await w.visit(cookie);
      expect([page.status, page.headers.getSetCookie()]).toEqual([503, []]);
      expect((await w.post("/api/arcade", { op: "me" }, { cookie })).status).toBe(401);
    }
    expect((await w.get("/", {}, "HEAD")).status).toBe(503);
    expect(w.sent).toEqual([]);
  }
});

test("files answer ranges the way players of music ask", async () => {
  const w = world(), song = (headers: Record<string, string> = {}, method = "GET") => w.get("/radio/song.m4a", { ...RADIO, ...headers }, method);
  const first = await song({ range: "bytes=0-1" });
  expect([first.status, first.headers.get("content-range"), first.headers.get("content-length")]).toEqual([206, "bytes 0-1/100", "2"]);
  expect([...new Uint8Array(await first.arrayBuffer())]).toEqual([0, 1]);
  expect([...new Uint8Array(await (await song({ range: "bytes=-3" })).arrayBuffer())]).toEqual([97, 98, 99]);
  const past = await song({ range: "bytes=100-" });
  expect([past.status, past.headers.get("content-range")]).toEqual([416, "bytes */100"]);
  const head = await song({}, "HEAD");
  expect([head.status, head.headers.get("content-length"), head.body]).toEqual([200, "100", null]);
  expect((await song({ range: "bytes=0-1", "if-range": '"old"' })).status).toBe(200);
  expect((await song({ "if-none-match": 'W/"song"' })).status).toBe(304);
  expect((await song()).headers.get("cache-control")).toBe("private, no-cache, no-transform");
  expect(range("bytes=5-", 10)).toEqual([5, 9]);
  expect(range("bytes=0-99", 10)).toEqual([0, 9]);
  expect(range("bytes=-99", 10)).toEqual([0, 9]);
  expect(range("bytes=-0", 10)).toBe("unsatisfiable");
  for (const odd of [null, "", "bytes=-", "bytes=4-2", "bytes=0-1,4-5", "items=0-1"]) expect(range(odd, 10)).toBeNull();
});

test("the arcade hears one owner per browser, whatever the browser claims", async () => {
  const w = world(), { cookie, tag } = await w.visit(), send = (body: unknown, more: Record<string, string> = {}) => w.post("/api/arcade", body, { cookie, "x-arcade-tag": tag, ...more });
  expect(await errorOf(await w.post("/api/arcade", { op: "me" }))).toEqual([401, "rider"]);
  const strangers: Record<string, string>[] = [{ origin: "https://evil.example" }, { origin: "http://cabin.example" }, { origin: "null" }, { "sec-fetch-site": "same-site" }];
  for (const headers of strangers) expect(await errorOf(await send({ op: "me" }, headers))).toEqual([403, "origin"]);
  expect(await errorOf(await send({ op: "me" }, { "x-arcade-tag": "0".repeat(32) }))).toEqual([409, "tag"]);
  expect(await errorOf(await send({ op: "me", owner: "a".repeat(64) }))).toEqual([400, "invalid"]);
  expect((await send({ op: "me" }, { "content-type": "text/plain" })).status).toBe(415);
  expect((await send({ op: "me", more: "x".repeat(4096) })).status).toBe(413);
  for (const body of ["{", "null", "[]", "{}"]) expect((await send(body)).status).toBe(400);
  expect(w.sent).toEqual([]);
  expect(await (await send({ op: "me" })).json()).toEqual({ ok: true });
  const [{ url, init }] = w.sent, body = JSON.parse(String(init.body)) as { owner: string; request: unknown };
  expect(url).toBe("https://arcade.example/arcade");
  expect(new Headers(init.headers).get("authorization")).toBe("Bearer not a real bearer");
  expect(body.owner).toMatch(/^[0-9a-f]{64}$/);
  expect(body.owner).not.toStartWith(tag);
  expect(body.request).toEqual({ op: "me" });
});

test("trouble in the arcade stays there", async () => {
  const ask = async (reply: () => Response | Promise<Response>, env: Record<string, string | undefined> = FAKE) => {
    const w = world(env, reply), { cookie, tag } = await w.visit();
    return w.post("/api/arcade", { op: "me" }, { cookie, "x-arcade-tag": tag });
  };
  for (const status of [401, 403, 404, 500]) expect(await errorOf(await ask(() => new Response("inner detail", { status })))).toEqual([503, "unavailable"]);
  expect(await errorOf(await ask(() => { throw new Error("inner detail"); }))).toEqual([503, "unavailable"]);
  expect(await errorOf(await ask(() => new Response("not json")))).toEqual([503, "unavailable"]);
  expect(await errorOf(await ask(() => Response.json({}), { ...FAKE, ARCADE_SERVER_SECRET: undefined }))).toEqual([503, "unavailable"]);
  expect(await errorOf(await ask(() => new Response("", { status: 400 })))).toEqual([400, "invalid"]);
  expect((await ask(() => new Response("", { status: 429, headers: { "retry-after": "7" } }))).headers.get("retry-after")).toBe("7");
});

test("a burst after a reconnection passes, a flood does not", async () => {
  const w = world(), { cookie, tag } = await w.visit(), headers = { cookie, "x-arcade-tag": tag };
  for (let i = 0; i < 240; i++) expect((await w.post("/api/arcade", { op: "me" }, headers)).status).toBe(200);
  expect((await w.post("/api/arcade", { op: "me" }, headers)).status).toBe(429);
  const small = new Buckets(1, 1, 2);
  for (const key of ["a", "b", "c"]) small.spend(key, 0);
  expect(["a", "b", "c"].map(key => small.secondsUntilNext(key, 0))).toEqual([0, 1, 1]);
});

test("switching riders cannot sustain a flood of writes or block play and board reads", async () => {
  const w = world(), event = { op: "post", seat: 0, name: "Guest", event: { kind: "upgrade", rod: 1 } };
  const headers = async () => {
    const { cookie, tag } = await w.visit();
    return { cookie, "x-arcade-tag": tag, "x-vercel-forwarded-for": "192.0.2.3" };
  };
  for (let i = 0; i < 4; i++) {
    const who = await headers();
    for (let j = 0; j < 120; j++) expect((await w.post("/api/arcade", event, who)).status).toBe(200);
  }
  const next = await headers();
  const busy = await w.post("/api/arcade", event, next);
  expect([busy.status, busy.headers.get("retry-after")]).toEqual([429, "1"]);
  expect(w.sent.length).toBe(480);
  expect((await w.get("/")).status).toBe(200);
  expect((await w.post("/api/arcade", { op: "board", order: "achievements" }, next)).status).toBe(200);
  expect((await w.post("/api/arcade", event, { ...next, "x-vercel-forwarded-for": "192.0.2.4" })).status).toBe(200);
  w.clock.now += 1000;
  expect((await w.post("/api/arcade", event, next)).status).toBe(200);
});

test("addresses in one IPv6 /64 share the write limit, and only the address from Vercel counts", async () => {
  const w = world(), event = { op: "post", seat: 0, name: "Guest", event: { kind: "upgrade", rod: 1 } };
  let who = { cookie: "", "x-arcade-tag": "" };
  const rider = async () => { const { cookie, tag } = await w.visit(); who = { cookie, "x-arcade-tag": tag }; };
  const write = async (more: Record<string, string>) => (await w.post("/api/arcade", event, { ...who, ...more })).status;
  const flood = async (more: (i: number) => Record<string, string>) => {
    for (let i = 0; i < 480; i++) { if (i % 120 === 0) await rider(); expect(await write(more(i))).toBe(200); }
    await rider();
  };
  await flood(i => ({ "x-vercel-forwarded-for": i % 2 ? `2001:db8:0:2::${i.toString(16)}` : `2001:db8:0:2:3:4:5:${i.toString(16)}` }));
  expect(await write({ "x-vercel-forwarded-for": "2001:db8::2:9:9:9:9" })).toBe(429);
  expect(await write({ "x-vercel-forwarded-for": "2001:db8:0:2::ffff, 192.0.2.9" })).toBe(429);
  expect(await write({ "x-vercel-forwarded-for": "2001:db8:0:3::1" })).toBe(200);
  expect((await w.post("/api/arcade", { op: "board", order: "achievements" }, { ...who, "x-vercel-forwarded-for": "2001:db8:0:2::1" })).status).toBe(200);
  await flood(() => ({ "x-vercel-forwarded-for": "::ffff:192.0.2.7" }));
  expect(await write({ "x-vercel-forwarded-for": "192.0.2.7" })).toBe(429);
  expect(await write({ "x-vercel-forwarded-for": "::ffff:192.0.2.8" })).toBe(200);
  await flood(() => ({ "x-real-ip": "192.0.2.5", "x-forwarded-for": "192.0.2.5" }));
  expect(await write({ "x-real-ip": "192.0.2.5", "x-forwarded-for": "192.0.2.5" })).toBe(200);
});
