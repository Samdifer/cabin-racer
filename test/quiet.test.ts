import { expect, spyOn, test } from "bun:test";
import { Audio3 } from "../src/audio";
import { oneInFive } from "../src/camps";
import { Flight } from "../src/flight";
import { makeSled, MPH } from "../src/sim";
import { birdsMuted, gale } from "../src/weather";

const still = { driver: null, speed: 0 }, at = (mph: number) => mph / MPH;
const riding = (mph: number, more = {}) => ({ walker: { onFoot: false, speed: 0 }, sled: makeSled(0, { vx: at(mph), ...more }) });
const walking = (mph: number, sled = 0) => ({ walker: { onFoot: true, speed: at(mph) }, sled: makeSled(0, { vx: at(sled) }) });

test("birds are silent in a blizzard from its first moment, and in a passing storm while it blows", () => {
  const calm = [riding(0)]; expect(gale("blizzard", 0)).toBe(0); expect(birdsMuted("blizzard", 0, calm, still)).toBe(true);
  expect(birdsMuted("storm", 0, calm, still)).toBe(false); expect(birdsMuted("storm", 0.01, calm, still)).toBe(true); expect(birdsMuted("fair", 0, calm, still)).toBe(false);
});
test("birds are silent once anybody goes over 150 mph, at whatever carries them now", () => {
  const muted = (riders: ReturnType<typeof riding | typeof walking>[], kitty: { driver: number | null; speed: number } = still) => birdsMuted("fair", 0, riders, kitty);
  expect(muted([riding(150)])).toBe(false); expect(muted([riding(150.1)])).toBe(true); expect(muted([riding(-151)])).toBe(true);
  expect(muted([riding(20), riding(151)])).toBe(true); expect(muted([riding(151), riding(20)])).toBe(true); expect(muted([riding(20), riding(150)])).toBe(false);
  const flight = new Flight(at(200)); expect(muted([riding(20, { flight })])).toBe(true); flight.v = at(150); expect(muted([riding(200, { flight })])).toBe(false);
  expect(muted([walking(151)])).toBe(true); expect(muted([walking(3, 300)])).toBe(false);
  expect(muted([walking(0), walking(0)], { driver: 1, speed: at(-151) })).toBe(true); expect(muted([walking(200)], { driver: 0, speed: at(7) })).toBe(false); expect(muted([walking(0)], { driver: null, speed: at(200) })).toBe(false);
});

function fakeRecordings(names: string[]) {
  const started: string[] = [], stopped: string[] = [], waiting: (() => void)[] = [], world = { slow: false, state: "running" };
  const param = () => ({ value: 1, setTargetAtTime() {}, cancelScheduledValues() {}, setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {} });
  const node = (more = {}) => ({ connect: (to: unknown) => to, disconnect() {}, gain: param(), pan: param(), frequency: param(), Q: param(), playbackRate: param(), threshold: param(), knee: param(), ratio: param(), attack: param(), release: param(), ...more });
  class Quiet extends EventTarget {
    currentTime = 1; sampleRate = 100; destination = node(); get state() { return world.state; }
    createGain = () => node(); createStereoPanner = () => node(); createBiquadFilter = () => node(); createWaveShaper = () => node(); createDynamicsCompressor = () => node(); createMediaElementSource = () => node();
    createBufferSource = () => { const src = node({ buffer: { name: "" }, start: () => started.push(src.buffer.name), stop: () => stopped.push(src.buffer.name) }) as ReturnType<typeof node> & { buffer: { name: string } }; return src; };
    async decodeAudioData(file: ArrayBuffer) { const name = names[file.byteLength - 1]; if (world.slow) await new Promise<void>(go => waiting.push(go)); return { name, length: 10, sampleRate: 100, numberOfChannels: 1, getChannelData: () => new Float32Array(10) }; }
    async resume() { world.state = "running"; } async suspend() { world.state = "suspended"; }
  }
  const files = Object.fromEntries(names.map((n, i) => [n, Buffer.alloc(i + 1).toString("base64")]));
  Object.assign(globalThis, { AudioContext: Quiet, Audio: class extends EventTarget { volume = 0; paused = true; pause() {} }, location: { protocol: "file:" }, document: Object.assign(new EventTarget(), { hidden: false, getElementById: () => ({ textContent: JSON.stringify(files) }) }) });
  return { started, stopped, waiting, world, songs: () => started.filter(n => n.startsWith("bird.")) };
}
const settle = async () => { for (let i = 0; i < 60; i++) await Promise.resolve(); await new Promise(go => setImmediate(go)); };
async function mixer(body: (a: Audio3, s: ReturnType<typeof fakeRecordings>) => Promise<void>) {
  const kept = Object.fromEntries(["AudioContext", "Audio", "location", "document"].map(k => [k, Object.getOwnPropertyDescriptor(globalThis, k)])), tick = spyOn(globalThis, "setInterval").mockImplementation((() => 0) as never), warn = spyOn(console, "warn").mockImplementation(() => {});
  try { const s = fakeRecordings(["bird.eagle", "bird.owl", "bird.jay", "pickup", "trick"]); await body(new Audio3(), s); }
  finally { tick.mockRestore(); warn.mockRestore(); for (const [k, d] of Object.entries(kept)) if (d) Object.defineProperty(globalThis, k, d); else Reflect.deleteProperty(globalThis, k); }
}
const hear = async (a: Audio3, ...cues: Parameters<Audio3["cue"]>[0][]) => { for (const c of cues) a.cue(c); await settle(); };

