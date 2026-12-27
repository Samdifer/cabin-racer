// The packer stores recordings in #recordings as JSON. Sled boost follows live engine speed.
// Loops are reconciled: callers state what should sound, and a loop starts once its recording is decoded.
import { GOLD_TIME, helmetTheme, RATE } from "./helmet";
import { clip } from "./load";
import { Radio } from "./radio";
import { rng } from "./util";

export interface EngineState {
  motor?: boolean;
  speed: number; // 0..1.6, 1 = normal top speed
  throttle: number; // 0..1
  boost: number; // 0 none, 1 boost, 2 overdrive
  heat: number; // 0..1
  airborne: boolean;
  surface: "track" | "snow" | "ice";
  slip: number; // 0..1 sideways slide
  alive: boolean;
}
export type Cue =
  | "count" | "go" | "sonic" | "boost" | "overdrive" | "warning" | "smash" | "wreck" | "rebuild" | "land"
  | "pickup" | "trick" | "lap" | "finish" | "bump" | "door" | "click" | "whoosh" | "brick" | "roar" | "snort" | "toss" | "splat" | "gate"
  | "start" | "stop" | "mount" | "dismount" | "lights" | "close" | "ignite" | "damp" | "apart" | "build" | "cast" | "bite" | "reel" | "fish"
  | "boot" | "gold" | "pet" | "complete" | "walk.snow" | "walk.wood" | "walk.ice" | "stairs" | "jump" | "charged" | "last" | "reset" | "hook"
  | "avalanche" | "debris" | "dig" | "spray" | "horn"
  | "focus" | "pause" | "resume" | "branch" | "takedown" | "ice.land" | "record" | "brake" | "ice.brake" | "neigh" | "burst"
  | "bird.eagle" | "bird.hawk" | "bird.owl" | "bird.raven" | "bird.magpie" | "bird.jay" | "bird.chickadee" | "bird.grosbeak" | "bird.grouse";
/** What a rainbow horse says where a snowmobile would start, stop, roar or go to pieces. */
const HORSE: Partial<Record<Cue, Cue>> = { start: "neigh", overdrive: "neigh", stop: "snort", boost: "burst", wreck: "burst", rebuild: "burst" };

export const TRACKS = ["menu", "race", "ride", "cabin", "results", "night", "creek", "timber", "sand", "park", "final"] as const;
const BEDS = ["lake", "forest", "ridge", "creekBed", "nightBed", "room", "flakes"] as const;
const MOTORS = ["motorIdle", "motorLow", "motorCruise", "motorFast"] as const;
const RUNNING = ["tread", "powder", "ice", "drift", "wind"] as const;
export type Track = (typeof TRACKS)[number];
export type Ambience = (typeof BEDS)[number];
type Name = Cue | Track | Ambience | (typeof MOTORS)[number] | (typeof RUNNING)[number] | "rival" | "fire" | "blizzard" | "groomer" | "gallop" | "shimmer" | "helmet";

/** The score is optional: the tracks that a list keyed by recording id has. */
export const scoreOf = (list: object): Track[] => TRACKS.filter((id) => id in list);
/** NaN falls through to `lo`, so bad input can never reach an AudioParam. */
const clamp = (x: number, lo: number, hi: number): number => (x > lo ? (x < hi ? x : hi) : lo);
const rand = (lo: number, hi: number): number => lo + Math.random() * (hi - lo);

function gainNode(ctx: BaseAudioContext, value: number, to: AudioNode): GainNode {
  const g = ctx.createGain();
  g.gain.value = value;
  g.connect(to);
  return g;
}

/** A parameter that always glides, and skips the call when the target has not really moved. */
class Glide {
  private last: number;
  constructor(private readonly p: AudioParam, private readonly tc: number) {
    this.last = p.value;
  }
  to(v: number, t: number, tc = this.tc): void {
    if (v === this.last || (v !== 0 && Math.abs(v - this.last) <= Math.max(1e-4, Math.abs(this.last) * 0.001))) return;
    this.last = v;
    this.p.setTargetAtTime(v, t, tc);
  }
}

// ---------------------------------------------------------------- one-shot table

