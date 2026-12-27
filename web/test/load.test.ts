import { afterEach, expect, test } from "bun:test";
import { clip, file, mediaStatus, pull, Refused } from "../../src/load";

const real = globalThis.fetch;
afterEach(() => { globalThis.fetch = real; delete mediaStatus.reload; delete mediaStatus.changed; });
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
