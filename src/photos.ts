import { KINDS } from "./birds";
import { credit, type Job, pictured } from "./jobs";
import { LEGENDS, WHO, type Who } from "./legends";
import type { Pack } from "./logbook";
import type { Target } from "./optics";
import { isObject } from "./rider";
import { saveKey } from "./session";

/** Small pictures by the id of the bird or legend. They stay in this browser, apart from the progress, so losing one costs nothing. */
export type Album = Record<string, string>;
const IDS = [...KINDS.map(k => k.id), ...WHO], KEY = saveKey("cabin-racer-photos"), WIDE = 240, TALL = 160, MOST = 60000;
function albums(): Album[] {
  let saved: unknown = null;
  try { saved = JSON.parse(localStorage.getItem(KEY) ?? "null"); } catch { /* Blocked or broken: the board shows the guide's pictures. */ }
  return [0, 1].map(seat => {
    const v: unknown = Array.isArray(saved) ? saved[seat] : null, out: Album = {};
    if (isObject(v)) for (const id of IDS) { const url = v[id]; if (typeof url === "string" && url.length <= MOST && /^data:image\/jpeg;base64,[\w+/]+=*$/.test(url)) out[id] = url; }
    return out;
  });
}
export const album = (seat: number) => albums()[seat] ?? {};
/** Keeps this picture and those in `mine`, and drops the rest. True when it can be read back. */
export function keepPhoto(seat: number, subject: string, url: string, mine: readonly string[]) {
  const all = albums(), own = { ...all[seat], [subject]: url };
  all[seat] = Object.fromEntries(Object.entries(own).filter(([id]) => id === subject || mine.includes(id)));
  try { localStorage.setItem(KEY, JSON.stringify(all)); } catch { /* Full or blocked. */ }
  return album(seat)[subject] === url;
}
/** One press of the shutter on a legend. It counts only if the legend is in the middle of the frame that was drawn and its picture was saved. */
export function shootLegend(pack: Pack, seat: number, who: Who, now: Target | null, picture: () => string | null): { missed: string } | { paid: Job[] | null } {
  if (now?.type !== "legend" || now.who !== who) return { missed: `${LEGENDS[who]} got out of the picture` };
  const url = picture(); if (!url) return { missed: "The picture did not come out. Try again" };
  if (!keepPhoto(seat, who, url, pictured(pack))) return { missed: "Picture not saved. Browser storage is full or blocked" };
  return { paid: credit(pack, { kind: "legend", who }) };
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