interface CueDef {
  /** Minimum seconds between two of the same cue on the same side. */
  gap: number;
  gain: number;
  /** Random pitch spread, so repeated hits and steps do not sound stamped. */
  vary?: number;
  /** Minor cues are dropped when all slots are busy; the others replace the oldest. */
  minor?: boolean;
}
const CUES: Record<Cue, CueDef> = {
  sonic: { gap: 1, gain: .6 },
  neigh: { gap: 1.2, gain: .62, vary: .07 }, burst: { gap: .15, gain: .95, vary: .09 },
  focus: { gap: .085, gain: .4, minor: true }, pause: { gap: .12, gain: .55 }, resume: { gap: .12, gain: .5 },
  branch: { gap: .12, gain: .65, vary: .12 }, takedown: { gap: .3, gain: .6 }, "ice.land": { gap: .12, gain: .78, vary: .07 },
  record: { gap: 1, gain: .7 }, brake: { gap: .3, gain: .65, vary: .08 }, "ice.brake": { gap: .3, gain: .6, vary: .07 },
  avalanche: { gap: 5, gain: 1.05 }, debris: { gap: 5, gain: .54 }, dig: { gap: .095, gain: .54, vary: .13 },
  spray: { gap: .15, gain: .36, vary: .16, minor: true }, horn: { gap: 1, gain: .67 },
  count: { gap: 0.2, gain: 0.7 }, go: { gap: 0.2, gain: 0.73 }, last: { gap: 0.5, gain: 0.8 }, lap: { gap: 0.3, gain: 0.7 }, finish: { gap: 0.5, gain: 0.9 },
  gate: { gap: 0.3, gain: 0.55 }, boost: { gap: 0.15, gain: 0.8 }, overdrive: { gap: 0.25, gain: 0.9 }, charged: { gap: 0.3, gain: 0.6 }, warning: { gap: 0.3, gain: 0.65 },
  smash: { gap: 0.07, gain: 0.9, vary: 0.1 }, wreck: { gap: 0.15, gain: 1, vary: 0.05 }, rebuild: { gap: 0.2, gain: 0.7 }, reset: { gap: 0.2, gain: 0.6 },
  land: { gap: 0.08, gain: 0.8, vary: 0.08 }, jump: { gap: 0.15, gain: 0.6, vary: 0.06 }, bump: { gap: 0.06, gain: 0.7, vary: 0.12, minor: true },
  whoosh: { gap: 0.08, gain: 0.5, vary: 0.1, minor: true }, toss: { gap: 0.08, gain: 0.5, vary: 0.1 }, splat: { gap: 0.06, gain: 0.7, vary: 0.12 },
  pickup: { gap: 0.05, gain: 0.6 }, gold: { gap: 0.2, gain: 0.7 }, trick: { gap: 0.15, gain: 0.6 }, complete: { gap: 0.5, gain: 0.8 },
  click: { gap: 0.03, gain: 0.45, minor: true }, brick: { gap: 0.025, gain: 0.5, vary: 0.1, minor: true }, build: { gap: 0.1, gain: 0.6 }, apart: { gap: 0.2, gain: 0.7 },
  start: { gap: 0.4, gain: 0.7 }, stop: { gap: 0.4, gain: 0.6 }, mount: { gap: 0.3, gain: 0.55 }, dismount: { gap: 0.3, gain: 0.55 }, hook: { gap: 0.2, gain: 0.6 },
  door: { gap: 0.2, gain: 0.65 }, close: { gap: 0.2, gain: 0.65 }, lights: { gap: 0.1, gain: 0.5 }, ignite: { gap: 0.3, gain: 0.6 }, damp: { gap: 0.3, gain: 0.55 },
  cast: { gap: 0.2, gain: 0.55 }, bite: { gap: 0.2, gain: 0.65 }, reel: { gap: 0.25, gain: 0.5 }, fish: { gap: 0.3, gain: 0.7 }, boot: { gap: 0.3, gain: 0.65 },
  roar: { gap: 0.8, gain: 0.9, vary: 0.05 }, snort: { gap: 0.5, gain: 0.7, vary: 0.06 }, pet: { gap: 0.3, gain: 0.5, vary: 0.05 },
  "walk.snow": { gap: 0.12, gain: 0.4, vary: 0.08, minor: true }, "walk.wood": { gap: 0.12, gain: 0.4, vary: 0.08, minor: true },
  "walk.ice": { gap: 0.12, gain: 0.4, vary: 0.08, minor: true }, stairs: { gap: 0.12, gain: 0.45, vary: 0.08, minor: true },
  "bird.eagle": { gap: 2, gain: 0.8 }, "bird.hawk": { gap: 2, gain: 0.8 }, "bird.owl": { gap: 2, gain: 0.8 }, "bird.raven": { gap: 2, gain: 0.7 }, "bird.magpie": { gap: 2, gain: 0.7 },
  "bird.jay": { gap: 2, gain: 0.7 }, "bird.chickadee": { gap: 2, gain: 0.7 }, "bird.grosbeak": { gap: 2, gain: 0.7 }, "bird.grouse": { gap: 2, gain: 0.9 },
};
const isBird = (name: Cue): boolean => name.startsWith("bird.");
/** Decoded ahead, because a late first play would be heard. The rest decode when first used. */
export const HOT: readonly Cue[] = ["click", "brick", "count", "go", "boost", "land", "bump", "smash", "wreck", "splat", "toss", "jump", "pickup", "gate", "walk.snow", "spray", "dig", "start", "pause", "resume"];
const MAX_SHOTS = 12;
/** A cue still waiting for its decode, or for the browser to let audio run, is dropped after this many ms. */
const STALE = 300;
const VOICE_SKIP_MS = 2000;

// ---------------------------------------------------------------- recordings

interface Clip {
  buffer: AudioBuffer;
  /** Seconds. What lies outside is MP3 encoder padding. */
  from: number;
  to: number;
}

function boom(ctx: BaseAudioContext): Clip {
  const sr = ctx.sampleRate, to = 1.5, buffer = ctx.createBuffer(1, Math.ceil(sr * to), sr), d = buffer.getChannelData(0), rand = rng(5); let low = 0, phase = 0;
  for (let i = 0; i < d.length; i++) {
    const t = i / sr, hit = (at: number) => (t < at ? 0 : Math.min(1, (t - at) / 0.006) * Math.exp(-(t - at) * 9)), k = hit(0) + 0.75 * hit(0.15);
    phase += (2 * Math.PI * (38 + 70 * Math.exp(-t * 7))) / sr; low += (rand() * 2 - 1 - low) * (0.012 + 0.07 * k);
    d[i] = Math.tanh(Math.sin(phase) * k * 0.6 + low * (k * 1.6 + 0.8 * Math.exp(-t * 3))) * Math.min(1, (to - t) * 5);
  }
  return { buffer, from: 0, to };
}

function theme(ctx: BaseAudioContext): Clip {
  const d = helmetTheme(), buffer = ctx.createBuffer(1, d.length, RATE);
  buffer.getChannelData(0).set(d);
  return { buffer, from: 0, to: GOLD_TIME };
}

