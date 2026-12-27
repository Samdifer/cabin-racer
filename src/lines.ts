import text from "./lines.json";
import type { Names } from "./school";
export interface Line { id: string; who: string; text: string }
/** Everybody who talks: the name on the box and the colour of their badge. */
export const VOICES: Record<string, [name: string, color: string]> = {
  tom: ["Tom Collins", ""], eric: ["Eric Young", "#2c7a3f"], santa: ["Santa", "#c4161f"], bob: ["Bob", "#b3202c"], dody: ["Dody", "#7c3f98"], marge: ["Marge", "#027f91"], otis: ["Otis", "#7a4b2c"], dot: ["Dot", "#e58aa8"],
  walt: ["Walt", "#2c7a3f"], juniper: ["Juniper", "#2b3a55"], hank: ["Hank", "#7a4b2c"], pearl: ["Pearl", "#027f91"], fisher: ["Angler", "#3d74b8"], fisher2: ["Angler", "#e34d22"], skier: ["Skier", "#5aa9e6"], loretta: ["Loretta", "#1f6b4a"],
};
const all = Object.entries(text as Record<string, string>), last = new Map<string, string>(), line = (id: string, t: string): Line => ({ id, who: id.split(".")[0], text: t });
/** The line with this very id, or one of `prefix.1`, `prefix.2` and so on, and not the one that came last time. */
export function pick(prefix: string): Line {
  const mine = all.filter(([id]) => id === prefix || (id.startsWith(`${prefix}.`) && /^\d+$/.test(id.slice(prefix.length + 1)))), some = mine.length > 1 ? mine.filter(([id]) => id !== last.get(prefix)) : mine, one = some[Math.floor(Math.random() * some.length)]; if (!one) throw new Error(`no line ${prefix}`);
  last.set(prefix, one[0]); return line(...one);
}
/** `{go}` and its kind become what that button is called for this player. */
export const buttons = (t: string, n: Names) => t.replace(/\{(\w+)\}/g, (_, k: string) => n[k as keyof Names]);
/** What Tom Collins tells whoever asks, and the loading screen. */
export const TIPS = all.filter(([id]) => id.startsWith("tom.tip.")).map(([, t]) => t);
/** The recording that goes with what an angler just said; none when the fish is not in the script. */
export const angler = (said: string): Line | null => { const l = all.find(([id, t]) => /^fisher2?\.fish/.test(id) && t.startsWith(said.slice(0, 14))); return l ? line(...l) : null; };
/** What Tom Collins makes of a finished race. */
export const verdict = (place: number, of: number) => pick(of < 2 ? "tom.solo" : place === 1 ? "tom.win" : place <= 3 ? "tom.podium" : `tom.lost.${(place === of ? [2, 3] : [1, 3])[Math.floor(Math.random() * 2)]}`);
