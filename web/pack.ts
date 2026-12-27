import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, isAbsolute, join } from "node:path";
import { HOT, scoreOf, TRACKS } from "../src/audio";
import { bundle, bytes, data, fill, PARTS, previews, recordings, root, shell } from "../tools/pack";
import type { PackedClip as Clip } from "../src/load";
import type { Boot } from "./boot";
import { type Asset, type Manifest, TAG } from "./server";

const out = process.argv[2] ?? "";
if (!isAbsolute(out)) throw Error("Give the absolute path of a new folder, for example /tmp/cabin/.vercel/output");
const check = (ok: boolean, what: string) => { if (!ok) throw Error(what); };
/** Vercel stops at 4.5 MB an answer. */
const LARGEST = 4.3e6;
const hash = (b: Buffer | string) => createHash("sha256").update(b).digest("hex");

const files = new Map<string, Buffer>(), assets: Record<string, Asset> = {};
function add(name: string, body: Buffer, type: string, more: { url?: string; public?: true } = {}) {
  check(body.length > 0 && body.length < LARGEST, `${name} is ${body.length} bytes`);
  const sum = hash(body).slice(0, 16), dot = name.lastIndexOf("."), url = more.url ?? `/assets/${name.slice(0, dot)}-${sum}${name.slice(dot)}`, file = `files/${sum}${name.slice(dot)}`;
  files.set(file, body);
  assets[url] = { file, type, bytes: body.length, etag: `"${sum}"`, ...(more.public && { public: true }) };
  return url;
}
const sized = (url: string) => ({ url, bytes: assets[url].bytes });
function pack(name: string, clips: Record<string, Buffer>, belongs: (id: string) => boolean): Record<string, Clip> {
  const ids = Object.keys(clips).filter(belongs).sort(), url = add(`${name}.bin`, Buffer.concat(ids.map(id => clips[id])), "application/octet-stream");
  let from = 0;
  return Object.fromEntries(ids.map(id => { const at: Clip = [url, from, clips[id].length]; from += clips[id].length; return [id, at]; }));
}

const art = add("cabin-racer.webp", await bytes("src/title.webp"), "image/webp", { public: true });
const icons = await Promise.all([192, 512].map(async size => ({ src: add(`icon-${size}.png`, await bytes(`web/icon-${size}.png`), "image/png"), sizes: `${size}x${size}`, type: "image/png" })));
const install = add("cabin-racer.webmanifest", Buffer.from(JSON.stringify({ id: "/", start_url: "/", scope: "/", name: "Cabin Racer", short_name: "Cabin Racer", display: "fullscreen", background_color: "#0e1826", theme_color: "#0e1826", icons })), "application/manifest+json");
const poster = add("album.webp", await bytes("src/album.webp"), "image/webp"), tom = add("tom.jpg", await bytes("assets/tom.jpg"), "image/jpeg");
const pictures: string[] = [], cards = await previews((picture, name) => { const url = add(`${name}.webp`, picture, "image/webp"); pictures.push(url); return url; });
const { sounds, voices, credits, radio } = await recordings();
const score = scoreOf(sounds);
check(Object.keys(sounds).length - score.length === 97 && Object.keys(voices).length === 289, "Some recordings are missing");
check(!score.length || score.length === TRACKS.length, `The score has ${score.length} of ${TRACKS.length} tracks. Add the rest or leave them all out`);
check(Object.keys(cards).length === 10 && pictures.length === 22, `${Object.keys(cards).length} levels with ${pictures.length} pictures`);
const songs = new Set<string>(score), first = new Set<string>([...HOT, "focus", "menu", "flakes"]);
const menu = pack("menu", sounds, id => first.has(id)), ride = pack("ride", sounds, id => !first.has(id) && !songs.has(id));
const music = Object.fromEntries(score.filter(id => !first.has(id)).map((id): [string, Clip] => [id, [add(`${id}.mp3`, sounds[id], "audio/mpeg"), 0, sounds[id].length]]));
const toms = pack("tom", voices, id => id.startsWith("tom.")), cast = pack("cast", voices, id => !id.startsWith("tom."));
const addressOf = (clips: Record<string, Clip>) => Object.values(clips)[0][0];
for (const { id } of radio) add(`${id}.m4a`, await bytes(`radio/${id}.m4a`), "audio/mp4", { url: `/radio/${id}.m4a` });
const parts = (await Promise.all(PARTS.map(async ([id, f]) => [id, await bytes(f)] as const))).map(([id, body]) => {
  const { url, bytes: size } = sized(add(`${id}.bin`, body, "application/octet-stream"));
  return `<script type="text/plain" id="${id}" data-url="${url}" data-bytes="${size}"></script>`;
}).join("");