/** Finds the encoder padding. A loop also gets a 10 ms crossfade over its seam, so it closes whatever the decoder left there. */
function trim(buffer: AudioBuffer, loop: boolean): Clip {
  const { length, sampleRate: sr } = buffer;
  const channels = Array.from({ length: buffer.numberOfChannels }, (_, c) => buffer.getChannelData(c));
  const quiet = (i: number): boolean => channels.every((d) => Math.abs(d[i] ?? 0) < 0.001);
  const reach = Math.min(Math.floor(0.08 * sr), length >> 2);
  let from = 0;
  while (from < reach && quiet(from)) from++;
  if (from === reach) from = 0;
  let to = length;
  while (length - to < reach && quiet(to - 1)) to--;
  if (length - to === reach) to = length;
  if (loop) {
    const n = Math.min(Math.floor(0.01 * sr), (to - from) >> 2);
    to -= n;
    for (const d of channels) for (let i = 0; i < n; i++) d[from + i] = ((d[from + i] ?? 0) * i + (d[to + i] ?? 0) * (n - i)) / n;
  }
  return { buffer, from: from / sr, to: to / sr };
}

function readRecordings(id: string): Partial<Record<string, unknown>> {
  try {
    const all: unknown = JSON.parse(document.getElementById(id)?.textContent || "{}");
    return typeof all === "object" && all ? { ...all } : {};
  } catch (e) {
    console.warn("Recordings unreadable, playing without sound", e);
    return {};
  }
}

const decode = async (ctx: BaseAudioContext, file: unknown): Promise<AudioBuffer> => ctx.decodeAudioData(await clip(file));

/** Decodes on demand, once per name, and lets go of the least recently started when over budget. */
class Clips {
  private static readonly BUDGET = 48e6; // bytes of PCM: about one stereo music track plus every loop and cue of a race
  readonly files = readRecordings("recordings");
  /** Oldest first. clip: undefined while decoding, null when missing or broken. */
  private readonly held = new Map<Name, { clip?: Clip | null; done: Promise<void> }>();
  constructor(private readonly ctx: BaseAudioContext, private readonly arrived: () => void) {}

  get(name: Name): Clip | null | undefined {
    const entry = this.held.get(name);
    if (!entry) return void this.load(name);
    this.held.delete(name);
    this.held.set(name, entry);
    return entry.clip;
  }

  /** One after another, so a phone never decodes the whole list at once. */
  async warm(names: readonly Name[]): Promise<void> {
    for (const n of names) await this.load(n);
  }

  private load(name: Name): Promise<void> {
    const known = this.held.get(name);
    if (known) return known.done;
    const entry: { clip?: Clip | null; done: Promise<void> } = { done: Promise.resolve() };
    this.held.set(name, entry);
    entry.done = this.decode(name).then((clip) => {
      entry.clip = clip;
      this.evict(name);
      this.arrived();
    });
    return entry.done;
  }

  private async decode(name: Name): Promise<Clip | null> {
    if (name === "sonic") return boom(this.ctx);
    try {
      if (name === "helmet") return theme(this.ctx);
      return trim(await decode(this.ctx, this.files[name]), !(name in CUES));
    } catch (e) {
      console.warn(`No recording for ${name}`, e);
      return null;
    }
  }

  private evict(keep: Name): void {
    const size = (c?: Clip | null): number => (c ? c.buffer.length * c.buffer.numberOfChannels * 4 : 0);
    let total = 0;
    for (const e of this.held.values()) total += size(e.clip);
    for (const [name, e] of this.held) {
      if (total <= Clips.BUDGET) return;
      if (name === keep || name === "helmet" || !e.clip) continue; // the helmet tune is small, and making it again would cost a frame
      total -= size(e.clip);
      this.held.delete(name); // a loop that is playing keeps its own reference
    }
  }
}

// ---------------------------------------------------------------- loops

/** One looping recording. It has a source only while it is audible. */
class Loop {
  private voice: { src: AudioBufferSourceNode; out: GainNode; level: Glide; rate: Glide } | null = null;
  private quietSince = Infinity;
  constructor(
    private readonly ctx: BaseAudioContext, private readonly clips: Clips, readonly name: Name, private readonly out: AudioNode,
    private readonly tc: number, private readonly fromTop = false,
  ) {}

  /** True once it can sound, or never will: the moment to fade out what it replaces. */
  ready(): boolean {
    return this.voice !== null || this.clips.get(this.name) !== undefined;
  }

  /** Call as often as you like: it only acts on a change. */
  to(level: number, t: number, rate = 1, tc = this.tc): void {
    const want = level > 0.002 ? level : 0;
    if (want && !this.voice) this.voice = this.begin(t, rate);
    if (!this.voice) return;
    this.voice.level.to(want, t, tc);
    this.voice.rate.to(rate, t, tc);
    this.quietSince = want ? Infinity : Math.min(this.quietSince, t);
    if (t - this.quietSince > this.tc * 10) this.end();
  }

  /** Short fade, then free the source. A stopped clock cannot fade, so there it is cut at once. */
  end(): void {
    if (!this.voice) return;
    const { src, out, level } = this.voice;
    const t = this.ctx.currentTime;
    this.voice = null;
    this.quietSince = Infinity;
    if (this.ctx.state !== "running") out.disconnect();
    level.to(0, t, 0.02);
    src.stop(t + 0.15);
  }

  private begin(t: number, rate: number): Loop["voice"] {
    const clip = this.clips.get(this.name);
    if (!clip) return null;
    const out = gainNode(this.ctx, 0, this.out);
    const src = this.ctx.createBufferSource();
    src.buffer = clip.buffer;
    src.loop = true;
    src.loopStart = clip.from;
    src.loopEnd = clip.to;
    src.playbackRate.value = rate;
    src.connect(out);
    src.onended = () => out.disconnect();
    src.start(t, this.fromTop ? clip.from : rand(clip.from, clip.to)); // random, so two sleds never run in phase
    return { src, out, level: new Glide(out.gain, this.tc), rate: new Glide(src.playbackRate, this.tc) };
  }
}

/** One rider's boost, synthesised. Presses steer the same three layers, so taps can never stack. */
class BoostVoice {
  private live: { out: GainNode; sources: AudioScheduledSourceNode[]; set: Record<"air" | "band" | "hum" | "pitch" | "low" | "growl", Glide> } | null = null;
  private noise: AudioBuffer | null = null;
  private on = false;
  private pressed = -Infinity;
  private last = -Infinity;
  /** 1 after four seconds' rest, 0 within one second of the last boost. */
  private fresh = 0;
  constructor(private readonly ctx: BaseAudioContext, private readonly to: AudioNode) {}

