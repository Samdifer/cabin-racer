import { KINDS } from "./birds";
import { isObject } from "./rider";
import { saveKey } from "./session";

/** Small pictures by the id of the bird. They stay in this browser, apart from the progress, so losing one costs nothing. */
export type Album = Record<string, string>;
const KEY = saveKey("cabin-racer-photos"), WIDE = 240, TALL = 160, MOST = 60000;
function albums(): Album[] {
  let saved: unknown = null;
  try { saved = JSON.parse(localStorage.getItem(KEY) ?? "null"); } catch { /* Blocked or broken: the board shows the guide's pictures. */ }
  return [0, 1].map(seat => {
    const v: unknown = Array.isArray(saved) ? saved[seat] : null, out: Album = {};
    if (isObject(v)) for (const { id } of KINDS) { const url = v[id]; if (typeof url === "string" && url.length <= MOST && /^data:image\/jpeg;base64,[\w+/]+=*$/.test(url)) out[id] = url; }
    return out;
  });
}
export const album = (seat: number) => albums()[seat] ?? {};
export function keepPhoto(seat: number, bird: string, url: string, mine: readonly string[]) {
  const all = albums(), own = { ...all[seat], [bird]: url };
  all[seat] = Object.fromEntries(Object.entries(own).filter(([id]) => mine.includes(id)));
  try { localStorage.setItem(KEY, JSON.stringify(all)); } catch { /* Full or blocked. */ }
}

/** The middle of one rider's view, as fractions [left, bottom, width, height] of the game. Call it right after the scene was drawn: the browser clears the picture after that. Null when it cannot be read. */
export function snapshot(game: HTMLCanvasElement, [left, bottom, width, height]: readonly number[]) {
  try {
    const w = width * game.width, h = height * game.height, tall = Math.min(h * 0.6, w * TALL / WIDE), wide = tall * WIDE / TALL;
    const small = document.createElement("canvas"); small.width = WIDE; small.height = TALL;
    const pen = small.getContext("2d"); if (!pen) return null;
    pen.drawImage(game, left * game.width + (w - wide) / 2, (1 - bottom - height) * game.height + (h - tall) / 2, wide, tall, 0, 0, WIDE, TALL);
    const { data } = pen.getImageData(0, 0, WIDE, TALL); if (data.every((v, k) => v === data[k % 4])) return null;
    const url = small.toDataURL("image/jpeg", 0.72); return url.startsWith("data:image/jpeg") && url.length <= MOST ? url : null;
  } catch { return null; }
}
