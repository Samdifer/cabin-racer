/** The radio: finished songs in the `radio` folder beside the page, streamed one at a time so the page itself stays small. `tools/radio.py` makes the folder and the list. */
export interface Song { id: string; title: string; artist: string; station: string }
/** The packer puts the list in #radio, station by station. */
export const SONGS: readonly Song[] = typeof document === "undefined" ? [] : (JSON.parse(document.getElementById("radio")?.textContent || "[]") as Song[]);

export const songOf = (id: string, list = SONGS) => list.find(s => s.id === id);
const step = <T>(list: readonly T[], at: number, by: number) => list[(at + by + list.length) % list.length];
/** The next song on the same station, round and round. */
export function skip(id: string, by: number, list = SONGS): string { const now = songOf(id, list); if (!now) return ""; const on = list.filter(s => s.station === now.station); return step(on, on.indexOf(now), by).id; }
/** The next station, somewhere in its songs. "" is the station without songs: the game's own score, which follows the ride. */
export function turn(id: string, by: number, list = SONGS): string {
  const all = ["", ...new Set(list.map(s => s.station))], to = step(all, all.indexOf(songOf(id, list)?.station ?? ""), by), on = list.filter(s => s.station === to);
  return on[Math.floor(Math.random() * on.length)]?.id ?? "";
}

/** Plays one song after another. `next` hears about every change the radio makes by itself; "" means it found no songs to play. */
export class Radio {
  private readonly el = new Audio(); private id = ""; private bad = 0; private want = 0; private readonly wired: boolean;
  constructor(ctx: AudioContext, to: AudioNode, next: (id: string) => void) {
    this.el.addEventListener("ended", () => next(skip(this.id, 1))); this.el.addEventListener("playing", () => { this.bad = 0; });
    this.el.addEventListener("error", () => { if (!this.id) return; console.warn("No radio song", this.id); next(++this.bad < 3 ? skip(this.id, 1) : ""); });
    // Through the mixer when the page comes from a server, because an iPhone ignores `volume`. A page opened as a file may not mix its neighbours, so there the element plays by itself.
    this.wired = location.protocol !== "file:"; if (this.wired) ctx.createMediaElementSource(this.el).connect(to);
  }
  tune(id: string): void { if (id === this.id) return; this.id = id; if (!id) return this.el.pause(); this.el.src = `radio/${id}.m4a`; this.play(); }
  /** Refused until the player has touched something; whoever hears the touch asks again. */
  play(): void { if (this.id && this.el.paused) void this.el.play().catch(() => undefined); }
  pause(): void { this.el.pause(); }
  level(v: number): void { this.want = v; }
  /** About every 100 ms: glides to the wanted loudness when no mixer does that. */
  settle(): void { if (!this.wired) this.el.volume = Math.min(1, Math.max(0, this.el.volume + (this.want - this.el.volume) * 0.4)); }
}