  update(boost: number, speed: number, t: number): void {
    const on = boost > 0;
    if (on && !this.on && t - this.last > 1) {
      this.fresh = Math.min(1, (t - this.last - 1) / 3);
      this.pressed = t;
    }
    this.on = on;
    if (on) {
      this.last = t;
      this.live ??= this.begin(t);
    }
    if (!this.live) return;
    if (t - this.last > 3) return this.free();
    const { set } = this.live;
    const age = t - this.pressed;
    const swell = this.fresh * Math.exp(-age * 3.2);
    const lift = on ? .56 + .42 * speed : 0;
    const over = clamp(boost - 1, 0, 1);
    set.air.to(.47 * swell + .018 * lift, t, .065);
    set.band.to(360 + 1420 * Math.exp(-age * 1.6) * this.fresh, t, .16);
    set.hum.to(.032 * lift + .06 * swell, t, on ? .1 : .22);
    set.pitch.to(82 + 177 * lift + 24 * over, t, on ? .34 : .35);
    set.low.to(on ? (.116 - .065 * swell) * (1 + .22 * over) : 0, t, on ? .105 : .28);
    set.growl.to(50 + 21 * lift - 6 * over, t, on ? .38 : .32);
  }

  /** Scene change: silence it, and let the next press count as fresh. */
  end(): void {
    this.on = false;
    this.last = this.pressed = -Infinity;
    this.free();
  }

  private free(): void {
    if (!this.live) return;
    const { out, sources } = this.live, t = this.ctx.currentTime;
    this.live = null;
    if (this.ctx.state !== "running") out.disconnect();
    out.gain.setTargetAtTime(0, t, 0.02);
    for (const s of sources) s.stop(t + 0.15);
  }

  private begin(t: number): NonNullable<BoostVoice["live"]> {
    const { ctx } = this;
    if (!this.noise) {
      this.noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const d = this.noise.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = rand(-1, 1);
    }
    const out = gainNode(ctx, .46, this.to);
    const air = gainNode(ctx, 0, out), hum = gainNode(ctx, 0, out), low = gainNode(ctx, 0, out);
    const filter = (type: BiquadFilterType, hz: number, to: AudioNode): BiquadFilterNode => {
      const f = ctx.createBiquadFilter();
      f.type = type; f.frequency.value = hz; f.Q.value = 0.7;
      f.connect(to);
      return f;
    };
    const osc = (type: OscillatorType, hz: number, to: AudioNode): OscillatorNode => {
      const o = ctx.createOscillator();
      o.type = type; o.frequency.value = hz;
      o.connect(to);
      return o;
    };
    const band = filter("bandpass", 320, air);
    const hiss = ctx.createBufferSource();
    hiss.buffer = this.noise; hiss.loop = true;
    hiss.connect(band);
    const turbine = osc("triangle", 72, hum), growl = osc("sawtooth", 40, filter("lowpass", 245, low));
    const sources = [hiss, turbine, growl];
    for (const s of sources) s.start(t);
    hiss.onended = () => out.disconnect();
    return { out, sources, set: {
      air: new Glide(air.gain, 0.12), band: new Glide(band.frequency, 0.5), hum: new Glide(hum.gain, 0.2),
      pitch: new Glide(turbine.frequency, 0.8), low: new Glide(low.gain, 0.14), growl: new Glide(growl.frequency, 0.6),
    } };
  }
}

const PARKED: EngineState = { speed: 0, throttle: 0, boost: 0, heat: 0, airborne: false, surface: "track", slip: 0, alive: false };

/** One mount: a snowmobile's four motor recordings crossfaded by revs, or a horse's hooves and fairy dust, and what it runs over. */
class Sled {
  readonly loops: readonly (Loop | BoostVoice)[];
  private readonly boost: BoostVoice;
  private readonly motors: readonly Loop[];
  private readonly gallop: Loop;
  private readonly shimmer: Loop;
  private readonly run: Record<(typeof RUNNING)[number], Loop>;
  private readonly set: Record<"out" | "pan" | "tone", Glide>;
  private revs = 0;
  private alive = false;

  /** `tune` sets the second sled a hair apart from the first. */
  constructor(ctx: BaseAudioContext, private readonly clips: Clips, bus: AudioNode, private readonly tune: number) {
    const pan = ctx.createStereoPanner();
    pan.connect(bus);
    const out = gainNode(ctx, 0, pan);
    const tone = ctx.createBiquadFilter();
    tone.type = "lowpass";
    tone.frequency.value = 3000;
    tone.connect(out);
    const loop = (name: Name, to: AudioNode, tc: number) => new Loop(ctx, clips, name, to, tc);
    this.motors = MOTORS.map((n) => loop(n, tone, 0.08));
    this.run = { tread: loop("tread", out, 0.08), powder: loop("powder", out, 0.08), ice: loop("ice", out, 0.08), drift: loop("drift", out, 0.06), wind: loop("wind", out, 0.2) };
    this.gallop = loop("gallop", out, 0.05);
    this.shimmer = loop("shimmer", out, 0.25);
    this.boost = new BoostVoice(ctx, out);
    this.loops = [...this.motors, this.gallop, this.shimmer, ...Object.values(this.run), this.boost];
    this.set = { out: new Glide(out.gain, 0.08), pan: new Glide(pan.pan, 0.1), tone: new Glide(tone.frequency, 0.08) };
  }

