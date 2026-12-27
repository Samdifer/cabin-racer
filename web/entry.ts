import { readFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import type { IncomingMessage, ServerResponse } from "node:http";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { LIMIT, type Manifest, site } from "./server";

const here = dirname(fileURLToPath(import.meta.url));
const manifest: Manifest = JSON.parse(readFileSync(join(here, "manifest.json"), "utf8"));
const handle = site({ manifest, env: process.env, read: async file => new Uint8Array(await readFile(join(here, file))) });

function requestOf(req: IncomingMessage, body?: Uint8Array<ArrayBuffer>) {
  const headers = new Headers(), proto = String(req.headers["x-forwarded-proto"] ?? "https").split(",")[0];
  for (const [name, value] of Object.entries(req.headers)) if (value !== undefined && !name.startsWith(":")) headers.set(name, Array.isArray(value) ? value.join(", ") : value);
  try { return req.url?.startsWith("/") ? new Request(`${proto}://${req.headers.host}${req.url}`, { method: req.method, headers, body }) : null; } catch { return null; }
}

export default async function (req: IncomingMessage, res: ServerResponse) {
  const parts: Uint8Array[] = [];
  let size = 0;
  // Node destroys the socket on an early break unless destroyOnReturn is false.
  if (req.method === "POST") for await (const piece of req.iterator({ destroyOnReturn: false })) { parts.push(piece); if ((size += piece.length) > LIMIT) break; }
  const request = requestOf(req, req.method === "POST" ? new Uint8Array(Buffer.concat(parts)) : undefined);
  if (!request) { res.writeHead(400, { "cache-control": "private, no-store" }).end(); return; }
  const answer = await handle(request);
  res.statusCode = answer.status;
  answer.headers.forEach((value, name) => { if (name !== "set-cookie") res.setHeader(name, value); });
  const cookies = answer.headers.getSetCookie();
  if (cookies.length) res.setHeader("set-cookie", cookies);
  res.end(new Uint8Array(await answer.arrayBuffer()));
}
