import { afterEach, expect, test } from "bun:test";
import { randomBytes } from "node:crypto";
import { gzipSync } from "node:zlib";
import { clip, file, hostPart, mediaStatus, preloadHosted, pull, Refused, unpack } from "../../src/load";

const real = globalThis.fetch, page = Object.getOwnPropertyDescriptor(globalThis, "document");
afterEach(() => {
  globalThis.fetch = real; delete mediaStatus.reload; delete mediaStatus.changed;
  if (page) Object.defineProperty(globalThis, "document", page);
  else Reflect.deleteProperty(globalThis, "document");
});
const serve = (answer: () => Response) => { let calls = 0; globalThis.fetch = Object.assign(async () => { calls++; return answer(); }, { preconnect: real.preconnect }); return () => calls; };

test("a recording comes from its text or from its place in a pack, which is fetched once", async () => {
  expect([...new Uint8Array(await clip(btoa("abc")))]).toEqual([97, 98, 99]);
  const calls = serve(() => new Response(Uint8Array.from([1, 2, 3, 4, 5])));
  expect([...new Uint8Array(await clip(["/assets/pack.bin", 1, 2]))]).toEqual([2, 3]);
  expect([...new Uint8Array(await clip(["/assets/pack.bin", 3, 2]))]).toEqual([4, 5]);
  expect(calls()).toBe(1);
  for (const odd of [undefined, null, 4, [], ["/assets/pack.bin", "1", 2], ["/assets/pack.bin", -1, 1], ["/assets/pack.bin", 4, 2], ["/assets/pack.bin", 0, 0]]) await expect(clip(odd)).rejects.toThrow("missing");
});

test("a download reports its bytes and refuses to be cut short", async () => {
  serve(() => new Response(new Uint8Array(10), { headers: { "content-type": "image/webp" } }));
  const heard: number[] = [], blob = await pull({ url: "/a", bytes: 10 }, size => heard.push(size));
  expect([blob.size, blob.type, heard.at(-1)]).toEqual([10, "image/webp", 10]);
  await expect(pull({ url: "/a", bytes: 11 })).rejects.toThrow("incomplete");
});

test("obsolete files offer one reload without another request on every frame", async () => {
  const calls = serve(() => new Response("", { status: 404 }));
  const actions: string[] = [];
  mediaStatus.changed = () => actions.push(mediaStatus.reload!.action);
  for (let frame = 0; frame < 60; frame++) await expect(file("/assets/replaced.bin")).rejects.toBeInstanceOf(Refused);
  await expect(file("/assets/another.bin")).rejects.toBeInstanceOf(Refused);
  expect(actions).toEqual(["Reload"]);
  expect(calls()).toBe(2);
});

function host(id: string, body: Buffer) {
  const held = new Map<string, Buffer>();
  const tag = hostPart(id, body, slice => { const url = `/assets/${id}-${held.size}.bin`; held.set(url, slice); return { url, bytes: slice.length }; });
  return { tag, held };
}
function open(tags: string) {
  const parts = new Map<string, { dataset: Record<string, string>; textContent: string }>();
  let last = { dataset: {}, textContent: "" };
  new HTMLRewriter().on("script", {
    element(e) {
      last = { dataset: Object.fromEntries([...e.attributes].filter(([name]) => name.startsWith("data-")).map(([name, value]) => [name.slice(5), value])), textContent: "" };
      parts.set(e.getAttribute("id")!, last);
    },
    text(t) { last.textContent += t.text; },
  }).transform(tags);
  Object.assign(globalThis, { document: { getElementById: (id: string) => parts.get(id) ?? null } });
}

test("a part of 4,000,000 bytes stays one file, and one byte more makes a second", () => {
  const whole = host("edge", Buffer.alloc(4_000_000)), over = host("edge", Buffer.alloc(4_000_001));
  expect(whole.tag).toBe('<script type="text/plain" id="edge" data-url="/assets/edge-0.bin" data-bytes="4000000"></script>');
  expect([...over.held.values()].map(b => b.length)).toEqual([4_000_000, 1]);
  expect(over.tag).toBe(`<script type="text/plain" id="edge" data-parts='[{"url":"/assets/edge-0.bin","bytes":4000000},{"url":"/assets/edge-1.bin","bytes":1}]'></script>`);
});

test("a part in slices unpacks whole beside a single one, though its last slice arrives first", async () => {
  const land = randomBytes(9_000_000), kit = randomBytes(1000);
  const big = host("land", gzipSync(land, { level: 1 })), small = host("kit", gzipSync(kit)), held = new Map([...big.held, ...small.held]);
  expect(big.held.size).toBe(3);
  open(big.tag + small.tag);
  const asked: string[] = [], came: string[] = [], late = [...big.held.keys()];
  globalThis.fetch = Object.assign(async (input: string | URL | Request) => {
    const url = String(input);
    asked.push(url);
    await Bun.sleep(late.includes(url) ? 20 * (late.length - late.indexOf(url)) : 0);
    came.push(url);
    return new Response(new Uint8Array(held.get(url)!));
  }, { preconnect: real.preconnect });
  await preloadHosted(["land", "kit"]);
  expect(came.filter(url => late.includes(url))).toEqual(late.toReversed());
  expect(land.equals(Buffer.from(await unpack("land")))).toBe(true);
  expect(kit.equals(Buffer.from(await unpack("kit")))).toBe(true);
  expect(asked.toSorted()).toEqual([...held.keys()].toSorted());
});

test("a part inside the offline page unpacks without a request", async () => {
  const calls = serve(() => new Response("", { status: 404 })), land = randomBytes(1000);
  open(`<script type="text/plain" id="offline">${gzipSync(land).toString("base64")}</script>`);
  await preloadHosted(["offline"]);
  expect(land.equals(Buffer.from(await unpack("offline")))).toBe(true);
  expect(calls()).toBe(0);
});