  update(state: EngineState | null, t: number, level: number, pan: number, horse: boolean): void {
    const on = state?.alive === true;
    if (on && !this.alive) void this.clips.warm([...(horse ? (["gallop", "shimmer", "neigh", "burst"] as const) : MOTORS), ...RUNNING]);
    this.alive = on;
    const s = on ? state : PARKED;
    const speed = clamp(s.speed, 0, 1.6);
    const gas = clamp(s.throttle, 0, 1);
    const heat = clamp(s.heat, 0, 1);
    const boost = clamp(s.boost, 0, 1);
    const over = clamp(s.boost - 1, 0, 1);
    const air = s.airborne;

    // CVT: the clutch grabs at once and holds the revs; speed only adds a slow creep on top. 0 idles, 1 is flat out.
    const clutch = clamp(Math.max(gas * 1.25, Math.min(speed * 0.9, 0.5)), 0, 1);
    const revs = 0.66 * clutch + 0.27 * speed + 0.07 * boost + 0.1 * over + 0.05 * heat + (air ? 0.1 + 0.24 * gas : 0);
    const tc = revs > this.revs ? 0.07 : 0.2;
    this.revs = revs;
    const at = clamp(revs, 0, 1) * (MOTORS.length - 1);
    const loud = on && !horse ? 0.6 + 0.35 * gas + 0.1 * boost + 0.1 * over : 0;
    this.motors.forEach((m, i) => {
      const near = clamp(1 - Math.abs(at - i), 0, 1); // equal power between neighbours, and each bends towards the other
      m.to(loud * Math.sin((near * Math.PI) / 2), t, this.tune * (1 + 0.1 * (at - i) + 0.12 * Math.max(0, revs - 1)), tc);
    });

    this.boost.update(horse ? 0 : boost + over, speed, t);
    // One recorded bound lasts 0.485 s; the rate keeps it with the legs in steed.ts. In the air the hooves are silent and the dust sings.
    const stride = 5 + 13 * clamp(speed, 0, 1);
    this.gallop.to(horse && on && !air ? 1.5 * Math.min(1, speed * 6) : 0, t, (this.tune * stride * 0.485) / (2 * Math.PI));
    this.shimmer.to(horse && on ? 0.12 + 0.4 * speed + 0.35 * boost + 0.25 * over + (air ? 0.3 : 0) : 0, t, this.tune * (0.9 + 0.12 * speed + 0.12 * over));

    this.set.out.to(on ? level : 0, t, on ? 0.08 : 0.04);
    this.set.pan.to(pan, t);
    this.set.tone.to(3000 + 9000 * gas + 3000 * speed, t);

    // Off the ground there is no track, snow or ice to hear: only the free-revving motor and the wind.
    const contact = air ? 0 : Math.min(1, speed * 1.5);
    const pace = 0.8 + 0.35 * speed;
    this.run.tread.to(s.surface === "track" ? contact * 0.42 : 0, t, pace);
    this.run.powder.to(s.surface === "snow" ? contact * 0.49 : 0, t, pace);
    this.run.ice.to(s.surface === "ice" ? contact * 0.55 : 0, t, pace);
    this.run.drift.to(contact * clamp(s.slip, 0, 1) * 0.6, t, 0.95 + 0.1 * speed);
    this.run.wind.to(0.57 * (speed / 1.6) ** 1.6 * (air ? 1.3 : 1), t, 0.9 + 0.15 * speed);
  }
}

// ---------------------------------------------------------------- voices

/** How much a line matters: 0 is chatter and waits for a silence, 2 is news and is never talked over by a 1. */
export type Rank = 0 | 1 | 2;

/** One mouth at a time. Lines are decoded when they are spoken and not kept: the next one is a different line. */
class Speech {
  private readonly files = readRecordings("voices");
  private now: { rank: Rank; src: AudioBufferSourceNode | null; out: GainNode } | null = null;
  constructor(private readonly ctx: BaseAudioContext, private readonly bus: AudioNode, private readonly changed: (on: boolean) => void) {}

  get busy(): boolean {
    return this.now !== null;
  }

  /** Says these lines one after another, on a horse in the words for horses. */
  say(ids: readonly string[], rank: Rank, volume: number, side: number, horse: boolean): void {
    const files = ids.map((id) => this.files[horse && `${id}.h` in this.files ? `${id}.h` : id]).filter((file) => file !== undefined);
    if (!files.length || (this.now && (rank === 0 || rank < this.now.rank))) return;
    this.stop();
    const pan = this.ctx.createStereoPanner();
    pan.pan.value = side;
    pan.connect(this.bus);
    const mine: NonNullable<Speech["now"]> = { rank, src: null, out: gainNode(this.ctx, volume, pan) };
    this.now = mine;
    this.changed(true);
    void this.run(mine, files);
  }

  stop(): void {
    const { now } = this;
    if (!now) return;
    this.now = null;
    const t = this.ctx.currentTime;
    now.out.gain.setTargetAtTime(0, t, 0.01);
    now.src?.stop(t + 0.06);
    this.changed(false);
  }

  private async run(mine: NonNullable<Speech["now"]>, files: readonly unknown[]): Promise<void> {
    try {
      for (const file of files) {
        const buffer = typeof file === "string" ? await decode(this.ctx, file)
          : await Promise.race([decode(this.ctx, file), new Promise<null>((late) => setTimeout(late, VOICE_SKIP_MS, null))]);
        if (this.now !== mine) return;
        if (!buffer) continue;
        const src = this.ctx.createBufferSource();
        src.buffer = buffer;
        src.connect(mine.out);
        mine.src = src;
        const over = new Promise((done) => (src.onended = done));
        src.start();
        await over;
        if (this.now !== mine) return;
      }
    } catch (e) {
      console.warn("Unreadable voice", e);
    }
    if (this.now === mine) this.stop();
  }
}

// ---------------------------------------------------------------- mixer

interface Shot {
  name: Cue;
  src: AudioBufferSourceNode;
  out: GainNode;
}

const MOTOR = 0.74;
const HELMET = 0.9, SCORE_UNDER_HELMET = 0.2;

