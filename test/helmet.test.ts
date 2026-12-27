import { expect, spyOn, test } from "bun:test";
import { Audio3 } from "../src/audio";
import { anyGold, GOLD_TIME, helmetTheme, hertz, MELODY, RATE as SR } from "../src/helmet";

const BEAT = GOLD_TIME / 16, tune = helmetTheme();
function power(at: number, hz: number) {
  const n = Math.round(SR * 0.05), from = Math.round(at * SR); let re = 0, im = 0;
  for (let i = 0; i < n; i++) { const x = tune[(from + i + tune.length) % tune.length], a = (2 * Math.PI * hz * i) / SR; re += x * Math.cos(a); im += x * Math.sin(a); }
  return Math.hypot(re, im) / n;
}

test("every bell of the melody is struck on its beat", () => {
  for (const [beat, note] of MELODY) { const at = beat * BEAT, hz = hertz(note); expect(power(at, hz)).toBeGreaterThan(1.3 * power(at - 0.052, hz)); }
});
test("the tune lasts as long as a helmet, never clips, and closes on itself", () => {
  expect(tune.length).toBe(SR * GOLD_TIME); expect(tune.every(Number.isFinite)).toBe(true);
  const peak = tune.reduce((m, x) => Math.max(m, Math.abs(x)), 0); expect(peak).toBeCloseTo(0.5, 3);
  let step = 0; for (let i = 1; i < tune.length; i++) step = Math.max(step, Math.abs(tune[i] - tune[i - 1]));
  expect(Math.abs(tune[0] - tune[tune.length - 1])).toBeLessThan(step); expect(helmetTheme()).toEqual(tune);
});
test("only a rider here, still racing, brings the music", () => {
  const rider = (gold: number, done = 0) => ({ done, power: { gold } });
  expect(anyGold([])).toBe(false); expect(anyGold([rider(0), rider(0)])).toBe(false); expect(anyGold([rider(0), rider(0.01)])).toBe(true); expect(anyGold([rider(3, 90)])).toBe(false);
});

class Param { constructor(public value: number) {} setTargetAtTime(v: number) { this.value = v; } cancelScheduledValues() {} }
class Node {
  out: Node | null = null; gain = new Param(1); pan = new Param(0); frequency = new Param(0); Q = new Param(0); playbackRate = new Param(1);
  threshold = new Param(0); knee = new Param(0); ratio = new Param(0); attack = new Param(0); release = new Param(0);
  buffer: { name: string } | null = null; loop = false; from = 0; started = false; stopped = false;
  connect(to: Node) { this.out = to; return to; } disconnect() { this.out = null; }
  start(_at: number, from: number) { this.started = true; this.from = from; } stop() { this.stopped = true; }
}
const NAMES = ["race", "pickup", "hello"];
async function mixer(body: (a: Audio3, s: { sources: Node[]; radio: () => number; heard: (name: string) => number; tick: (seconds?: number) => void }) => Promise<void>) {
  const kept = ["AudioContext", "Audio", "location", "document"].map(k => [k, Object.getOwnPropertyDescriptor(globalThis, k)] as const), sources: Node[] = [], master = new Node();
  let settle = () => {}, ctx: Quiet | null = null, radio = { volume: 0 };
  const wave = (name: string, length: number) => ({ name, length, sampleRate: 1000, numberOfChannels: 1, d: new Float32Array(length), getChannelData() { return this.d; } });
  class Quiet extends EventTarget {
    currentTime = 1; sampleRate = 1000; state = "running"; destination = master; constructor() { super(); ctx = this; }
    createGain = () => new Node(); createStereoPanner = () => new Node(); createBiquadFilter = () => new Node(); createWaveShaper = () => new Node(); createDynamicsCompressor = () => new Node();
    createBuffer = (_: number, length: number) => wave("helmet", length); createBufferSource = () => { const n = new Node(); sources.push(n); return n; };
    async decodeAudioData(file: ArrayBuffer) { return wave(NAMES[file.byteLength - 1], 1000); }
    async resume() { this.state = "running"; } async suspend() { this.state = "suspended"; }
  }
  const files = JSON.stringify(Object.fromEntries(NAMES.map((n, i) => [n, Buffer.alloc(i + 1).toString("base64")])));
  Object.assign(globalThis, { AudioContext: Quiet, Audio: class extends EventTarget { volume = 0; paused = true; src = ""; constructor() { super(); radio = this; } pause() { this.paused = true; } async play() { this.paused = false; } }, location: { protocol: "file:" }, document: Object.assign(new EventTarget(), { hidden: false, getElementById: () => ({ textContent: files }) }) });
  const every = spyOn(globalThis, "setInterval").mockImplementation(((f: () => void) => { settle = f; return 0; }) as never), warn = spyOn(console, "warn").mockImplementation(() => {});
  const heard = (name: string) => { let level = 1, n: Node | null = sources.findLast(s => s.buffer?.name === name && s.started) ?? null; if (!n) return 0; while (n && n !== master) { level *= n.gain.value; n = n.out; } return n ? level : 0; };
  try { await body(new Audio3(), { sources, heard, radio: () => radio.volume, tick: (seconds = 0.1) => { for (let t = 0; t < seconds; t += 0.1) { if (ctx) ctx.currentTime += 0.1; settle(); } } }); }
  finally { every.mockRestore(); warn.mockRestore(); for (const [k, d] of kept) if (d) Object.defineProperty(globalThis, k, d); else Reflect.deleteProperty(globalThis, k); }
}
const decoded = async () => { for (let i = 0; i < 6; i++) await new Promise(go => setImmediate(go)); };
const racing = async (a: Audio3) => { a.start(); a.music("race", 1); await decoded(); };
const plays = (sources: Node[]) => sources.filter(s => s.buffer?.name === "helmet");

