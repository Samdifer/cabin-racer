import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { parseRequest } from "../arcade/convex/contract";

export interface Asset { file: string; type: string; bytes: number; etag: string; public?: true }
export interface Page { file: string; csp: string }
export interface Manifest { game: Page; assets: Record<string, Asset> }
export interface Site {
  manifest: Manifest;
  env: Record<string, string | undefined>;
  read: (file: string) => Promise<Uint8Array<ArrayBuffer>>;
  now?: () => number;
  fetch?: (url: string, init: RequestInit) => Promise<Response>;
}
export const TAG = "__ARCADE_TAG__", LIMIT = 4096;
const RIDER = "__Host-cabin-rider", RIDER_AGE = 400 * 86_400, UPSTREAM_MS = 8000;
const SAFE = {
  "cache-control": "private, no-store", "x-content-type-options": "nosniff", "x-robots-tag": "noindex, nofollow, noarchive", "referrer-policy": "no-referrer",
  "x-frame-options": "DENY", "cross-origin-opener-policy": "same-origin", "cross-origin-resource-policy": "same-origin",
  "content-security-policy": "default-src 'none'; frame-ancestors 'none'",
};

// Vercel instances handle requests independently. Limits here apply to one instance.
export class Buckets {
  private readonly all = new Map<string, { left: number; at: number }>();
  constructor(private readonly burst: number, private readonly perSecond: number, private readonly room = 5000) {}
  private left(key: string, now: number) { const b = this.all.get(key); return b ? Math.min(this.burst, b.left + Math.max(0, now - b.at) / 1000 * this.perSecond) : this.burst; }
  secondsUntilNext(key: string, now: number) { return Math.max(0, Math.ceil((1 - this.left(key, now)) / this.perSecond)); }
  spend(key: string, now: number) {
    const left = this.left(key, now) - 1;
    this.all.delete(key); this.all.set(key, { left, at: now });
    if (this.all.size > this.room) for (const oldest of this.all.keys()) { this.all.delete(oldest); break; }
  }
}

function writeNetwork(headers: Headers) {
  const ip = (headers.get("x-vercel-forwarded-for") ?? "").split(",")[0].trim();
  if (ip.includes(".") || !ip.includes(":")) return ip.slice(ip.lastIndexOf(":") + 1);
  const [left, right] = ip.split("::").map(half => half.split(":").filter(Boolean));
  return (right ? [...left, ...Array<string>(Math.max(0, 8 - left.length - right.length)).fill("0"), ...right] : left).slice(0, 4).join(":");
}

export function range(header: string | null, size: number): [from: number, to: number] | "unsatisfiable" | null {
  const [, a, b] = /^bytes=(\d*)-(\d*)$/.exec(header ?? "") ?? [];
  if (a === undefined || (!a && !b)) return null;
  if (!a) return Number(b) ? [Math.max(0, size - Number(b)), size - 1] : "unsatisfiable";
  if (b && Number(b) < Number(a)) return null;
  return Number(a) >= size ? "unsatisfiable" : [Number(a), b ? Math.min(Number(b), size - 1) : size - 1];
}

const answer = (status: number, body: BodyInit | null, headers: Record<string, string>) => new Response(body, { status, headers: { ...SAFE, ...headers } });
const json = (status: number, body: unknown, headers: Record<string, string> = {}) => answer(status, JSON.stringify(body), { "content-type": "application/json; charset=utf-8", ...headers });
const refuse = (status: number, error: string, headers?: Record<string, string>) => json(status, { error }, headers);

function cookie(request: Request, name: string) {
  for (const part of (request.headers.get("cookie") ?? "").split(";")) { const at = part.indexOf("="); if (part.slice(0, at).trim() === name) return part.slice(at + 1).trim(); }
  return "";
}
// Browsers send Origin with the JSON POSTs from this page.
function sameOrigin(request: Request) {
  const from = request.headers.get("sec-fetch-site");
  return request.headers.get("origin") === new URL(request.url).origin && (from === null || from === "same-origin");
}
async function readJson(request: Request): Promise<{ value: unknown } | Response> {
  if (!/^application\/json\s*(;|$)/i.test(request.headers.get("content-type") ?? "")) return refuse(415, "type");
  const body = await request.arrayBuffer();
  if (body.byteLength > LIMIT) return refuse(413, "large");
  try { return { value: JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(body)) as unknown }; } catch { return refuse(400, "invalid"); }
}