class Mixer {
  private readonly clips: Clips;
  private readonly sleds: readonly [Sled, Sled];
  private readonly shotBus: GainNode;
  /** Songs play into this; a wreck dips it for a moment. */
  readonly duck: GainNode;
  readonly speech: Speech;
  private readonly vol: Record<"master" | "music" | "gate" | "hush" | "under" | "engines", Glide>;
  private readonly rivalLoop: Loop;
  private readonly rivalHooves: Loop;
  horses = false;
  private readonly blizzard: Loop;
  private readonly groomer: Loop;
  private readonly rivalTone: Glide;
  private readonly songs: readonly Loop[];
  private readonly helmet: Loop;
  private gold = false;
  private readonly beds: readonly Loop[];
  private readonly fire: Loop;
  private readonly lastCue = new Map<string, number>();
  private readonly shots = new Set<Shot>();
  private queue: { name: Cue; volume: number; pan: number; at: number }[] = [];
  private song: [Track | "off", number] = ["off", 0.5];
  private radio = false;
  private place: [Ambience | "off", boolean] = ["off", false];
  private enginesSeen = 0;
  private birdless = false;

  /** `talking` hears when somebody starts and stops speaking. */
  constructor(readonly ctx: BaseAudioContext, talking: (on: boolean) => void) {
    this.clips = new Clips(ctx, () => this.settle());
    // Final stage: straight up to 0.75, then bends and never passes 0.97. Input is halved to give the curve headroom.
    const ceiling = ctx.createWaveShaper();
    ceiling.curve = Float32Array.from({ length: 4097 }, (_, i) => {
      const x = i / 1024 - 2;
      const y = Math.abs(x);
      return Math.sign(x) * (y < 0.75 ? y : 0.75 + 0.22 * Math.tanh((y - 0.75) / 0.22));
    });
    ceiling.connect(ctx.destination);
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.knee.value = 12;
    comp.ratio.value = 4;
    comp.attack.value = 0.004;
    comp.release.value = 0.2;
    comp.connect(gainNode(ctx, 0.5, ceiling));
    const master = gainNode(ctx, 0.9, comp);
    // The world goes silent in a pause. Music does not pass this gate.
    const gate = gainNode(ctx, 1, master);
    const engineBus = gainNode(ctx, MOTOR, gate);
    const placeBus = gainNode(ctx, .32, gate);
    this.shotBus = gainNode(ctx, 1.1, gate);
    const music = gainNode(ctx, 0.8, master);
    const hush = gainNode(ctx, 1, music);
    const under = gainNode(ctx, 1, hush);
    this.duck = gainNode(ctx, 1, under);
    this.vol = { master: new Glide(master.gain, 0.05), music: new Glide(music.gain, 0.05), gate: new Glide(gate.gain, 0.02), hush: new Glide(hush.gain, 0.12), under: new Glide(under.gain, 0.3), engines: new Glide(engineBus.gain, 0.12) };
    this.speech = new Speech(ctx, gainNode(ctx, 1.5, gate), (on) => {
      this.vol.engines.to(on ? MOTOR * 0.5 : MOTOR, ctx.currentTime);
      talking(on);
    });

    this.songs = scoreOf(this.clips.files).map((n) => new Loop(ctx, this.clips, n, this.duck, 0.4, true));
    this.helmet = new Loop(ctx, this.clips, "helmet", hush, 0.07, true);
    this.beds = BEDS.map((n) => new Loop(ctx, this.clips, n, placeBus, 0.4));
    this.fire = new Loop(ctx, this.clips, "fire", placeBus, 0.4);
    this.blizzard = new Loop(ctx, this.clips, "blizzard", gate, .35);
    this.groomer = new Loop(ctx, this.clips, "groomer", engineBus, .12);
    this.sleds = [new Sled(ctx, this.clips, engineBus, 1), new Sled(ctx, this.clips, engineBus, 1.03)];
    const tone = ctx.createBiquadFilter();
    tone.type = "lowpass";
    tone.frequency.value = 800;
    tone.connect(engineBus);
    this.rivalTone = new Glide(tone.frequency, 0.1);
    this.rivalLoop = new Loop(ctx, this.clips, "rival", tone, 0.1);
    this.rivalHooves = new Loop(ctx, this.clips, "gallop", tone, 0.1);
    void this.clips.warm([...HOT, "helmet"]);
  }

  volume(master: number, music: number): void {
    this.vol.master.to(clamp(master, 0, 1) * 0.9, this.ctx.currentTime);
    this.vol.music.to(clamp(music, 0, 1) * 0.8, this.ctx.currentTime);
  }

  gate(open: boolean): void {
    this.vol.gate.to(open ? 1 : 0, this.ctx.currentTime);
    if (!open) this.queue = [];
  }

  hush(level: number): void {
    this.vol.hush.to(level, this.ctx.currentTime, level ? undefined : 0.02);
  }

  golden(on: boolean): void {
    this.gold = on;
    this.scene();
  }

  engines(states: readonly (EngineState | null)[]): void {
    const t = this.ctx.currentTime;
    const two = states.length > 1;
    this.enginesSeen = t;
    this.sleds.forEach((sled, i) => sled.update(states[i] ?? null, t, two ? 0.72 : 1, two ? (i ? 0.35 : -0.35) : 0, this.horses && !states[i]?.motor));
  }

  rival(level: number, approach: number): void {
    const t = this.ctx.currentTime;
    const near = clamp(level, 0, 1);
    this.rivalLoop.to(this.horses ? 0 : near * 0.7, t, 1 + 0.15 * clamp(approach, -1, 1));
    this.rivalHooves.to(this.horses ? near * 0.9 : 0, t, 1.24 + 0.15 * clamp(approach, -1, 1));
    this.rivalTone.to(700 + 7000 * near * near, t); // distance dulls it
  }

