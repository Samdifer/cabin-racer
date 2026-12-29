export interface Download { url: string; bytes: number }
export class Refused extends Error { constructor(readonly status: number) { super(`the server answered ${status}`); } }
const STALL_MS = 20_000, wait = (ms: number) => new Promise<void>(done => setTimeout(done, ms));
const progress = (part: number, text: string) => (globalThis as { L?: (part: number, text: string) => void }).L?.(part, text);

export async function pull({ url, bytes }: { url: string; bytes?: number }, heard: (size: number) => void = () => undefined): Promise<Blob> {
  const stop = new AbortController(), parts: Uint8Array<ArrayBuffer>[] = [];
  let size = 0, timer = setTimeout(() => stop.abort(), STALL_MS);
  try {
    const answer = await fetch(url, { signal: stop.signal });
    if (!answer.ok || !answer.body) throw new Refused(answer.status);
    const reader = answer.body.getReader();
    for (let piece = await reader.read(); !piece.done; piece = await reader.read()) {
      clearTimeout(timer); timer = setTimeout(() => stop.abort(), STALL_MS);
      parts.push(piece.value); heard(size += piece.value.length);
    }
    if (bytes !== undefined && size !== bytes) throw new Error(`${url} came incomplete`);
    return new Blob(parts, { type: answer.headers.get("content-type") ?? "" });
  } finally { clearTimeout(timer); }
}

interface Reload { text: string; action: string }
const replaced: Reload = { text: "A new version of Cabin Racer is ready. Reload to pick up the new files.", action: "Reload" };
const reloadFor = (error: unknown) => error instanceof Refused && error.status === 404 ? replaced : null;

function again(reload: Reload | null): Promise<void> {
  const line = document.querySelector<HTMLElement>("#load p"), button = document.createElement("button");
  if (!line) return wait(2000);
  line.setAttribute("role", "alert");
  line.textContent = reload?.text ?? "The connection dropped. Everything that arrived is kept.";
  button.className = "main"; button.textContent = reload?.action ?? "Try again";
  line.after(button); button.focus();
  return new Promise(done => {
    const go = () => {
      if (reload) return location.reload();
      removeEventListener("online", go); button.remove(); line.removeAttribute("role"); done();
    };
    button.onclick = go;
    if (!reload) addEventListener("online", go);
  });
}

export async function collect(files: readonly Download[], text: string, barShare = 1): Promise<Blob[]> {
  const got = new Map<string, Blob>(), heard = new Map<string, number>(), all = files.reduce((sum, f) => sum + f.bytes, 0);
  const show = () => progress(barShare * [...heard.values()].reduce((a, b) => a + b, 0) / all, text);
  for (;;) {
    show();
    const tries = await Promise.allSettled(files.filter(f => !got.has(f.url)).map(async f => {
      try { got.set(f.url, await pull(f, size => { heard.set(f.url, size); show(); })); }
      catch (e) { heard.delete(f.url); throw e; }
    }));
    const lost = tries.filter(t => t.status === "rejected");
    if (!lost.length) return files.map(f => got.get(f.url)!);
    await again(lost.some(t => reloadFor(t.reason)) ? replaced : null);
  }
}

export const mediaStatus: { reload?: Reload; changed?: () => void } = {};
const kept = new Map<string, Promise<Blob>>();
export function file(url: string): Promise<Blob> {
  let blob = kept.get(url);
  if (!blob) kept.set(url, blob = patient(url));
  return blob;
}
async function patient(url: string): Promise<Blob> {
  for (let pause = 2000; ; pause = Math.min(pause * 2, 30_000)) {
    try { return await pull({ url }); }
    catch (e) {
      const hint = reloadFor(e);
      if (hint && mediaStatus.reload !== hint) {
        mediaStatus.reload = hint;
        mediaStatus.changed?.();
      }
      if (e instanceof Refused && e.status < 500 && e.status !== 429) throw e;
    }
    await wait(pause);
  }
}

const plain = (text: string) => Uint8Array.from(atob(text), c => c.charCodeAt(0));
export type PackedClip = [url: string, from: number, size: number];
function isPackedClip(value: unknown): value is PackedClip {
  return Array.isArray(value) && value.length === 3 && typeof value[0] === "string" && value[0].length > 0
    && Number.isSafeInteger(value[1]) && value[1] >= 0 && Number.isSafeInteger(value[2]) && value[2] > 0;
}
export async function clip(value: unknown): Promise<ArrayBuffer> {
  if (typeof value === "string") return plain(value).buffer;
  if (!isPackedClip(value)) throw new Error("missing");
  const [url, from, size] = value, pack = await file(url);
  if (from + size > pack.size) throw new Error("missing");
  return pack.slice(from, from + size).arrayBuffer();
}

const SLICE = 4_000_000;
export function hostPart(id: string, body: Buffer, store: (slice: Buffer) => Download): string {
  const tag = (where: string) => `<script type="text/plain" id="${id}" ${where}></script>`;
  if (body.length <= SLICE) { const { url, bytes } = store(body); return tag(`data-url="${url}" data-bytes="${bytes}"`); }
  const slices = Array.from({ length: Math.ceil(body.length / SLICE) }, (_, i) => store(body.subarray(i * SLICE, (i + 1) * SLICE)));
  return tag(`data-parts='${JSON.stringify(slices)}'`);
}
function hosted(id: string): Download[] {
  const { parts, url, bytes } = document.getElementById(id)?.dataset ?? {};
  if (parts) return JSON.parse(parts);
  return url ? [{ url, bytes: Number(bytes) }] : [];
}

export async function preloadHosted(ids: readonly string[]): Promise<void> {
  const parts = ids.flatMap(hosted);
  if (!parts.length) return;
  (await collect(parts, "Fetching the trail", 0.55)).forEach((blob, i) => kept.set(parts[i].url, Promise.resolve(blob)));
  const later: string[] = JSON.parse(document.getElementById("later")?.textContent || "[]");
  void (async () => { for (const url of later) await file(url).catch(() => undefined); })();
}

export async function unpack(id: string) {
  const files = hosted(id);
  const packed = new Blob(files.length ? await Promise.all(files.map(f => file(f.url))) : [plain(document.getElementById(id)?.textContent ?? "")]);
  return new Response(packed.stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
}
/** Moves the loading bar and lets the browser draw it before the next heavy piece of work. */
export async function loading(part: number, text: string) { progress(part, text); await wait(24); }
/** The race is on screen: fade the loading picture away. */
export function loaded() { const e = document.getElementById("load"); if (!e || e.classList.contains("broke")) return; e.classList.add("gone"); setTimeout(() => e.remove(), 700); }