export function site({ manifest, env, read: open, now = Date.now, fetch: send = fetch }: Site) {
  const assets = new Map(Object.entries(manifest.assets)), posts = new Buckets(240, 3), writes = new Buckets(480, 12);
  const { CABIN_SESSION_SECRET: secret = "", CONVEX_SITE_URL: arcade, ARCADE_SERVER_SECRET: bearer } = env;

  const mac = (use: string, id: string) => createHmac("sha256", secret).update(["cabin-racer/1", use, id].join("\n")).digest();
  const signature = (id: string) => mac("browser", id).toString("base64url");
  const tagOf = (id: string) => mac("tag", id).toString("hex").slice(0, 32);

  function signedRiderId(request: Request) {
    const [, id, signed] = /^([0-9a-f]{32})\.([\w-]{43})$/.exec(cookie(request, RIDER)) ?? [];
    return secret && id && timingSafeEqual(Buffer.from(signed), Buffer.from(signature(id))) ? id : null;
  }

  function inGameAudio(request: Request) {
    const from = request.headers.get("sec-fetch-site");
    return request.headers.get("sec-fetch-mode") !== "navigate" && (from === null ? signedRiderId(request) !== null : from === "same-origin");
  }

  async function enter(request: Request) {
    if (!secret) return refuse(503, "unavailable");
    const { file, csp } = manifest.game, headers = { "content-type": "text/html; charset=utf-8", "content-security-policy": csp };
    if (request.method === "HEAD") return answer(200, null, headers);
    const id = signedRiderId(request) ?? randomBytes(16).toString("hex");
    const html = new TextDecoder().decode(await open(file)).replace(TAG, tagOf(id));
    return answer(200, html, { ...headers, "set-cookie": `${RIDER}=${id}.${signature(id)}; Max-Age=${RIDER_AGE}; Path=/; HttpOnly; Secure; SameSite=Lax` });
  }

  async function forward(request: Request) {
    const id = signedRiderId(request);
    if (!id) return refuse(401, "rider");
    if (!sameOrigin(request)) return refuse(403, "origin");
    if (request.headers.get("x-arcade-tag") !== tagOf(id)) return refuse(409, "tag");
    const owner = mac("owner", id).toString("hex"), wait = posts.secondsUntilNext(owner, now());
    if (wait) return refuse(429, "busy", { "retry-after": String(wait) });
    posts.spend(owner, now());
    const body = await readJson(request);
    if (body instanceof Response) return body;
    const call = parseRequest(body.value, now());
    if (!call) return refuse(400, "invalid");
    const network = call.op === "post" && writeNetwork(request.headers);
    if (network) {
      const at = now(), delay = writes.secondsUntilNext(network, at);
      if (delay) return refuse(429, "busy", { "retry-after": String(delay) });
      writes.spend(network, at);
    }
    if (!arcade?.startsWith("https://") || !bearer) return refuse(503, "unavailable");
    try {
      const reply = await send(new URL("/arcade", arcade).href, {
        method: "POST", redirect: "error", signal: AbortSignal.timeout(UPSTREAM_MS),
        headers: { authorization: `Bearer ${bearer}`, "content-type": "application/json" }, body: JSON.stringify({ owner, request: call }),
      });
      if (reply.status === 200) return json(200, await reply.json());
      if (reply.status === 400) return refuse(400, "invalid");
      const later = reply.headers.get("retry-after") ?? "";
      return reply.status === 429
        ? refuse(429, "busy", { "retry-after": /^\d{1,5}$/.test(later) ? later : "5" })
        : refuse(503, "unavailable");
    } catch { return refuse(503, "unavailable"); }
  }

  async function serve(asset: Asset, request: Request) {
    const headers = {
      etag: asset.etag, "accept-ranges": "bytes",
      "cache-control": asset.public ? "public, max-age=31536000, s-maxage=31536000, immutable" : asset.type.startsWith("text/") ? "private, no-cache" : "private, no-cache, no-transform",
    };
    const plain = (tag: string) => tag.trim().replace(/^W\//, "");
    if ((request.headers.get("if-none-match") ?? "").split(",").some(tag => plain(tag) === asset.etag || plain(tag) === "*")) return answer(304, null, headers);
    const type = { ...headers, "content-type": asset.type }, only = request.headers.get("if-range");
    const part = request.method === "GET" && (only === null || only === asset.etag) ? range(request.headers.get("range"), asset.bytes) : null;
    if (part === "unsatisfiable") return refuse(416, "range", { "content-range": `bytes */${asset.bytes}` });
    if (request.method === "HEAD") return answer(200, null, { ...type, "content-length": String(asset.bytes) });
    const all = await open(asset.file);
    if (!part) return answer(200, all, { ...type, "content-length": String(all.length) });
    const [from, to] = part;
    return answer(206, all.subarray(from, to + 1), { ...type, "content-length": String(to - from + 1), "content-range": `bytes ${from}-${to}/${asset.bytes}` });
  }

  async function route(request: Request) {
    const { pathname } = new URL(request.url), { method } = request, reading = method === "GET" || method === "HEAD";
    const wrong = (allow: string) => refuse(405, "method", { allow });
    if (pathname === "/") return reading ? enter(request) : wrong("GET, HEAD");
    if (pathname === "/api/arcade") return method === "POST" ? forward(request) : wrong("POST");
    const asset = assets.get(pathname);
    if (!asset) return refuse(404, "missing");
    if (!reading) return wrong("GET, HEAD");
    return asset.type.startsWith("audio/") && !inGameAudio(request) ? refuse(403, "audio") : serve(asset, request);
  }

  return async (request: Request): Promise<Response> => {
    try {
      const done = await route(request);
      return request.method === "HEAD" ? new Response(null, { status: done.status, headers: done.headers }) : done;
    } catch (e) {
      console.error("cabin: request failed", e instanceof Error ? e.name : "");
      return refuse(500, "broken");
    }
  };
}