  storm(blizzard: number, groomer: number): void {
    const t = this.ctx.currentTime;
    this.blizzard.to(.5 * clamp(blizzard, 0, 1), t);
    this.groomer.to(.85 * clamp(groomer, 0, 1), t);
  }

  muteBirds(on: boolean): void {
    if (on === this.birdless) return;
    this.birdless = on;
    if (!on) return;
    this.queue = this.queue.filter((c) => !isBird(c.name));
    for (const s of this.shots) if (isBird(s.name)) this.kill(s);
  }

  cue(name: Cue, volume: number, pan: number): void {
    if (this.birdless && isBird(name)) return;
    const at = performance.now();
    const side = clamp(pan, -1, 1);
    const key = name + Math.sign(side); // two players may trigger the same cue in one frame
    if (at - (this.lastCue.get(key) ?? -Infinity) < CUES[name].gap * 1000) return;
    this.lastCue.set(key, at);
    this.queue.push({ name, volume: clamp(volume, 0, 1.5), pan: side, at });
    this.flush();
  }

  music(track: Track | "off", intensity: number): void {
    this.song = [track, clamp(intensity, 0, 1)];
    this.scene();
  }

  /** While the radio plays, the score is silent. */
  tuned(radio: boolean): void {
    this.radio = radio;
    this.scene();
  }

  ambience(name: Ambience | "off", fire: boolean): void {
    this.place = [name, fire];
    this.scene();
  }

  /** Scene change. Music is left to music(), so it can crossfade; a click is left to finish, since it often caused the change. */
  clear(): void {
    const t = this.ctx.currentTime;
    this.queue = this.queue.filter((c) => c.name === "click");
    for (const s of this.shots) if (s.name !== "click") this.kill(s);
    this.speech.stop();
    this.lastCue.clear();
    for (const l of [...this.sleds.flatMap((s) => s.loops), this.rivalLoop, this.rivalHooves, ...this.beds, this.fire, this.blizzard, this.groomer]) l.end();
    this.engines([]);
    this.place = ["off", false];
    this.duck.gain.cancelScheduledValues(t);
    this.duck.gain.setTargetAtTime(1, t, 0.1);
  }

  /** About every 100 ms, and after each decode. */
  settle(): void {
    // The frame loop stops in a hidden tab; do not leave an engine droning there.
    if (this.ctx.currentTime - this.enginesSeen > 0.6) {
      this.engines([]);
      this.rival(0, 0);
      this.storm(0, 0);
    }
    this.scene();
    this.flush();
  }

  /** Moves music and surroundings towards what was last asked for. The old one plays on until the new one can. */
  private scene(): void {
    const t = this.ctx.currentTime;
    const [track, intensity] = this.song;
    const [bed, fire] = this.place;
    const swap = (loops: readonly Loop[], name: Name | "off", level: number): void => {
      const next = loops.find((l) => l.name === name);
      if (!next || next.ready()) for (const l of loops) l.to(l === next ? level : 0, t);
    };
    swap(this.songs, this.radio ? "off" : track, 0.75 + 0.25 * intensity);
    this.helmet.to(this.gold ? HELMET : 0, t, 1, this.gold ? 0.015 : undefined);
    this.vol.under.to(this.gold ? SCORE_UNDER_HELMET : 1, t, this.gold ? 0.08 : undefined);
    swap(this.beds, bed, 1);
    this.fire.to(fire ? 0.9 : 0, t);
  }

  /** Plays the cues that are decoded and allowed to sound, and forgets those that waited too long. */
  private flush(): void {
    if (!this.queue.length) return;
    const now = performance.now();
    const running = this.ctx.state === "running" || !(this.ctx instanceof AudioContext);
    this.queue = this.queue.filter((c) => {
      if (now - c.at > STALE) return false;
      const clip = this.clips.get(c.name);
      if (clip === undefined || !running) return true;
      if (clip) this.shoot(c.name, clip, c.volume, c.pan);
      return false;
    });
  }

  private shoot(name: Cue, clip: Clip, volume: number, side: number): void {
    const { gain, vary = 0, minor } = CUES[name];
    if (this.shots.size >= MAX_SHOTS) {
      if (minor) return;
      for (const oldest of this.shots) {
        this.kill(oldest);
        break;
      }
    }
    const t = this.ctx.currentTime;
    const pan = this.ctx.createStereoPanner();
    pan.pan.value = side;
    pan.connect(this.shotBus);
    const src = this.ctx.createBufferSource();
    const shot: Shot = { name, src, out: gainNode(this.ctx, gain * volume, pan) };
    src.buffer = clip.buffer;
    src.playbackRate.value = 1 + rand(-vary, vary);
    src.connect(shot.out);
    src.onended = () => {
      this.shots.delete(shot);
      pan.disconnect();
    };
    src.start(t, clip.from);
    this.shots.add(shot);
    if (name === "wreck" || name === "smash") {
      const g = this.duck.gain;
      g.cancelScheduledValues(t);
      g.setTargetAtTime(name === "wreck" ? 0.4 : 0.6, t, 0.03);
      g.setTargetAtTime(1, t + (name === "wreck" ? 0.7 : 0.3), 0.35);
    }
  }

  private kill(shot: Shot): void {
    const t = this.ctx.currentTime;
    this.shots.delete(shot);
    if (this.ctx.state !== "running") shot.out.disconnect();
    shot.out.gain.setTargetAtTime(0, t, 0.01);
    shot.src.stop(t + 0.08);
  }
}

export class Audio3 {
  private mix: Mixer | null = null;
  private vol: [number, number] = [1, 1];
  private song: [Track | "off", number] = ["off", 0.5];
  private place: [Ambience | "off", boolean] = ["off", false];
  private tuner: Radio | null = null;
  private station = "";
  private paused = false;
  private ducked = false;
  private hidden = false;
  private horse = false;
  private birdless = false;
  private gold = false;
  private sleepTimer: ReturnType<typeof setTimeout> | undefined;

