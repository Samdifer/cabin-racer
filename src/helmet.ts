import { rng } from "./util";

/** Seconds a golden helmet lasts, and its tune, so the closing cadence lands as the gold runs out. */
export const GOLD_TIME = 7;
/** Samples a second: enough for the brightest bell, and half the work of a full rate. */
export const RATE = 24000;
const BEATS = 16, BEAT = GOLD_TIME / BEATS, PEAK = 0.5;

/** Bells, [beat, MIDI note]. */
export const MELODY: readonly (readonly [number, number])[] = [
  [0, 74], [0.5, 78], [0.75, 81], [1.25, 83], [1.5, 81], [2.25, 78], [2.5, 81], [3, 86], [3.5, 81],
  [4, 83], [4.5, 78], [4.75, 83], [5.25, 86], [5.5, 85], [6.25, 83], [6.5, 81], [7, 78], [7.5, 76],
  [8, 79], [8.5, 83], [8.75, 86], [9.25, 88], [9.5, 86], [10.25, 83], [10.5, 81], [11, 83], [11.5, 79],
  [12, 76], [12.5, 79], [12.75, 83], [13.25, 81], [13.5, 79], [14, 81], [14.25, 85], [14.5, 88], [15, 86],
];
/** [beats, bass, plucks]: D, Bm, G, Em, then A to D in the last half bar. */
const CHORDS: readonly (readonly [number, number, readonly number[]])[] = [
  [4, 50, [62, 66, 69]], [4, 47, [59, 62, 66]], [4, 43, [59, 62, 67]], [2, 52, [59, 64, 67]], [1, 45, [57, 61, 64]], [1, 50, [62, 66, 69]],
];
/** Partials, [multiple, loudness, decay per second]. */
const BELL = [[1, 0.3, 6], [2, 0.12, 9], [3, 0.05, 16], [5.4, 0.035, 34]] as const;
const BASS = [[1, 0.34, 7], [2, 0.2, 9], [3, 0.08, 12]] as const;
const PLUCK = [[1, 0.085, 13], [2, 0.03, 20]] as const;

export const hertz = (note: number): number => 440 * 2 ** ((note - 69) / 12);

/** One turn of the tune. What still rings at the end is folded onto the start, so it loops without a seam. */
export function helmetTheme(): Float32Array {
  const sr = RATE, d = new Float32Array(Math.round(sr * GOLD_TIME)), dice = rng(7);
  const put = (beat: number, seconds: number, sample: (t: number) => number) => {
    const from = Math.round(beat * BEAT * sr), n = Math.floor(seconds * sr);
    for (let i = 0; i < n; i++) d[(from + i) % d.length] += sample(i / sr);
  };
  const strike = (beat: number, note: number, partials: readonly (readonly [number, number, number])[], loud = 1) => {
    for (const [k, level, decay] of partials) {
      // A decaying sine by recurrence: two multiplications a sample instead of a sine and an exponential.
      const w = (2 * Math.PI * hertz(note) * k) / sr, r = Math.exp(-decay / sr), a = 2 * r * Math.cos(w), b = r * r;
      let y = 0, last = -level * loud * Math.sin(w) / r, at = Math.round(beat * BEAT * sr);
      for (let n = Math.floor((6.5 / decay) * sr); n > 0; n--) { d[at] += y; const next = a * y - b * last; last = y; y = next; if (++at === d.length) at = 0; }
    }
  };
  const highPassedNoise = () => { let x = 0, y = 0; return () => { const n = dice() * 2 - 1, out = n - 2 * x + y; y = x; x = n; return out; }; };
  const brush = (beat: number, level: number, attack: number, decay: number) => {
    const noise = highPassedNoise(); put(beat, 6 / decay, t => noise() * level * Math.min(1, t / attack) * Math.exp(-t * decay));
  };

  for (const [beat, note] of MELODY) strike(beat, note, BELL);
  let beat = 0;
  for (const [beats, bass, chord] of CHORDS) for (const end = beat + beats; beat < end; beat++) {
    const last = beat === BEATS - 1;
    strike(beat, bass, BASS);
    if (!last) strike(beat + 0.5, bass + 12, BASS, 0.55);
    if (!last) for (const note of chord) strike(beat + 0.5, note, PLUCK);
    if (beat % 2) brush(beat, 0.03, 0.012, 16);
    else put(beat, 0.2, t => 0.4 * Math.sin(2 * Math.PI * (52 * t + 3 * (1 - Math.exp(-t * 28)))) * Math.exp(-t * 20));
    brush(beat + 0.5, 0.035, 0.002, 45);
    if (!last) brush(beat + 0.75, 0.014, 0.002, 60);
  }
  const top = d.reduce((m, x) => Math.max(m, Math.abs(x)), 0);
  for (let i = 0; i < d.length; i++) d[i] *= PEAK / top;
  return d;
}

/** Whether anybody at this screen rides in gold. A rival's helmet, or one kept past the finish, makes no music. */
export const anyGold = (riders: readonly { done: number; power: { gold: number } }[]): boolean => riders.some(s => !s.done && s.power.gold > 0);