test("the helmet plays from the top over a softened score, and gives the score back", () => mixer(async (a, s) => {
  await racing(a); const score = s.heard("race"); expect(score).toBeGreaterThan(0); expect(s.heard("helmet")).toBe(0);
  a.helmet(true); const [src] = plays(s.sources); expect(src.loop).toBe(true); expect(src.from).toBe(0);
  expect(s.heard("helmet")).toBeGreaterThan(0); expect(s.heard("race")).toBeCloseTo(score * 0.2, 6);
  a.helmet(false); expect(s.heard("helmet")).toBe(0); expect(src.stopped).toBe(false); expect(s.heard("race")).toBeCloseTo(score, 6);
  s.tick(1); expect(src.stopped).toBe(true); expect(s.sources.filter(n => n.buffer?.name === "race")).toHaveLength(1);
  a.helmet(true); expect(plays(s.sources)).toHaveLength(2);
}));
test("two helmets that overlap share one tune until the last runs out", () => mixer(async (a, s) => {
  await racing(a); const riders = [{ done: 0, power: { gold: 2 } }, { done: 0, power: { gold: 0 } }], on: boolean[] = [];
  for (let t = 0; t < 40; t++) { if (t === 10) riders[1].power.gold = 2; a.helmet(anyGold(riders)); on.push(s.heard("helmet") > 0); s.tick(); for (const r of riders) r.power.gold -= 0.1; }
  expect(plays(s.sources)).toHaveLength(1); expect(on.indexOf(false)).toBeGreaterThan(28); expect(on.slice(on.indexOf(false))).not.toContain(true);
}));
test("a pause and a hidden tab silence it, and it comes back only while the helmet lasts", () => mixer(async (a, s) => {
  await racing(a); a.pause(true); const softly = s.heard("race"); a.pause(false);
  a.helmet(true); a.pause(true); expect(s.heard("helmet")).toBe(0); expect(s.heard("race")).toBeCloseTo(softly, 6); s.tick(1);
  a.pause(false); expect(s.heard("helmet")).toBeGreaterThan(0); expect(plays(s.sources)).toHaveLength(2);
  a.suspend(true); expect(s.heard("helmet")).toBe(0); a.suspend(false); expect(s.heard("helmet")).toBeGreaterThan(0);
  a.pause(true); a.helmet(false); a.pause(false); expect(s.heard("helmet")).toBe(0);
}));
test("leaving the race ends it, and the next race starts without it", () => mixer(async (a, s) => {
  await racing(a); const score = s.heard("race"); a.helmet(true); a.pause(true); a.clear(); a.pause(false); s.tick(1);
  expect(s.heard("helmet")).toBe(0); expect(plays(s.sources).every(n => n.stopped)).toBe(true); expect(s.heard("race")).toBeCloseTo(score, 6);
}));
test("it follows both volumes and speech, and leaves race cues alone", () => mixer(async (a, s) => {
  await racing(a); a.cue("pickup"); const cue = s.heard("pickup"); a.helmet(true); const full = s.heard("helmet"); expect(s.heard("pickup")).toBe(cue);
  a.volume(1, 0); expect(s.heard("helmet")).toBe(0); expect(s.heard("pickup")).toBe(cue); a.volume(0, 1); expect(s.heard("helmet")).toBe(0);
  a.volume(1, 1); a.voice(["hello"]); expect(s.heard("helmet")).toBeCloseTo(full * 0.45, 6);
}));
test("the radio is softened too, also where it plays past the mixer", () => mixer(async (a, s) => {
  a.tune("song"); await racing(a); s.tick(3); const loud = s.radio(); expect(loud).toBeGreaterThan(0); expect(s.heard("race")).toBe(0);
  a.helmet(true); s.tick(3); expect(s.radio()).toBeCloseTo(loud * 0.2, 2); expect(s.heard("helmet")).toBeGreaterThan(0);
  a.helmet(false); s.tick(3); expect(s.radio()).toBeCloseTo(loud, 2);
}));
test("a helmet put on before sound is allowed is heard once it is", () => mixer(async (a, s) => {
  a.helmet(true); expect(s.sources).toHaveLength(0); await racing(a); expect(s.heard("helmet")).toBeGreaterThan(0);
}));