  /** `next` hears which song the radio went on to by itself. `given` lets a test render into an OfflineAudioContext. */
  constructor(private readonly next: (id: string) => void = () => undefined, private readonly given?: BaseAudioContext) {}

  /** Call from a user gesture. Safe to call twice. */
  start(): void {
    if (!this.mix) {
      let mix: Mixer;
      try {
        mix = new Mixer(this.given ?? new AudioContext({ latencyHint: "interactive" }), (on) => this.duck(on));
      } catch {
        return; // no audio on this device: stay silent
      }
      this.mix = mix;
      mix.horses = this.horse;
      mix.muteBirds(this.birdless);
      if (mix.ctx instanceof AudioContext) this.tuner = new Radio(mix.ctx, mix.duck, this.next);
      mix.volume(...this.vol);
      mix.music(...this.song);
      mix.ambience(...this.place);
      this.tune(this.station);
      this.levels();
      setInterval(() => { mix.settle(); this.tuner?.settle(); }, 100);
      mix.ctx.addEventListener("statechange", () => mix.settle());
      // Safari may refuse the first resume, and interrupts audio for a call or a locked screen: try again on the next touch or return.
      for (const e of ["pointerup", "touchend", "keydown", "visibilitychange"]) document.addEventListener(e, () => this.wake(), { capture: true, passive: true });
      if (this.hidden) this.sleep();
    }
    this.wake();
  }

  /** One entry per human player, 1 or 2. Pass null when a player is not riding. Call every frame. */
  engines(states: (EngineState | null)[]): void {
    this.mix?.engines(states);
  }

  /** Nearest rival: loudness 0..1 and relative speed -1..1 for a doppler shift. Call every frame. */
  rival(level: number, approach: number): void {
    this.mix?.rival(level, approach);
  }

  storm(blizzard: number, groomer: number): void {
    this.mix?.storm(blizzard, groomer);
  }

  /** Set before a ride: hooves and fairy dust instead of motors. */
  set horses(on: boolean) {
    this.horse = on;
    if (this.mix) this.mix.horses = on;
  }

  /** Whether wind or speed drowns out the birds. Call every frame, before anything sings. */
  muteBirds(on: boolean): void {
    this.birdless = on;
    this.mix?.muteBirds(on);
  }

  cue(name: Cue, volume = 1, pan = 0): void {
    if (this.paused || this.hidden) return;
    this.mix?.cue((this.horse && HORSE[name]) || name, volume, pan);
    if (name === "avalanche") this.mix?.cue("debris", volume, pan);
  }

  /** Somebody says these lines of lines.json, one after another. */
  voice(ids: readonly string[], rank: Rank = 1, volume = 1, pan = 0): void {
    if (this.paused || this.hidden) return;
    this.mix?.speech.say(ids, rank, volume, pan, this.horse);
  }

  get speaking(): boolean {
    return this.mix?.speech.busy ?? false;
  }

  /** intensity 0..1. Call as often as you like: the same track plays on. */
  music(track: Track | "off", intensity = 0.5): void {
    this.song = [track, intensity];
    this.mix?.music(track, intensity);
  }

  /** The golden helmet's tune, for as long as anybody here wears one. Call every frame: it plays on, and only a pause or a hidden tab interrupts it. */
  helmet(on: boolean): void {
    if (on === this.gold) return;
    this.gold = on;
    this.levels();
  }

  /** The surroundings, and whether a fire burns nearby. */
  ambience(name: Ambience | "off", fire: boolean): void {
    this.place = [name, fire];
    this.mix?.ambience(name, fire);
  }

  /** Between scenes: silences vehicles, rival, surroundings and one-shots. Music carries on until music() changes it. */
  clear(): void {
    this.place = ["off", false];
    this.helmet(false);
    this.mix?.clear();
  }

  /** A song of the radio, or "" for the score. */
  tune(id: string): void {
    this.station = id;
    this.mix?.tuned(!!id);
    this.tuner?.tune(id);
  }

  volume(master: number, music: number): void {
    this.vol = [master, music];
    this.mix?.volume(master, music);
    this.levels();
  }

  /** While somebody speaks, music steps back to a little under half. */
  private duck(on: boolean): void {
    this.ducked = on;
    this.levels();
  }

  /** The pause sheet: the world is silent, and music plays on softly so a station can be chosen by ear. */
  pause(on: boolean): void {
    this.paused = on;
    if (on) this.mix?.speech.stop();
    this.levels();
  }

  /** The tab is out of sight: nothing sounds. */
  suspend(hidden: boolean): void {
    if (hidden === this.hidden) return;
    this.hidden = hidden;
    if (hidden) this.mix?.speech.stop();
    this.levels();
    clearTimeout(this.sleepTimer);
    if (hidden) this.sleepTimer = setTimeout(() => this.sleep(), 120); // after the fade
    else this.wake();
  }

  private levels(): void {
    const hush = this.hidden ? 0 : this.paused || this.ducked ? 0.45 : 1;
    const gold = this.gold && !this.paused && !this.hidden;
    this.mix?.gate(!this.paused && !this.hidden);
    this.mix?.hush(hush);
    this.mix?.golden(gold);
    this.tuner?.level(this.vol[0] * 0.9 * this.vol[1] * 0.8 * hush * (gold ? SCORE_UNDER_HELMET : 1));
  }

  private sleep(): void {
    this.tuner?.pause();
    void this.realtime()?.suspend().catch(() => undefined);
  }

  private wake(): void {
    if (this.hidden || document.hidden) return;
    // Not only when suspended: a suspend() still under way reads as "running".
    void this.realtime()?.resume().catch(() => undefined);
    this.tuner?.play();
  }

  private realtime(): AudioContext | null {
    const ctx = this.mix?.ctx;
    return ctx && ctx instanceof AudioContext ? ctx : null;
  }
}