test("the rush stops a bird in mid-call, lets no new one start, and leaves every other sound alone", () => mixer(async (a, s) => {
  a.start(); await settle(); await hear(a, "pickup", "bird.eagle"); expect(s.started).toEqual(["pickup", "bird.eagle"]);
  a.muteBirds(true); expect(s.stopped).toEqual(["bird.eagle"]);
  await hear(a, "bird.owl", "trick"); expect(s.started).toEqual(["pickup", "bird.eagle", "trick"]);
  a.muteBirds(true); expect(s.stopped).toEqual(["bird.eagle"]);
  a.muteBirds(false); await settle(); expect(s.songs()).toEqual(["bird.eagle"]);
  await hear(a, "bird.owl"); expect(s.songs()).toEqual(["bird.eagle", "bird.owl"]);
}));
test("a call that still waits for its recording is forgotten, not saved for later", () => mixer(async (a, s) => {
  a.start(); await settle(); s.world.slow = true; await hear(a, "bird.jay"); expect(s.started).toEqual([]); expect(s.waiting.length).toBeGreaterThan(0);
  a.muteBirds(true); a.muteBirds(false); while (s.waiting.length) { s.waiting.shift()?.(); await settle(); }
  expect(s.songs()).toEqual([]);
}));
test("a call held back by the browser is forgotten too, and a new ride keeps the silence", () => mixer(async (a, s) => {
  a.start(); await settle(); await hear(a, "bird.owl"); expect(s.songs()).toEqual(["bird.owl"]);
  s.world.state = "suspended"; await hear(a, "bird.eagle", "trick"); a.muteBirds(true); a.muteBirds(false); s.world.state = "running"; await hear(a, "pickup"); expect(s.started).toEqual(["bird.owl", "trick", "pickup"]);
  a.muteBirds(true); a.clear(); await hear(a, "bird.jay"); expect(s.songs()).toEqual(["bird.owl"]);
}));
test("silence asked for before the first touch holds after it, and ends without a burst", () => mixer(async (a, s) => {
  a.muteBirds(true); await hear(a, "bird.jay"); a.start(); await settle(); await hear(a, "bird.jay"); expect(s.songs()).toEqual([]);
  a.muteBirds(false); await settle(); expect(s.songs()).toEqual([]); await hear(a, "bird.jay"); expect(s.songs()).toEqual(["bird.jay"]);
}));

test("anglers speak up for one pass in five, decided once for riders who pass together", () => {
  const dice = spyOn(Math, "random");
  try {
    dice.mockReturnValue(0.2); const camp = {}; expect(oneInFive(camp, 0)).toBe(false);
    dice.mockReturnValue(0.1999); for (const t of [0, 0.02, 0.5, 3.9]) expect(oneInFive(camp, t)).toBe(false); expect(dice).toHaveBeenCalledTimes(1);
    expect(oneInFive({}, 0.02)).toBe(true); expect(oneInFive(camp, 8)).toBe(true); expect(oneInFive(camp, 8.02)).toBe(false); expect(dice).toHaveBeenCalledTimes(3);
  } finally { dice.mockRestore(); }
});