const game = add("game.js", Buffer.from(await bundle("src/main.ts", true)), "text/javascript; charset=utf-8");
const boot: Boot = { files: [game, poster, tom, ...pictures.sort(), addressOf(menu)].map(sized), pictureVars: { "--album": poster, "--tom": tom }, game };
const lists = data("voices", { ...toms, ...cast }) + data("recordings", { ...menu, ...ride, ...music }) + data("recording-credits", credits) + data("radio", radio) + data("previews", cards)
  + data("later", [ride, toms, cast].map(addressOf)) + data("boot", boot);
const inside = fill(await shell(`:root{--picture:url(${art})}`, parts + lists, await bundle("web/boot.ts", true)), { "<title>": `<meta name="robots" content="noindex,nofollow"><meta name="arcade-tag" content="${TAG}"><link rel="manifest" href="${install}"><link rel="apple-touch-icon" href="${icons[0].src}"><title>` });
files.set("game.html", Buffer.from(inside));
const own = [...inside.matchAll(/<script(?: type="module")?>([\s\S]*?)<\/script>/g)].map(([, js]) => `'sha256-${createHash("sha256").update(js).digest("base64")}'`);
check(own.length > 0, "The game page has no script");
const csp = `default-src 'none'; script-src ${own.join(" ")} blob:; style-src 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self'; connect-src 'self' blob:; manifest-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'`;
const manifest: Manifest = { game: { file: "game.html", csp }, assets: Object.fromEntries(Object.keys(assets).sort().map(url => [url, assets[url]])) };

const built = await Bun.build({ entrypoints: [root + "/web/entry.ts"], target: "node", format: "esm", minify: true });
if (!built.success) { console.error(built.logs); process.exit(1); }
const server = await built.outputs[0].text();

for (const [name, js] of [["game", files.get(assets[game].file)!.toString()], ["game page", inside]] as const)
  for (const word of ["cabinRacer", "controller/map", "EventSource", "localhost", "127.0.0.1", "sourceMappingURL", "process.env", "CABIN_", "ARCADE_SERVER", "CONVEX_"]) check(!js.includes(word), `The ${name} still holds ${word}`);
check(!server.includes(join(root, "..")) && !server.includes(process.cwd()), "The function holds a path of this machine");

mkdirSync(dirname(out), { recursive: true });
mkdirSync(out);
const put = (file: string, body: Buffer | string) => { const to = join(out, file); mkdirSync(dirname(to), { recursive: true }); writeFileSync(to, body, { flag: "wx" }); };
const inFunction = (file: string) => `functions/game.func/${file}`;
for (const [file, body] of files) put(inFunction(file), body);
put(inFunction("index.mjs"), server);
put(inFunction("manifest.json"), JSON.stringify(manifest));
put(inFunction(".vc-config.json"), JSON.stringify({ runtime: "nodejs24.x", handler: "index.mjs", launcherType: "Nodejs", shouldAddHelpers: false, supportsResponseStreaming: true, maxDuration: 30 }));
put("config.json", JSON.stringify({ version: 3, routes: [{ src: "/.*", dest: "/game" }] }));

const total = [...files.values()].reduce((sum, b) => sum + b.length, 0), asked = boot.files.reduce((sum, f) => sum + f.bytes, 0);
console.log(`${out}\n${files.size} files, ${(total / 1e6).toFixed(1)} MB, ${(asked / 1e6).toFixed(1)} MB before the menu\ncontents ${hash([...files].map(([f, b]) => f + hash(b)).sort().join() + server + JSON.stringify(manifest)).slice(0, 16)}`);
