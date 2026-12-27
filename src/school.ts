import type { Scheme } from "./input";
import { buttons, pick } from "./lines";
import { named } from "./rider";
import type { Input, Sled } from "./sim";
/** The nine things Tom Collins teaches. His words are in lines.json. No drawing here, so the whole lesson can be tested as plain data. */

/** The names of one player's controls, as Tom would say them. What stands in [brackets] is drawn as the button itself. */
export interface Names { go: string; steer: string; brake: string; drift: string; boost: string; call: string; toss: string; use: string; look: string }
const PAD: Names = { go: "[R2]", steer: "the [L] left stick", brake: "[L2]", drift: "[Circle]", boost: "[Cross]", call: "[R1] + [R2]", toss: "[Square]", use: "[Triangle]", look: "[L2]" };
/** `half` is the half of the keyboard. `xbox` renames the buttons for a controller with letters on it. */
export const keyNames = (half: number, kind: Scheme = "keys", xbox = false): Names => kind === "touch"
  ? { go: "Go", steer: "your left thumb", brake: "Brake", drift: "Drift", boost: "Boost", call: "the yellow button", toss: "Throw", use: "the yellow button", look: "Look" }
  : kind === "pad" ? (xbox ? { ...PAD, go: "[RT]", brake: "[LT]", drift: "[B]", boost: "[A]", call: "[RB] + [RT]", toss: "[X]", use: "[Y]", look: "[LT]" } : PAD)
  : half ? { go: "[↑]", steer: "[←] and [→]", brake: "[↓]", drift: "[Enter]", boost: "[Right Shift]", call: "[Backspace]", toss: "[K]", use: "[Period (.)]", look: "[Comma (,)]" }
  : { go: "[W]", steer: "[A] and [D]", brake: "[S]", drift: "[Space]", boost: "[Left Shift]", call: "[R]", toss: "[F]", use: "[E]", look: "[Q]" };

/** What the pupil has shown so far in the current step, in seconds. */
interface Seen { t: number; left: number; right: number; slide: number; boost: number; over: number; towed: boolean }
const fresh = (): Seen => ({ t: 0, left: 0, right: 0, slide: 0, boost: 0, over: 0, towed: false });
interface Step { /** The step is about calling for help, so the button is shown. */ ask?: true; /** Sets the sled up for the step, or holds it there. */ start?: (s: Sled) => void; hold?: (s: Sled) => void; done: (q: Seen, s: Sled, i: Input) => boolean }
const speed = (s: Sled) => Math.hypot(s.vx, s.vz);
export const STEPS: Step[] = [
  { done: (_, s) => speed(s) > 15 },
  { done: q => q.left > 0.35 && q.right > 0.35 },
  { done: (_, s, i) => i.brake > 0.3 && speed(s) < 6.7 },
  { done: q => q.slide > 0.7 },
  { start: s => { s.charge = 1; }, done: q => q.boost > 0.9 },
  { hold: s => { s.charge = Math.min(s.charge, 0.04); }, done: (q, s) => q.over > 0.5 && s.mode !== 2 && s.dead <= 0 },
  { start: s => { s.heat = Math.max(s.heat, 0.8); }, done: (_, s) => s.heat < (s.surface === "snow" ? 0.35 : 0.08) },
  { ask: true, done: q => q.towed },
  { done: q => q.t > 8 },
];

export class Lesson {
  at = 0; private seen = fresh();
  constructor(public names: Names, private who: string) {}
  get over() { return this.at >= STEPS.length; }
  get ask() { return !!STEPS[this.at]?.ask; }
  get text() { return named(buttons(this.line.text, this.names), this.who); }
  get line() { return pick(`tom.step${Math.min(this.at, STEPS.length - 1)}`); }
  towed() { this.seen.towed = true; }
  /** True when a step was just finished. */
  update(s: Sled, i: Input, dt: number): boolean {
    if (this.over) return false; const step = STEPS[this.at], q = this.seen, fast = speed(s) > 8; if (q.t === 0) step.start?.(s); step.hold?.(s); q.t += dt;
    if (s.dead > 0) { q.over = 0; return false; }
    if (fast && i.steer < -0.3) q.left += dt; if (fast && i.steer > 0.3) q.right += dt; if (s.drifting) q.slide += dt; if (s.mode === 1) q.boost += dt; if (s.mode === 2) q.over += dt;
    if (q.t < 1.2 || !step.done(q, s, i)) return false; this.at++; this.seen = fresh(); return true;
  }
}

