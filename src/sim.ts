import { clamp, damp, lerp, rng, smooth, wrapAngle } from "./util";
import { gateHalf, nearest, nextGate, STEP, type Track } from "./track";
import { type Course, middle, through } from "./course";
import { Flight, Triple } from "./flight";
import { handling, LOANER, type SledId, STANDING } from "./rider";
import { tierOf } from "./difficulty";
import { AIR_BRAKING_MPS2, AIR_TURN_RADPS, cruise, flow, SNOW_BRAKING_MPS2 } from "./cruise";
import { type Lane, lookahead, SKID, steerClear } from "./assist";
import { aim, bed, before, ceiling, chosenLine, crossesRim, CROSSINGS, DAYLIGHT, FORK, GAP, LANE, locate, nearestLine, offLip, offset, onLane, RETRY, RIDGE, RIM, road, solid, STRIP, summitOf } from "./canyon";
import { arch, GLASS, NUDGE } from "./stunts";
import { gauge, goalFor, newRun, note, PERFECT, rescued, type Run, STRAIGHT } from "./goals";
import { GOLD_TIME } from "./helmet";
import { AIR_REACH, crossing, type Item, layStations, newPower, type Pickup, PIN_TIME, PINS, PLACED, type PowerKind, type PowerState, REACH, type Station, touched } from "./power";
import { girth, edge, FOREST, GROOMED, ground, height, ICE, key, kindAt, onRoof, PAD, ROAD, roofProfile, TRACK, wall, type Surface, type World } from "./world";

export const DT = 1 / 120;
/** Seconds in the air before a trick can begin. */
export const LOOSE = 0.18;
export interface Input { throttle: number; brake: number; steer: number; boost: boolean; drift: boolean; /** Up (1) or down (-1), for flying. */ ahead?: number; toss?: boolean; /** Looking back; a snowball thrown now goes that way. */ look?: boolean }
export const idle = (): Input => ({ throttle: 0, brake: 0, steer: 0, boost: false, drift: false });
export type EventName = "boost" | "overdrive" | "warning" | "smash" | "wreck" | "rebuild" | "land" | "trick" | "lap" | "finish" | "bump" | "pad" | "takedown" | "pickup" | "near" | "toss" | "splat" | "blast" | "snowed" | "gate" | "missed" | "buried" | "dug" | "sonic" | "cleared" | "short" | "long" | "retry" | "powerup" | "landed" | "goal";
export interface SimEvent { name: EventName; sled: Sled; x: number; y: number; z: number; power: number; color?: number; blast?: boolean; tree?: number; by?: Sled; wide?: boolean; /** Reached the shelf, but not the right way up, or too hard. */ rough?: boolean; crossing?: number; line?: number; /** A trick or a landing: its name, the points and the charge it really gave, or that it went wrong. */ what?: string; paid?: number; gain?: number; bad?: boolean; item?: PowerKind }
/** A snowball in the air. It bends a little towards `aim`, never enough to be sure of a hit. `blast` is how many metres it blows apart, fixed as it leaves the hand; 0 is plain snow. */
export interface Ball { x: number; y: number; z: number; vx: number; vy: number; vz: number; left: number; blast: number; by: Sled; aim: Sled | null; /** From a power-up: it always explodes, and leaves the trail whole. */ pinned?: boolean }
export interface Circle { x: number; z: number; r: number; soft?: (s: Sled) => void; /** You can jump over it from this height. */ top?: number }

function impactTime(x: number, z: number, dx: number, dz: number, radius: number) {
  const length2 = dx * dx + dz * dz, along = x * dx + z * dz;
  if (length2 < 1 || along > length2) return 0;
  const hit = along * along - length2 * (x * x + z * z - radius * radius);
  if (hit <= 0) return 0;
  const t = (along + Math.sqrt(hit)) / length2;
  return t > 0 && t <= 1 ? t : 0;
}

const APPROACH = 0, AIRBORNE = 1, CLEARED = 2;
export interface Sled {
  id: number; name: string; human: number; color: number; model: SledId; skill: number; lane: number;
  x: number; y: number; z: number; vx: number; vy: number; vz: number; yaw: number; turn: number;
  pitch: number; roll: number; lean: number; grounded: boolean; air: number; airDrop: number;
  charge: number; mode: 0 | 1 | 2; held: boolean; heat: number; damage: number; dead: number; safe: number; warned: number;
  slip: number; surface: Surface; drifting: boolean; draft: boolean; pad: number; throttle: number;
  spin: number; flip: number; spinWant: number; flipWant: number; tricks: number; score: number;
  s: number; along: number; side: number; lost: boolean; laps: number; lapAt: number; best: number; done: number; place: number; stuck: number; parked: boolean; /** Nose down in the snow after a bad landing or an avalanche. It has to be dug out. */ buried: boolean; /** How far the digging has got, 0 to 1. */ dug: number;
  /** Snowballs in hand, 0 to HANDFUL; the fraction is the next one being packed. */ balls: number; tossing: boolean; /** Seconds of slowness left after a hit. Below zero: how long ago it ended. */ snowed: number; /** A rival's pause before the next throw. */ rest: number;
  /** Metres past the edge of the trail, and seconds spent too far from it. */ out: number; away: number; /** Checkpoints behind this sled since the start, laps included. */ passed: number; /** In the air, in the free ride and the ring race. */ flight: Flight | null; /** In a ring race: the ring to fly through next, and how many went by unflown. */ ring: number; missed: number; leap: typeof APPROACH | typeof AIRBORNE | typeof CLEARED; launch: number; fell: number; /** In the canyon: the line this sled is on, and a bit for each crossing it has cleared this lap. */ line: number; clears: number;
  /** What steer assist added to the bars in this tick, right above 0. */ assist: number;
  taps: Triple; wheelie: number; nose: number;
  craft?: Craft;
  tuned: boolean; drink: number;
  sonic: boolean; kick: number;
  power: PowerState;
  run: Run;
}
export function makeSled(id: number, o: Partial<Sled> = {}): Sled {
  return { id, name: "", human: -1, color: 0xe34d22, model: "Aspen", skill: 1, lane: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, yaw: 0, turn: 0, pitch: 0, roll: 0, lean: 0, grounded: true, air: 0, airDrop: 0,
    charge: 0.5, mode: 0, held: false, heat: 0, damage: 0, dead: 0, safe: 0, warned: 0, slip: 0, surface: "snow", drifting: false, draft: false, pad: 0, throttle: 0,
    spin: 0, flip: 0, spinWant: 0, flipWant: 0, tricks: 0, score: 0, s: 0, along: 0, side: 0, lost: false, laps: 0, lapAt: 0, best: 0, done: 0, place: 1, stuck: 0, parked: false, buried: false, dug: 0, balls: HANDFUL, tossing: false, snowed: -9, rest: 5 + (id % 5) * 1.3, out: 0, away: 0, passed: -1e9, flight: null, ring: 0, missed: 0, leap: APPROACH, launch: 0, fell: 0, line: RIDGE, clears: 0, assist: 0, taps: new Triple(), wheelie: 0, nose: 0, tuned: false, drink: 0, sonic: false, kick: 0, power: newPower(), run: newRun(), ...o };
}
export const speedOf = (s: Sled) => Math.hypot(s.vx, s.vz);
export const airspeed = (s: Sled) => s.flight?.v ?? speedOf(s);
export const MPH = 2.237, SONIC = 500 / MPH, REARM = 450 / MPH;
/** What the run-up to a canyon lip adds, in m/s². It takes a stock sled from its own top speed to the same windows as a tuned one. */
const LIFT = 45, RUNUP_BRAKING_MPS2 = 20;
const TUNE = 24, CALM = 90, EASY = 60, RING_MIN_MPS = 38;

interface Feel { top: number; push: number; grip: number; cool: number }
const FEEL: Record<Surface, Feel> = {
  track: { top: 66, push: 30, grip: 6.2, cool: 0.15 },
  snow: { top: 52, push: 26, grip: 4.6, cool: 0.36 },   // deep powder is slow, but it is what cools a snowmobile
  ice: { top: 71, push: 24, grip: 2.7, cool: 0.05 },    // fast, loose, and no snow to cool the engine
};
export type Craft = "snowmobile" | "iceboat";
const CRAFT: Record<Craft, Record<Surface, Feel & { coast: number }>> = {
  snowmobile: { track: { top: 54, push: 26, grip: 6.8, cool: 0.18, coast: 8 }, snow: { top: 40, push: 24, grip: 5.4, cool: 0.4, coast: 9 }, ice: { top: 56, push: 20, grip: 3.4, cool: 0.08, coast: 6 } },
  iceboat: { track: { top: 15, push: 16, grip: 6, cool: 0.2, coast: 14 }, snow: { top: 10, push: 16, grip: 6, cool: 0.36, coast: 18 }, ice: { top: 80, push: 17, grip: 1.7, cool: 0.12, coast: 1.2 } },
};
/** Snowballs a rider can carry, how fast they leave the hand, how long a hit slows you, and how long after it you cannot be hit again. */
export const HANDFUL = 3; const THROW = 45, BALL_G = 14, SNOWED = 1.8, SHIELD = 2.5, RANGE = 85;
/** The blast of an exploding snowball in metres, from the ground and from the air. Twice as far out it still slows you. */
export const BLAST = 6, BOMB = BLAST * 3;
/** Only overdrive vibrates between impacts. It gets stronger as the motor heats up. */
export const strain = (s: Sled) => s.mode === 2 && !s.flight && s.dead <= 0 && !s.parked ? 0.45 + 0.55 * clamp(s.heat, 0, 1) : 0;
/** Riding more than OUT metres past the edge for AWAY seconds means a reset. Past GONE metres it takes a quarter of that. Active players get ROOM times both distances. */
export const AWAY = 2; const OUT = 20, GONE = 45, ROOM = 3;
/** A landing harder than HARD, or one with the nose ASKEW of the way the sled is flying, puts it in the snow. Flat out over every jump the worst is 2.1 and 1.1. */
const HARD = 2.3, ASKEW = 1.2;
const G_AIR = 25, BOOST = [1, 1.3, 1.55], REBUILD = 1.9;
const WHEELIE = 1.5, RISE = 0.4, SETTLE = 0.55, ROLLING = 12, HOP = 0.18;

export class Sim {
  sleds: Sled[] = []; time = 0; events: SimEvent[] = []; solids: Circle[] = [];
  /** Animals on the trail, for the rivals to steer round. */ hazards: { along: number; side: number; r: number }[] = [];
  /** Tom, when he is showing the way: he keeps about fifty metres ahead of the leading pupil. */ guide: Sled | null = null;
  mode: "race" | "ride" = "ride"; /** The rings, when the race is flown. */ course: Course | null = null; balls: Ball[] = []; /** Snowballs explode, and who digs the hole. */ boom = false; crater: ((x: number, z: number, r: number) => void) | null = null; /** How the rivals ride. */ tier = tierOf(1); steerAssist: [boolean, boolean] = [false, false]; wheelies = true; horses = false; fast = false; phase: "grid" | "run" | "over" = "run"; count = 0; laps = 3; private finished = 0; private snowSpeedsMps: Float32Array | null = null; private ringSpeedsMps: Float32Array | null = null; private rand = rng(11);
  pickups: readonly Pickup[] = []; private stations: Station[] = [];
  constructor(readonly world: World) { this.resetSolids(); }
  resetSolids() {
    this.solids = [{ x: 0, z: 0, r: 11 }];
    if (!this.world.level.route) for (const h of this.world.houses) this.solids.push({ x: h.x, z: h.z, r: 7.2 });
  }
  private emit(name: EventName, s: Sled, power = 1, extra: Partial<SimEvent> = {}) {
    if (!this.settled(s)) {
      if (name === "gate" && !extra.wide) s.score += 100;
      if (name === "wreck" || name === "buried") s.score -= 250;
      if (name === "snowed") s.score -= 100;
    }
    if (extra.by && extra.by !== s && !this.settled(extra.by)) extra.by.run.hits++;
    const e: SimEvent = { name, sled: s, x: s.x, y: s.y, z: s.z, power, ...extra }; this.events.push(e);
    if ((name === "finish" || !this.settled(s)) && note(e, this.laps)) this.emit("goal", s, Number(s.run.goal.won)); }

  startRace(sleds: Sled[], laps: number, course: Course | null = null) {
    if (this.fast) { if (course) this.ringSpeedsMps = flow(course); else this.snowSpeedsMps ??= cruise(this.world); }
    for (const s of sleds) s.tuned = this.fast && this.wheelies && !s.craft;
    this.course = course;     this.sleds = sleds; this.balls = []; this.mode = "race"; this.phase = "grid"; this.count = 6.4; this.laps = this.world.track.open ? 1 : laps; this.time = 0; this.finished = 0; this.world.trees.gone.fill(0);
    const t = this.world.track;
    const grid = !course && this.tier.headStart ? [...sleds].sort((a, b) => Number(a.human < 0) - Number(b.human < 0)) : sleds;
    grid.forEach((s,i) => {
      const row = Math.floor(i/2);
      const at = t.open ? Math.max(0,t.gates[0]-5-5*row-2*(i%2)) : t.n-8-7*row-3*(i%2);
      s.line=RIDGE; s.clears=0; s.run=newRun(goalFor(this.world,course));
      this.place(s,at,(i%2 ? 1 : -1)*(t.open ? 1.75 : 4.2));
      s.laps=t.open ? 0 : -1;
      s.passed=t.open ? 0 : -1e9;
      s.s = !course && !t.open ? s.along - t.length : s.along;
    });
    for (const s of sleds) s.power = newPower(s);
    this.stations = layStations(this.world, course); this.pickups = this.stations.flatMap(p => p.items);
  }
  get unfinished() { const people = this.sleds.filter(s => s.human >= 0); return this.mode === "race" && this.phase === "run" && people.some(s => s.done) && people.some(s => !s.done); }
  /** Call the race over with a player still out there, who gets no time. */
  end() { if (this.unfinished) this.over(); }
  settled(s: Sled) { return s.done > 0 || (s.human >= 0 && this.phase === "over"); }
  startRide(sleds: Sled[]) { this.course = null; this.world.trees.now = 0; this.sleds = sleds; this.balls = []; this.mode = "ride"; this.phase = "run"; this.time = 0; this.world.trees.gone.fill(0); this.stations = []; this.pickups = []; for (const s of sleds) { s.run = newRun(); s.power = newPower(s); } }

  private over() { this.phase = "over"; for (const s of this.sleds) this.disarm(s); }
  private disarm(s: Sled) { Object.assign(s.power, { pins: 0, pinTime: 0, primed: false, extended: false, gold: 0 }); this.balls = this.balls.filter(b => !b.pinned || b.by !== s); }
  /** Still there for this rider in the lap they are on. Each rider gets one item from a row, whatever the others took. */
  available(s: Sled, p: Pickup) {
    const { lap, taken } = s.power, now = Math.max(0, s.laps); if (this.mode !== "race" || this.settled(s) || this.phase === "over" || now < lap) return false;
    return (now > lap || !(taken & (1 << p.row))) && (s.human >= 0 || this.tier.boosts || p.kind === "smore");
  }
  private nearest(s: Sled, { items }: Station, at: { x: number; y: number; z: number }, reach: number) {
    let best: Item | null = null, near = reach; for (const p of items) { const d = Math.hypot(p.x - at.x, p.y - at.y, p.z - at.z); if (d <= near && this.available(s, p)) { near = d; best = p; } } return best;
  }
  private grab(s: Sled, row: Station, at: { x: number; y: number; z: number }) {
    const p = this.nearest(s, row, at, row.ring < 0 ? REACH : AIR_REACH), q = s.power, now = Math.max(0, s.laps); if (!p) return;
    if (now > q.lap) { q.lap = now; q.taken = 0; } q.taken |= 1 << p.row;
    if (p.kind === "pin") { q.pins = PINS; q.pinTime = PIN_TIME; } else if (p.kind === "smore") { s.charge = 1; q.primed = true; } else { q.gold = GOLD_TIME; s.heat = s.damage = 0; s.snowed = Math.min(0, s.snowed); }
    this.emit("powerup", s, p.row, { item: p.kind });
  }
  /** Rows on the ground count on the way forwards, however far a step goes. Being put somewhere is no way. */
  private collect(s: Sled) {
    const q = s.power, was = { x: q.x, y: q.y, z: q.z }; q.x = s.x; q.y = s.y; q.z = s.z;
    if (this.course || this.phase !== "run" || s.laps < 0 || s.lost || s.parked || s.buried || s.dead > 0 || s.fell > 0) return;
    const row = this.stations.find(p => Math.abs(p.at - s.along) < 12), at = row && Math.hypot(s.x - was.x, s.z - was.z) < PLACED ? crossing(row, was, s) : null;
    if (row && at) { at.y++; this.grab(s, row, at); }
  }
  private goldTakedown(a: Sled, b: Sled) {
    if (a.power.gold > 0 === b.power.gold > 0) return false;
    const [g, o] = a.power.gold > 0 ? [a, b] : [b, a]; if (g.parked || g.dead > 0 || g.fell > 0 || o.parked || o.done || o.dead > 0 || o.fell > 0 || o.safe > 0) return false;
    const now = { x: o.x - g.x, y: o.y - g.y, z: o.z - g.z }, p = o.power, q = g.power, far = Math.max(Math.hypot(o.x - p.x, o.z - p.z), Math.hypot(g.x - q.x, g.z - q.z)) >= PLACED;
    if (!touched(far ? now : { x: p.x - q.x, y: p.y - q.y, z: p.z - q.z }, now, !!(a.flight || b.flight))) return false;
    this.wreck(o, g); return true;
  }

  /** Put a sled on the trail at sample i, `side` metres right of centre. */
  place(s: Sled, i: number, side: number) {
    const t = this.world.track; i = t.open ? clamp(i,0,t.n-1) : ((i % t.n) + t.n) % t.n;
    this.put(s, t.x[i] - t.tz[i] * side, t.z[i] + t.tx[i] * side, Math.atan2(t.tx[i], -t.tz[i])); s.along = i * STEP; s.side = side; s.lost = false; s.leap = APPROACH; s.fell = 0;
  }
  private handling(s: Sled) { return s.craft ? LOANER : handling(s.model, this.horses); }
  private own(s: Sled) { return (this.mode === "ride" ? s.human >= 0 : this.fast) && this.wheelies && !s.craft; }
  souped(s: Sled) { return this.own(s) && !s.flight; }
  put(s: Sled, x: number, z: number, yaw: number) {
    Object.assign(s, { x, z, yaw, y: height(this.world, x, z), vx: 0, vy: 0, vz: 0, turn: 0, grounded: true, air: 0, dead: 0, damage: 0, heat: Math.min(s.heat, 0.3), mode: 0, spin: 0, flip: 0, spinWant: 0, flipWant: 0, tricks: 0, stuck: 0, safe: 1.5, slip: 0, buried: false, dug: 0, away: 0, flight: null, taps: new Triple(), wheelie: 0, nose: 0, sonic: false, kick: 0 });
  }
  canFly(s: Sled) { return this.mode === "ride" && s.human >= 0 && !s.parked && !s.buried && s.dead <= 0; }
  /** Take off, or glide down again. Only a free ride has the sky for it. */
  wings(s: Sled) {
    if (s.flight) return s.flight.land(); if (!this.canFly(s)) return;
    s.flight = new Flight(speedOf(s)); Object.assign(s, { grounded: false, air: 1, roll: 0, spin: 0, flip: 0, spinWant: 0, flipWant: 0, tricks: 0, slip: 0, drifting: false });
  }
  /** On through the rings from the last one flown, with some speed. */
  private again(s: Sled, c: Course) {
    this.markRescued(s);
    const n = c.rings.length, r = c.rings[s.ring % n], from = s.ring ? c.rings[(s.ring - 1) % n] : null, t = this.world.track, x = from?.x ?? t.x[0], z = from?.z ?? t.z[0]; this.put(s, x, z, Math.atan2(r.x - x, -(r.z - z))); s.y = from?.y ?? s.y + 25; s.flight = new Flight(50, 0); s.flight.pitch = Math.atan2(r.y - s.y, Math.hypot(r.x - x, r.z - z)); s.grounded = false; s.air = 1;
  }
  /** Boost costs charge here, and rings pay it back. */
  private race(s: Sled, f: Flight, input: Input): Input {
    const q = s.power; if (input.boost && !q.pressed && q.primed) this.toast(s); q.pressed = input.boost;
    if (!input.boost) s.held = false; else if (s.charge <= 0) s.held = true; s.pad = Math.max(0, s.pad - DT); const go = input.boost && !s.held; q.extended &&= go; if (go) s.charge = Math.max(0, s.charge - DT * (q.extended ? 0.2 : 0.4)); else s.charge = Math.min(1, s.charge + DT * 0.03);
    f.power = (s.human < 0 && !(this.own(s) && s.tuned) ? Math.max(this.tier.minAirPower, s.skill ** 2) : 1) * (s.snowed > 0 ? 0.45 : 1); return { ...input, boost: go || s.pad > 0 };
  }
  private toast(s: Sled) { s.power.primed = false; s.power.extended = true; s.charge = 1; }
  /** Through the next ring, or past it? */
  private rings(s: Sled, c: Course, was: { x: number; y: number; z: number }) {
    const n = c.rings.length, r = c.rings[s.ring % n], how = through(r, was, s, this.time), m = middle(r, this.time), settled = this.settled(s); if (!settled) s.s = r.at - Math.hypot(m.x - s.x, m.y - s.y, m.z - s.z) + Math.floor(s.ring / n) * c.long; if (!how) return; s.ring++; if (settled) return;
    if (how === "in") { s.charge = Math.min(1, s.charge + 0.22); if (r.kind === "blue") { s.pad = 1.6; this.emit("pad", s); } this.emit("gate", s, s.ring); const row = this.stations.find(p => p.ring === s.ring - 1), at = row && crossing(row, was, s); if (row && at) this.grab(s, row, at); } else { s.missed++; s.charge = 0; s.pad = 0; s.snowed = 2.2; this.emit("missed", s, s.ring); }
    if (s.ring === n) this.home(s);
  }
  private soar(s: Sled, f: Flight, input: Input) {
    const c = this.course, was = { x: s.x, y: s.y, z: s.z }; if (c) input = this.race(s, f, input); else f.power = s.snowed > 0 ? 0.45 : 1;
    f.tunedLimit = this.own(s) && s.tuned ? SONIC : null;
    const { v } = f; f.step(s, input, DT, this.world, this.solids); s.yaw = wrapAngle(s.yaw); s.mode = f.boost ? 1 : 0; s.heat = Math.max(0, s.heat - DT * 0.3); if (!c) s.charge = Math.min(1, s.charge + DT * 0.1); s.turn = f.turn; s.pitch = f.pitch; s.lean = f.bank; s.spin = f.roll; s.flip = f.loop; s.stuck = 0;
    const top = ground(this.world, s.x, s.z, was.y); if (top > height(this.world, s.x, s.z) && s.y < top + 1) { f.down ||= f.landing || f.falling || f.hold <= 0.6; s.y = f.down ? top : top + 1; }
    if (f.hit) { const { tree, hard } = f.hit; if (tree >= 0) this.fell(tree, s); if (s.power.gold > 0) { if (tree >= 0) f.v = Math.max(f.v, v); else { Object.assign(s, was); s.y += 0.6; f.pitch = Math.max(f.pitch, 0.15); } } else if (hard) { s.safe = 0; return this.wreck(s); } }
    if (c) this.rings(s, c, was);
    if (f.down) { if (c) { this.markRescued(s); s.flight = new Flight(30); return; } Object.assign(s, { flight: null, grounded: true, air: 0, spin: 0, flip: 0, mode: 0, vy: 0, safe: Math.max(s.safe, 1) }); this.emit("land", s, 0.35); }
  }
  /** Somebody went through this tree. It is bricks for a while. */
  fell(k: number, s: Sled) { const t = this.world.trees; t.gone[k] = this.time + 14; this.emit("smash", s, t.kind[k] ? 0.5 : girth(t, k), { x: t.x[k], y: t.y[k], z: t.z[k], tree: k }); }
  /** Back on the runners, clear of whatever it just hit: past an animal on the trail, or a few metres off a wall. */
  recover(s: Sled, /** Not on the trail, however far off it is. */ here = false) {
    if (this.course) return this.again(s, this.course);
    if (!here && (s.lost || this.mode === "race")) return this.toTrail(s);
    let { x, z } = s; const { y } = s; for (const c of this.solids) { const d = Math.hypot(x - c.x, z - c.z), r = c.r + 8; if ((!c.soft || c.r > 10) && d < r && d > 0) { x = c.x + ((x - c.x) / d) * r; z = c.z + ((z - c.z) / d) * r; } } this.put(s, x, z, s.yaw); s.y = ground(this.world, x, z, y);
  }

  /** On the trail with nothing standing in the way. In a race that is where the sled left it, so a tow never gains ground. */
  toTrail(s: Sled) {
    this.markRescued(s);
    const t = this.world.track, race = this.mode === "race", rush = this.world.cast?.rush;
    let i = race ? Math.round(s.along / STEP) % t.n : nearest(t, s.x, s.z);
    const c = rush ? rush.lips.findIndex(lip => i * STEP > lip + FORK[0] && i * STEP < lip + DAYLIGHT) : -1;
    if (rush && c >= 0) {
      const d = i * STEP - rush.lips[c], clear = race ? !!(s.clears & (1 << c)) : d >= GAP; if (!clear && d > -RETRY) return this.runup(s, c);
      const to = clear ? Math.max(d, GAP + 60) : d, mid = offset(CROSSINGS[c].lines[s.line], to); this.place(s, Math.round((rush.lips[c] + to) / STEP), clamp(s.side, mid - LANE + 4, mid + LANE - 4)); if (clear) s.leap = CLEARED;
      return;
    }
    const leap = race && this.world.cast?.leaps.find(l => s.along >= l.back && s.along < l.land); if (leap) i = Math.round(leap.back / STEP);
    const gate = t.open ? t.gates[s.passed] : t.gates[nextGate(t,s.along)];
    const stop = race && gate ? gate : t.n;
    i = Math.min(i,stop-1);
    const blocked = (ahead: number) => this.hazards.some(h => {
      const delta = h.along - i * STEP, gap = t.open ? delta : wrapGap(delta, t.length);
      return gap > -9 && gap < ahead;
    });
    while (i + 5 < stop && blocked(26)) i += 5;
    while (i >= 5 && blocked(9)) i -= 5;
    const room = t.open ? Math.max(0,t.half[i]-1.5) : 6;
    this.place(s,i,clamp(s.side,-room,room));
  }
  private markRescued(s: Sled) { if (this.mode === "race" && !this.settled(s)) rescued(s.run); }
  private runup(s: Sled, c: number) { this.markRescued(s); const { lips } = this.world.cast!.rush!; this.place(s, Math.round((lips[c] - RETRY) / STEP), offset(CROSSINGS[c].lines[s.line], -RETRY) + clamp(s.lane, -6, 6)); }

  get canyon() { return this.mode === "race" && this.world.level.id === "canyon"; }
  private unclearedCrossing(s: Sled) { const at = this.canyon ? locate(s.x, s.z) : null; return at && !(s.clears & (1 << at.c)) ? at : null; }
  /** Over the gap: does the next step end in the rock? The sled stops at the face, before it can get into it. */
  private strike(s: Sled) {
    const free = this.mode !== "race" && !!this.world.cast?.rush && !s.flight, at = free ? locate(s.x, s.z) : this.unclearedCrossing(s); if (!at || (!free && s.leap === APPROACH) || at.d < GAP - 5 || s.grounded || s.dead > 0 || summitOf(s.x, s.z, s.y) !== null) return;
    const next = locate(s.x + s.vx * DT, s.z + s.vz * DT); if (!next) return; const hit = solid(next, s.y + s.vy * DT - RIM); if (!hit || (free && solid(at, s.y - RIM))) return;
    const { x, way } = CROSSINGS[at.c]; s.x = x + before(next, hit) * way; s.z += s.vz * DT; this.stopAtRock(s); if (free) return this.emit("bump", s, 1);
    this.miss(s, at.c, hit === "shelf" ? "short" : "long", { wide: !onLane(CROSSINGS[at.c].lines[s.line], next) });
  }
  private stopAtRock(s: Sled) { s.vx *= -0.03; s.vz *= 0.1; s.vy = Math.min(0, s.vy); }
  /** A flight over the canyon is decided where it comes down: true for a miss, which leaves no landing to pay for. */
  private handleShelfMiss(s: Sled, climb: number) {
    const at = this.unclearedCrossing(s); if (!at || at.d <= 14 || (s.leap === APPROACH && at.d >= GAP)) return false;
    const line = CROSSINGS[at.c].lines[s.line], wide = !onLane(line, at), rough = s.human >= 0 && !s.done && this.badLanding(s, climb);
    if (s.leap === AIRBORNE && !wide && !rough && Math.abs(s.y - RIM - bed(line, at.d)) <= 3) return false;
    s.x -= s.vx * DT; s.z -= s.vz * DT; this.stopAtRock(s); this.miss(s, at.c, at.d < line.mouth ? "short" : "long", { wide, rough }); return true;
  }
  /** Run-up, take-off, flight and touchdown at the canyon. The line follows the rider up to the lip, and is fixed from there. */
  private vault(s: Sled) {
    if (s.dead > 0 || s.lost) return; const at = locate(s.x, s.z); if (!at) { s.leap = APPROACH; s.launch = 0; return; }
    const { c, d } = at, y = s.y - RIM, { lines } = CROSSINGS[c];
    if (s.clears & (1 << c)) { s.leap = CLEARED; if (d < GAP && y < bed(lines[s.line], GAP) - 20) { this.toTrail(s); s.vx = Math.sin(s.yaw) * 20; s.vz = -Math.cos(s.yaw) * 20; } return; }
    if (d < -20) { s.leap = APPROACH; s.launch = 0; if (s.human >= 0 && !s.done) { if (d >= -STRIP || !this.steerAssist[s.human]) s.line = nearestLine(at); } else if (d < FORK[0] + 100) s.line = (s.id + Math.max(0, s.laps) + c) % 3; return; }
    const line = lines[s.line], wide = !onLane(line, at);
    if (s.leap === APPROACH) {
      if (!s.grounded && d >= -5 && d <= 14 && y > line.rise - 3 && !wide) { s.leap = AIRBORNE; s.launch = speedOf(s); }
      else if (d > 14 && d < GAP) this.miss(s, c, "short", { wide });
    } else if (d < GAP) { if (y < line.shelf - 3) this.miss(s, c, "short", { wide }); }
    else if (s.grounded) { s.leap = CLEARED; s.clears |= 1 << c; if (!this.settled(s)) this.emit("cleared", s, s.launch, { crossing: c, line: s.line }); }
  }
  private miss(s: Sled, crossing: number, name: "short" | "long", how: Pick<SimEvent, "wide" | "rough">) { s.fell = 1.7; s.leap = APPROACH; s.tricks = s.mode = s.stuck = s.dug = s.away = s.wheelie = 0; s.buried = s.drifting = false; this.emit(name, s, s.launch, { crossing, line: s.line, ...how }); }
  private fall(s: Sled) {
    const { x, z } = s; s.vx *= 0.985; s.vz *= 0.985; s.vy -= G_AIR * DT; s.x += s.vx * DT; s.z += s.vz * DT; s.y += s.vy * DT;
    if (height(this.world, s.x, s.z) > s.y + 4) { s.x = x; s.z = z; s.vx = s.vz = 0; }
    const g = height(this.world, s.x, s.z); s.grounded = s.y <= g; if (s.grounded) { s.y = g; s.vy = 0; } else s.flip += DT * 2.5;
    if ((s.fell -= DT) > 0) return;
    const c = Math.abs(s.z - CROSSINGS[0].z) < Math.abs(s.z - CROSSINGS[1].z) ? 0 : 1; if (s.human < 0 || s.done) s.line = RIDGE;
    this.runup(s, c); const v = s.tuned ? 112 : 60; s.vx = Math.sin(s.yaw) * v; s.vz = -Math.cos(s.yaw) * v; s.flip = s.flipWant = 0; s.charge = Math.max(s.charge, 0.5); s.safe = 2; this.emit("retry", s, 1, { crossing: c, line: s.line });
  }
  /** The speed the run-up lifts this sled to, or 0 away from one. */
  private stripSpeed(s: Sled, auto: boolean) {
    const at = this.unclearedCrossing(s); if (!at || at.d <= -STRIP || at.d >= 8 || s.surface !== "track" || s.lost) return 0;
    return Math.min(SONIC, aim(CROSSINGS[at.c].lines[s.line]) * (s.mode && !auto ? 1.12 : 1));
  }
  /** The most speed that can still be braked to this sled's line by the lip, or 0 away from a run-up. */
  private runupBrakingSpeed(s: Sled) {
    const at = this.unclearedCrossing(s); if (!at || at.d <= -STRIP || at.d >= 60) return 0;
    return Math.sqrt(aim(CROSSINGS[at.c].lines[s.line]) ** 2 + 2 * RUNUP_BRAKING_MPS2 * Math.max(0, -at.d - 20));
  }
  private containInTunnel(s: Sled) {
    const at = locate(s.x, s.z), rush = this.world.cast?.rush; if (!at || !rush || at.d < GAP || at.d > DAYLIGHT || s.lost || s.flight || summitOf(s.x, s.z, s.y) !== null) return;
    const { c, d, u } = at, { way, lines } = CROSSINGS[c], l = lines[nearestLine(at)], v = u - offset(l, d), side = Math.sign(v), over = Math.abs(v) - LANE + 0.5, y = road(rush, c, d), top = y + ceiling(c, d, u) - 2.6;
    if (!(this.canyon && s.clears & (1 << c)) && (d < l.mouth + 5 || s.y > y + bed(l, d) + 12)) return;
    if (over > 0) { s.z -= Math.max(Math.min(over, NUDGE), over - 1.2) * side * way; const into = s.vz * side * way; if (into > 0) { s.vz -= into * 1.3 * side * way; if (into > 6) this.emit("bump", s, clamp(into / 30, 0.2, 1)); } }
    else if (d > l.mouth && s.y > top) { s.y = Math.max(top, y + bed(l, d)); s.vy = Math.min(0, s.vy); }
  }
  private contain(s: Sled) {
    const cast = this.world.cast, t = this.world.track, i = Math.round(s.along / STEP) % t.n; if (!cast || this.world.level.id !== "iceway" || s.lost || t.y[i] > -3 || onRoof(this.world, s.x, s.z, s.y)) return;
    const room = cast.tube[i] ? GLASS.wide - 2.3 : GLASS.wide - 1, over = Math.abs(s.side) - room, way = Math.sign(s.side), nx = t.tz[i] * way, nz = -t.tx[i] * way;
    if (over > 0 && s.y < -1) { if (cast.tube[i] && over > 5) return this.toTrail(s); const push = Math.min(over, NUDGE); s.x += nx * push; s.z += nz * push; s.side -= push * way; const into = -(s.vx * nx + s.vz * nz); if (into > 0) { s.vx += nx * into * 1.3; s.vz += nz * into * 1.3; if (into > 6) this.emit("bump", s, clamp(into / 30, 0.2, 1)); } }
    const top = t.y[i] + arch(GLASS, s.side) - 2.6; if (cast.tube[i] && s.y > top && Math.abs(s.side) <= room) { s.y = Math.max(top, s.y - NUDGE); s.vy = Math.min(0, s.vy); }
  }

  step(inputs: (Input | null)[]) {
    if (this.phase === "grid") { this.count -= DT; if (this.count <= 0) { this.phase = "run"; if (this.course) for (const s of this.sleds) { s.flight = new Flight(30); Object.assign(s, { grounded: false, air: 1, mode: 0 }); } } }
    else this.time += DT; this.world.trees.now = this.time;
    const live = this.phase !== "grid";
    for (const s of this.sleds) {
      s.drink = Math.max(0, s.drink - DT); s.kick = clamp(s.kick + (s.drink > 0 && this.souped(s) ? DT * 2 : -DT / 5), 0, 1); s.assist = 0; if (s.wheelie && (s.parked || s.flight || s.buried || s.dead > 0)) s.wheelie = s.mode = 0;
      s.nose = clamp(s.nose + (s.wheelie > 0 ? DT / RISE : -DT / SETTLE), 0, 1); if (s.parked) continue;
      if (this.mode === "race" && !this.course && s.human < 0 && this.time < this.tier.headStart) continue;
      const own = s.human >= 0 && !s.done ? this.applySteerAssist(s, inputs[s.human]) : null, input = own ?? (s.human >= 0 && !s.done ? idle() : this.autopilot(s));
      if (own) s.stuck = s.dead > 0 || !live ? 0 : s.buried ? s.stuck + DT * 2.4 : own.throttle > 0.3 && speedOf(s) < 3 ? s.stuck + DT : 0;
      const { x, z } = s; s.run.was = airspeed(s); if (live && s.fell <= 0) this.strike(s); this.move(s, live ? input : { ...idle(), throttle: input.throttle }, live);
      if (!this.course) this.follow(s, x, z);
      if (s.fell > 0) continue; if (this.canyon) this.vault(s); if (this.world.cast?.rush) this.containInTunnel(s); else this.contain(s);
      if (s.run.due) this.touchdown(s);
      const haste = s.flight ? 0 : this.haste(s); s.away = haste ? s.away + DT * haste : 0;
    }
    this.fly(); this.collide(); for (const s of this.sleds) { this.barrier(s); this.collect(s); }
    if (this.mode === "race") this.rank();
  }

  private barrier(s: Sled) {
    const v = airspeed(s); if (this.souped(s) && v > SONIC) { s.vx *= SONIC / v; s.vz *= SONIC / v; }
    if (!this.settled(s)) gauge(s, airspeed(s));
    if (!this.own(s) || !s.tuned || s.parked || s.buried || s.dead > 0 || v < REARM) s.sonic = false; else if (!s.sonic && v > SONIC - 0.01) { s.sonic = true; this.emit("sonic", s); }
  }

  private applySteerAssist(s: Sled, input: Input | null) {
    if (!input || !this.steerAssist[s.human] || this.phase === "grid" || this.mode !== "race" || this.course || s.lost || s.out > OUT) return input;
    const steer = steerClear(s, this.world.track, input, this.selectCanyonLane(s, input.steer)); s.assist = steer - input.steer; return s.assist ? { ...input, steer } : input;
  }
  /** The lane steer assist keeps this sled in at the canyon. While the road parts, steering picks it by where the sled is heading, and hands off keeps it. */
  private selectCanyonLane(s: Sled, steer: number): Lane | undefined {
    if (!this.canyon) return;
    if (!locate(s.x, s.z)) s.line = RIDGE;
    const v = speedOf(s), far = lookahead(v), here = Math.round(s.along / STEP);
    if (![here, here + Math.round(far / STEP)].some(i => this.partedSpot(i % this.world.track.n))) return;
    const at = this.unclearedCrossing(s), time = far / Math.max(1, v);
    if (at && at.d < -STRIP && Math.abs(steer) >= SKID) s.line = chosenLine(at, steer, at.u + s.vz * CROSSINGS[at.c].way * time + (v * s.turn * time * time) / 2);
    return this.assistLane(s.line, this.fullTurn(s, v), !!at);
  }
  private assistLane(line: number, turnRate: number, held: boolean): Lane {
    const offsetAt = (i: number) => {
      const spot = this.partedSpot(i);
      return spot ? offset(CROSSINGS[spot.c].lines[line], spot.d) : 0;
    };
    return { offsetAt, turnRate, held };
  }
  private partedSpot(i: number) { const t = this.world.track; return this.world.cast?.rush?.parted[i] ? locate(t.x[i], t.z[i]) : null; }
  private nearestLaneOffset(i: number, side: number) { const at = this.partedSpot(i); return at ? offset(CROSSINGS[at.c].lines[nearestLine({ ...at, u: side })], at.d) : 0; }
  /** Radians a second at full steer on the snow. */
  private fullTurn(s: Sled, v: number) {
    const quick = this.souped(s) && (s.tuned || s.kick > 0);
    return clamp(Math.abs(v) / 9, 0, 1) * lerp(1.75, 0.92, smooth(12, 80, Math.abs(v))) * this.handling(s).turn * (s.drifting && s.human < 0 ? 1.55 : 1) * (s.surface === "ice" ? 0.92 : 1) * (quick ? Math.min(1, CALM / Math.max(1, Math.abs(v))) : 1);
  }
  private move(s: Sled, input: Input, live: boolean) {
    const w = this.world, { y } = s, floor = (x: number, z: number) => ground(w, x, z, y); s.throttle = input.throttle; s.safe = Math.max(0, s.safe - DT); s.snowed = Math.max(-9, s.snowed - DT); const q = s.power; if (s.mode !== 1) q.extended = false;
    if (s.dead > 0) {
      s.dead -= DT; s.vx *= 0.985; s.vz *= 0.985;
      if (s.dead <= 0) { const v = 20; this.recover(s, this.mode === "ride" && s.human >= 0); s.vx = Math.sin(s.yaw) * v; s.vz = -Math.cos(s.yaw) * v; s.charge = Math.max(s.charge, 0.35); s.heat = 0; this.emit("rebuild", s); }
      return;
    }
    if (!live) return;
    if (s.done && w.track.open && !s.flight && speedOf(s)<1) { s.vx=s.vz=0; return; }
    if (s.fell > 0) return this.fall(s);
    if (s.buried) { input = idle(); s.vx *= 0.9; s.vz *= 0.9; }
    else { if (q.gold > 0) { q.gold = Math.max(0, q.gold - DT); s.heat = s.damage = 0; } if (q.pins && (q.pinTime -= DT) <= 0) q.pins = q.pinTime = 0; }
    const k = kindAt(w, s.x, s.z);
    s.surface = k === ICE ? "ice" : k === TRACK || k === ROAD || k === PAD || k >= GROOMED ? "track" : "snow";
    s.balls = Math.min(HANDFUL, s.balls + DT / (s.surface === "snow" ? 2.5 : 6)); const wound = !!input.toss && !s.tossing; s.tossing = !!input.toss; if (wound && !s.buried) this.toss(s, input.look); if (s.flight) return this.soar(s, s.flight, input);
    const feel = s.craft ? CRAFT[s.craft][s.surface] : FEEL[s.surface], coast = s.craft ? CRAFT[s.craft][s.surface].coast : 7, kind = this.handling(s), deep = s.surface === "snow" ? kind.powder : 1, fx = Math.sin(s.yaw), fz = -Math.cos(s.yaw), rx = -fz, rz = fx;
    let vf = s.vx * fx + s.vz * fz, vl = s.vx * rx + s.vz * rz;

    // Boost burns charge. Press again with the tank empty and the engine overdrives until it cooks itself.
    const press = input.boost && !s.held, ready = input.brake <= 0.1 && s.air <= HOP; s.held = input.boost;
    s.wheelie = s.mode === 1 && ready ? Math.max(0, s.wheelie - DT) : 0;
    const third = this.wheelies && s.craft !== "iceboat" && s.human >= 0 && !s.done && s.taps.press(press, this.time, s.wheelie > 0);
    if (!input.boost && !s.wheelie) s.mode = 0;
    else if (press && !s.wheelie) { if (q.primed) this.toast(s); if (s.charge > 0.08) { s.mode = 1; this.emit("boost", s); } else { s.mode = 2; this.emit("overdrive", s); } }
    if (third && s.mode === 1 && ready && vf > ROLLING) s.wheelie = WHEELIE;
    q.extended &&= input.boost;
    if (s.mode === 1) { s.charge -= DT * (q.extended ? 0.18 : 0.36); s.heat += DT * 0.1; if (s.charge <= 0) { s.charge = 0; s.mode = 0; } }
    else s.charge = Math.min(1, s.charge + DT * ((s.drifting ? 0.2 * kind.drift : 0) + (s.draft ? 0.12 : 0) + (s.mode === 2 ? 0 : 0.05)));
    if (s.mode === 2) s.heat += DT * 0.4;
    s.heat = Math.max(0, s.heat - DT * (s.grounded ? feel.cool * deep : 0.24) * (s.mode === 2 ? 0.35 : 1));
    s.warned -= DT; if (s.heat > 0.72 && s.warned <= 0) { s.warned = 0.5; this.emit("warning", s, s.heat); }
    if (s.heat >= 1) return this.wreck(s);
    s.damage = Math.max(0, s.damage - DT * 0.14); s.pad = Math.max(0, s.pad - DT);

    const on = this.souped(s), tuned = on && s.tuned, kick = on ? 1 + s.kick : 1, rival = s.human < 0 && !tuned ? s.skill : 1, plain = feel.top * kick * kind.top * deep * rival * Math.max(BOOST[s.mode], s.pad > 0 ? 1.35 : 1) * (s.draft ? 1.05 : 1) * (s.snowed > 0 ? 0.6 : 1), top = tuned ? SONIC * (s.snowed > 0 ? 0.6 : 1) : on ? Math.min(plain, SONIC) : plain, auto = s.human < 0 || s.done > 0, strip = this.stripSpeed(s, auto);
    if (s.grounded) {
      const ahead = floor(s.x + fx * 2, s.z + fz * 2), back = floor(s.x - fx * 2, s.z - fz * 2), grade = (ahead - back) / 4;
      vf -= 13 * clamp(grade, -0.7, 0.7) * DT;
      const pull = lerp(kind.launch, 1, clamp(vf / plain, 0, 1)), push = feel.push * pull * kick * (1 + s.mode * 0.9 + (s.pad > 0 ? 1.4 : 0));
      const gas = strip && auto && !(tuned && vf > strip) ? 1 : Math.max(input.throttle, s.mode ? 1 : 0), most = Math.max(top, strip);
      if (vf < most) vf = Math.min(most, vf + Math.max(vf < strip ? LIFT : 0, vf < top ? push * Math.max(0.12, 1 - (vf / plain) ** 2) : 0, tuned ? TUNE * pull * (1 + s.mode * 0.35) * (1 + s.kick / 2) : 0) * gas * DT); else vf -= (vf - most) * (s.snowed > 0 ? 2.5 : 0.9) * DT;
      if (gas < (tuned && vf > plain ? 0.3 : 0.05)) vf -= Math.sign(vf) * Math.min(Math.abs(vf), coast * DT);
      if (input.brake > 0.05) vf = Math.max(-11, vf - (vf > 0 ? 40 : 14) * input.brake * DT);
      s.drifting = input.drift && Math.abs(input.steer) > SKID && vf > 17;
      const loose = s.drifting ? (s.human < 0 ? 0.3 : 0.6) : 1;
      s.turn += (input.steer * this.fullTurn(s, vf) * (vf < -1 ? -1 : 1) - s.turn) * damp(s.surface === "ice" ? 6 : 9, DT);
      const before = Math.abs(vl); vl *= Math.exp(-feel.grip * kind.grip * loose * DT); if (vf > 5) vf += (before - Math.abs(vl)) * (s.drifting ? Math.min(1, 0.5 * kind.drift) : 0.3);
    } else { s.turn += (input.steer * 0.7 - s.turn) * damp(3, DT); s.drifting = false; vf += s.mode * 7 * DT; }
    s.slip = clamp(Math.abs(vl) / 16, 0, 1) * (s.grounded ? 1 : 0);
    s.vx = fx * vf + rx * vl; s.vz = fz * vf + rz * vl; s.yaw = wrapAngle(s.yaw + s.turn * DT);

    const rim = edge(w, s.x, s.z);
    if (rim.past > 0) { const p = rim.past * 0.9 * DT, back = Math.max(0, rim.past - 70); s.vx -= rim.x * p * 4; s.vz -= rim.z * p * 4; s.x -= rim.x * back; s.z -= rim.z * back; }
    const g0 = floor(s.x, s.z), from = w.cast?.rush ? locate(s.x, s.z) : null; s.x += s.vx * DT; s.z += s.vz * DT; const g = floor(s.x, s.z), to = from && locate(s.x, s.z), /* the edge of a shelf is no slope */ climb = !s.grounded && crossesRim(from, to) ? 0 : (g - g0) / DT;
    // The sled follows the snow like a soft spring and only leaves it where the ground falls away faster than it can.
    s.vy -= G_AIR * DT; s.y += s.vy * DT;
    if (s.y <= g + (s.grounded && !offLip(to, w.cell) ? 0.45 : 0) && !(s.y > g + 0.05 && s.vy > climb + 5)) {
      if (!s.grounded) { if (this.handleShelfMiss(s, climb)) return; this.land(s, climb); }
      s.y = s.y < g ? g : s.y + (g - s.y) * damp(20, DT); s.vy += (clamp(climb, -30, 24) - s.vy) * damp(26, DT); s.grounded = true; s.air = 0;
    } else { if (s.grounded) { s.grounded = false; s.air = 0; s.airDrop = s.y; } s.air += DT; this.stunt(s, input); }
    const v = Math.hypot(s.vx, s.vz), nose = s.grounded ? Math.atan2(floor(s.x + fx * 2.4, s.z + fz * 2.4) - floor(s.x - fx * 2.4, s.z - fz * 2.4), 4.8) : clamp(Math.atan2(s.vy, Math.max(v, 12)), -0.7, 0.6);
    const tilt = s.grounded ? Math.atan2(floor(s.x - rx * 1.4, s.z - rz * 1.4) - floor(s.x + rx * 1.4, s.z + rz * 1.4), 2.8) : 0;
    s.pitch += (nose - s.pitch) * damp(s.grounded ? 14 : 3.5, DT); s.roll += (tilt - s.roll) * damp(10, DT);
    s.lean += (clamp(s.turn * v * 0.011, -0.55, 0.55) - s.lean) * damp(8, DT);
  }

  /** In the air, hold drift: steer rolls the sled, throttle or brake flips it. Whole turns only pay out. */
  private stunt(s: Sled, input: Input) {
    if (s.air < LOOSE) return;
    const rate = Math.PI * 2 * 1.35 * DT;
    if (input.drift) {
      if (Math.abs(input.steer) > 0.3 && s.flip === s.flipWant) { if (s.spin === s.spinWant) s.spinWant += Math.sign(input.steer) * Math.PI * 2; }
      else if (input.brake > 0.3 && s.spin === s.spinWant && s.flip === s.flipWant) s.flipWant += Math.PI * 2;
    }
    const turn = (a: number, b: number) => (Math.abs(b - a) <= rate ? b : a + Math.sign(b - a) * rate), a = s.spin, b = s.flip;
    s.spin = turn(s.spin, s.spinWant); s.flip = turn(s.flip, s.flipWant);
    if ((a !== s.spin && s.spin === s.spinWant) || (b !== s.flip && s.flip === s.flipWant)) { s.tricks++; const paid = this.settled(s) ? 0 : 250 * s.tricks, was = s.charge; s.score += paid; s.charge = Math.min(1, was + 0.25); this.emit("trick", s, s.tricks, { what: a !== s.spin ? "Barrel roll" : "Backflip", paid, gain: s.charge - was }); }
  }
  private land(s: Sled, climb: number) {
    const hit = clamp((climb - s.vy) / 24, 0, 1.5), tumbled = s.power.gold <= 0 && this.tumbled(s), bad = this.badLanding(s, climb);
    if (bad && this.bury(s)) this.emit("bump", s, 1); else if (tumbled) { s.vx *= 0.55; s.vz *= 0.55; this.hurt(s, 0.45); this.emit("bump", s, 1); if (s.damage > 1) this.wreck(s); }
    if (s.air > 0.35) { this.emit("land", s, hit, { bad: (bad || tumbled) && !s.buried && s.dead <= 0 }); if (s.air > 0.8 && !bad && !this.settled(s)) { s.score += Math.round(s.air * 100); s.charge = Math.min(1, s.charge + 0.06 * s.air); } }
    if ((s.tricks || s.air > 0.35) && !bad && !tumbled && !this.settled(s)) { s.run.hang = s.air; s.run.due = !s.tricks ? "air" : this.trickRemaining(s) < 0.05 && Math.abs(wrapAngle(Math.atan2(s.vx, -s.vz) - s.yaw)) < STRAIGHT ? "perfect" : "landed"; }
    s.spin = s.flip = s.spinWant = s.flipWant = 0; s.tricks = 0;
  }
  private trickRemaining(s: Sled) { return Math.max(Math.abs(s.spinWant - s.spin), Math.abs(s.flipWant - s.flip)); }
  /** Part way round a roll or a flip. */
  private tumbled(s: Sled) { const off = this.trickRemaining(s); return off > 0.9 && off < Math.PI * 2 - 0.7; }
  private badLanding(s: Sled, climb: number) { return s.power.gold <= 0 && ((this.tumbled(s) && s.air > 0.6) || (climb - s.vy) / 24 > HARD || (s.air > 0.8 && speedOf(s) > 20 && Math.abs(wrapAngle(Math.atan2(s.vx, -s.vz) - s.yaw)) > ASKEW)); }
  /** A landing counts only once the canyon and the walls have had their say in the same step. */
  private touchdown(s: Sled) {
    const { run } = s, { due } = run; run.due = ""; if (this.settled(s) || s.fell > 0 || s.dead > 0 || s.buried) return;
    run.air = Math.max(run.air, run.hang); if (due === "air") return; const paid = due === "perfect" ? PERFECT : 0; s.score += paid; this.emit("landed", s, s.run.trickStreak + 1, { paid });
  }
  /** Into the snow, for people only: rivals would just sit there. Ice is too hard to sink into. */
  bury(s: Sled) {
    if (s.human < 0 || s.done || s.dead > 0 || s.fell > 0 || s.buried || s.flight || s.surface === "ice" || s.power.gold > 0) return false;
    s.buried = true; s.dug = s.stuck = s.mode = 0; s.drifting = false; s.vx *= 0.3; s.vz *= 0.3; this.emit("buried", s); return true;
  }
  private roams(s: Sled) { return this.mode === "race" && s.human >= 0 && !s.done; }
  /** How many times faster than the clock the wait for a rescue runs out here. 0: near enough to be left alone. */
  haste(s: Sled) {
    if (this.mode === "ride") return Number(s.lost);
    const people = this.roams(s), room = people ? ROOM : 1;
    return s.out > GONE * room || (s.lost && !people) ? 4 : Number(s.out > OUT * room);
  }
  /** Too far from the trail to be left there. A free ride goes where it likes; ride school, with Tom out in front, does not. */
  astray(s: Sled) { return this.haste(s) > 0 && (this.mode === "race" || !!this.guide); }
  /** One heave at the shovel, or Tom's rope for a moment. All the way out, the sled rolls off by itself. */
  dig(s: Sled, much: number) {
    if (!s.buried || (s.dug += much) < 1) return; s.buried = s.parked = false; s.dug = s.stuck = s.away = 0; s.safe = 2; s.vx = Math.sin(s.yaw) * 12; s.vz = -Math.cos(s.yaw) * 12; this.emit("dug", s);
  }
  private hurt(s: Sled, much: number) { if (s.power.gold <= 0) s.damage += much / this.handling(s).tough; }
  wreck(s: Sled, by?: Sled, blast = false) {
    if (s.dead > 0 || s.safe > 0 || s.fell > 0 || s.power.gold > 0) return; if (s.flight) { s.flight = null; s.vx *= 0.3; s.vz *= 0.3; }
    s.dead = REBUILD; s.buried = false; s.dug = s.mode = 0; s.heat = 0; s.damage = 0; s.spin = s.flip = s.spinWant = s.flipWant = s.tricks = 0; s.drifting = false; this.emit("wreck", s, 1, { color: s.color, blast, by: blast ? by : undefined });
    if (by) { by.charge = Math.min(1, by.charge + 0.45); if (!this.settled(by)) by.score += 500; this.emit("takedown", by, 1); }
  }

  /** The nearest rider in front of (or behind) this one, close to the line of the throw. */
  private target(s: Sled, dx: number, dz: number, range: number, tight: number) {
    let best: Sled | null = null, d = range; for (const o of this.sleds) { const x = o.x - s.x, z = o.z - s.z, l = Math.hypot(x, z); if (o === s || o.parked || o.dead > 0 || o.done || l >= d || l < 1 || Math.abs(o.y - s.y) > 14 || (x * dx + z * dz) / l < tight) continue; d = l; best = o; } return best;
  }
  /** Throw a snowball. It leads the target; with nobody there it is a straight lob. */
  toss(s: Sled, back = false) {
    const q = s.power, pinned = q.pins > 0; if (pinned) { if (!--q.pins) q.pinTime = 0; } else if (s.balls < 1) return; else s.balls--; const f = back ? -1 : 1, dx = Math.sin(s.yaw) * f, dz = -Math.cos(s.yaw) * f, aim = this.target(s, dx, dz, RANGE, 0.88);
    const b: Ball = { x: s.x + dx * 2, y: s.y + 2.4, z: s.z + dz * 2, vx: s.vx + dx * THROW, vy: 6, vz: s.vz + dz * THROW, left: 0, blast: !this.boom && !pinned ? 0 : s.flight ? BOMB : BLAST, by: s, aim, ...(pinned && { pinned }) };
    if (aim) { const t = (b.left = clamp(Math.hypot(aim.x - b.x, aim.z - b.z) / THROW, 0.1, 2)); b.vx = aim.vx + (aim.x - b.x) / t; b.vz = aim.vz + (aim.z - b.z) / t; b.vy = ((aim.flight ? aim.y + aim.vy * t : ground(this.world, aim.x + aim.vx * t, aim.z + aim.vz * t, aim.y)) + 1 - b.y) / t + (BALL_G * t) / 2; }
    this.balls.push(b); this.emit("toss", s);
  }
  private fly() {
    this.balls = this.balls.filter(b => {
      b.left -= DT; const o = b.aim;
      if (o && b.left > 0.06 && o.dead <= 0 && !o.parked && !o.done) { const x = o.vx + (o.x - b.x) / b.left - b.vx, z = o.vz + (o.z - b.z) / b.left - b.vz, l = Math.hypot(x, z) || 1, k = Math.min(l, (b.by.human >= 0 ? 34 : 14) * DT) / l; b.vx += x * k; b.vz += z * k; }
      const { y } = b; b.vy -= BALL_G * DT; b.x += b.vx * DT; b.y += b.vy * DT; b.z += b.vz * DT;
      const s = this.sleds.find(q => q !== b.by && !q.parked && !q.done && q.dead <= 0 && (q.x - b.x) ** 2 + (q.y + 1 - b.y) ** 2 + (q.z - b.z) ** 2 < 4.4), floor = ground(this.world, b.x, b.z, y); if (!s && b.y >= floor) return true;
      b.y = Math.max(b.y, floor); if (b.blast) this.explode(b, b.y - height(this.world, b.x, b.z) < b.blast / 2); else if (s) this.snow(s, b); else this.emit("splat", b.by, 1, { x: b.x, y: b.y, z: b.z }); return false;
    });
  }
  private snow(s: Sled, { by, x, y, z }: Ball) {
    if (s.flight || s.safe > 0 || s.power.gold > 0 || s.snowed > -SHIELD) return this.emit("splat", by, 1, { x, y, z });
    this.chill(s, by, 1);
  }
  /** Slower, and slow for a while. `twice` as bad at the edge of a blast. */
  private chill(s: Sled, by: Sled, twice: 1 | 2) {
    const k = 1 - 0.3 * twice; s.snowed = SNOWED * twice; s.mode = 0; s.vx *= k; s.vz *= k; if (s.flight) s.flight.v = Math.max(26, s.flight.v * k); if (!this.settled(by)) by.score += 250; this.emit("snowed", s, 1, { by });
  }
  /** Everybody near but the thrower, and nobody who has just come back, is parked or has finished: close in they come apart, further out they are slowed twice as much as by a plain hit. */
  private explode({ by, x, y, z, blast, pinned }: Ball, low: boolean) {
    this.emit("blast", by, blast, { x, y, z });
    for (const s of this.sleds) {
      const d = Math.hypot(s.x - x, s.y - y, s.z - z); if (s === by || s.parked || s.done || s.dead > 0 || s.safe > 0 || s.power.gold > 0 || d > blast * 2) continue;
      if (d <= blast) { s.score -= 100; this.wreck(s, by, true); } else if (s.snowed <= -SHIELD) this.chill(s, by, 2);
    }
    if (low && !pinned) this.crater?.(x, z, blast);
  }

  /** Where am I on the loop? Only looks near the last answer, so cutting across the lake does not skip ahead. */
  private follow(s: Sled, x: number, z: number) {
    const t = this.world.track, n = t.n, at = Math.round(s.along / STEP); let best = at, d = 1e18;
    const lo=t.open ? Math.max(-24,-at) : -24, hi=t.open ? Math.min(40,n-1-at) : 40;
    for (let k = lo; k <= hi; k++) { const i = (at + k + n * 2) % n, e = (t.x[i] - s.x) ** 2 + (t.z[i] - s.z) ** 2; if (e < d) { d = e; best = i; } }
    if (this.world.cast?.rush?.parted[best]) { const u = (s.z - t.z[best]) * t.tx[best] - (s.x - t.x[best]) * t.tz[best]; d = (u - this.nearestLaneOffset(best, u)) ** 2; }
    s.out = Math.max(0, Math.sqrt(d) - t.half[best]); s.lost = this.roams(s) ? s.out > GONE * ROOM : d > 70 * 70;
    if (s.lost) { if (this.mode === "ride") { for (let i = 0; i < n; i += 6) { const e = (t.x[i] - s.x) ** 2 + (t.z[i] - s.z) ** 2; if (e < 60 * 60) { s.along = i * STEP; break; } } } return; }
    const old = s.along; s.along = best * STEP; s.side = -(s.x - t.x[best]) * t.tz[best] + (s.z - t.z[best]) * t.tx[best];
    const settled = this.settled(s);
    if (t.open) {
      if (settled) return;
      if (this.mode === "race") this.advance(s,t,best,x,z);
      s.s=s.along;
      return;
    }
    if (!settled) {
      if (old - s.along > t.length / 2) this.cross(s); else if (s.along - old > t.length / 2) s.laps--;
      s.s = s.laps * t.length + s.along; const next = nextGate(t, s.along), passed = s.laps * t.gates.length + (next || t.gates.length);
      const missed = passed > s.passed && s.passed > -1e8 && this.canyon ? this.world.cast!.rush!.lips.findIndex((lip, c) => s.along > lip && !(s.clears & (1 << c))) : -1; if (missed >= 0) return this.runup(s, missed);
      if (passed > s.passed) { if (this.mode === "race" && next !== 1 && s.passed > -1e8 && !s.done) this.emit("gate", s, passed, { wide: onRoof(this.world, s.x, s.z, s.y) || !this.between(s, t, t.gates[(next || t.gates.length) - 1], x, z) }); s.passed = passed; }
    }
    if (s.grounded && Math.abs(s.side) < t.half[best] && s.pad < 0.5) for (const p of t.pads) { const e = Math.abs(p - best); if (e < 4 && Math.abs(s.side) < 5 && !onRoof(this.world, s.x, s.z, s.y)) { s.pad = 1.1; this.emit("pad", s); } }
  }
  private swept(s: Sled, t: Track, g: number, x: number, z: number) {
    const mx = s.x - x, mz = s.z - z, tx = t.tx[g], tz = t.tz[g], pace = mx * tx + mz * tz;
    if ((t.wide === 1 && !this.own(s)) || pace <= 0 || Math.hypot(mx, mz) > 2 * STEP) return;
    const dx = s.x - t.x[g], dz = s.z - t.z[g], ahead = dx * tx + dz * tz;
    if (ahead >= (t.wide === 2 ? 0 : -pace) && ahead <= pace) return Math.abs(dz * tx - dx * tz - (ahead / pace) * (mz * tx - mx * tz)) <= gateHalf(t, g);
  }
  private between(s: Sled, t: Track, g: number, x: number, z: number) {
    const dx = s.x - t.x[g], dz = s.z - t.z[g];
    return this.swept(s, t, g, x, z) ?? (Math.abs(dx * t.tx[g] + dz * t.tz[g]) < 2 * STEP && Math.abs(dz * t.tx[g] - dx * t.tz[g]) <= gateHalf(t, g));
  }
  /** The circuit reuses the driveway in both directions. Only the next pair of beams counts. */
  private advance(s: Sled,t: Track,best: number,x: number,z: number) {
    const g=t.gates[s.passed];
    const d=Math.hypot(s.x-t.x[g],s.z-t.z[g]), swept=this.swept(s,t,g,x,z);
    // On the inside of a bend a sled can cross a beam before its nearest sample reaches the gate.
    if (best<g && !(swept && t.wide===2 && best>g-24)) return;
    if (!swept && (t.wide===2 || d>gateHalf(t,g)+.2)) {
      s.along=(g-1)*STEP;
      s.out=Math.max(s.out,d-t.half[g]);
      return;
    }
    s.passed++;
    if (s.passed===1) s.lapAt=this.time;
    else this.emit("gate",s,s.passed);
    if (s.passed===t.gates.length) { s.best=this.time; this.home(s); }
  }
  private cross(s: Sled) {
    s.laps++; s.clears = 0;
    if (this.mode === "race" && s.laps * this.world.track.gates.length < s.passed) return;
    if (this.mode === "ride" || s.laps < 1) { s.lapAt = this.time; return; }
    const lap = this.time - s.lapAt; s.lapAt = this.time; if (!s.best || lap < s.best) s.best = lap;
    if (s.laps >= this.laps) this.home(s); else this.emit("lap", s, lap);
  }
  private home(s: Sled) { s.done = this.time; this.finished++; this.emit("finish", s, this.finished); this.disarm(s); if (this.sleds.every(q => q.human < 0 || q.done)) this.over(); }
  private rank() {
    const order = [...this.sleds].sort((a, b) => (a.done || b.done ? (a.done || 1e9) - (b.done || 1e9) : b.s - a.s));
    order.forEach((s, i) => (s.place = i + 1));
  }

  private rebound(s:Sled,nx:number,nz:number) {
    const into=-(s.vx*nx+s.vz*nz);
    if (into<=0) return;
    s.vx+=nx*into*1.35; s.vz+=nz*into*1.35;
    if (into>6) this.emit("bump",s,clamp(into/30,.2,1));
    if (into>34) this.wreck(s);
  }
  private collide() {
    const T = this.world.trees, S = this.sleds;
    const checkPush = this.world.track.wide === 2 && this.mode === "race" && !this.course;
    for (const s of S) {
      const { x, z } = s;
      if (s.dead > 0 || s.parked || (s.done && this.world.track.open)) continue;
      const v = speedOf(s), gold = s.power.gold > 0;
      if (!s.flight?.solid) for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const i of this.world.grid.get(key(s.x + a * 8, s.z + b * 8)) ?? []) {
        if (T.gone[i] > this.time || s.y > T.y[i] + 8 * T.size[i]) continue;
        const dx = s.x - T.x[i], dz = s.z - T.z[i], d = Math.hypot(dx, dz), wide = girth(T, i), r = 1.15 + wide * 0.55;
        if (d < r) {
          T.gone[i] = this.time + 14; const big = T.kind[i] === 0 ? wide : 0.5; if (!s.flight && !gold) { s.vx *= 1 - 0.24 * big; s.vz *= 1 - 0.24 * big; this.hurt(s, v > 30 ? 0.42 * big : 0.12); } this.emit("smash", s, big, { x: T.x[i], y: T.y[i], z: T.z[i], tree: i });
          if (s.damage > 1) this.wreck(s);
        } else if (d < r + 1.6 && v > 42 && s.human >= 0 && s.grounded) s.charge = Math.min(1, s.charge + DT * 0.9);
      }
      if (!s.flight && this.world.level.route) for (const h of this.world.nearbyHouses(s.x,s.z)) {
        const { eave, rise } = roofProfile(h);
        if (s.y > h.y + eave + rise + 0.2) continue;
        const hit=wall(h,s.x,s.z,1.2);
        if (!hit) continue;
        s.x+=hit.nx*hit.amount; s.z+=hit.nz*hit.amount; this.rebound(s,hit.nx,hit.nz);
      }
      const stride = v * DT >= 1 ? v * DT : 0;
      if (!s.flight) for (const c of this.solids) {
        const dx = s.x - c.x, dz = s.z - c.z, r = c.r + 1.2;
        if (r <= 0 || Math.abs(dx) >= r + stride || Math.abs(dz) >= r + stride || s.y > (c.top ?? 1e9)) continue;
        const t = stride && !c.soft ? impactTime(dx, dz, s.vx * DT, s.vz * DT, r) : 0;
        const d = t ? r : Math.hypot(dx, dz);
        if (!t && (d >= r || d === 0)) continue;
        if (c.soft) { const { x, z, vx, vz } = s; c.soft(s); if (gold && s.x === x && s.z === z) { s.vx = vx; s.vz = vz; } continue; }
        const nx = (dx - s.vx * DT * t) / d, nz = (dz - s.vz * DT * t) / d;
        s.x=c.x+nx*r; s.z=c.z+nz*r;
        this.rebound(s,nx,nz);
      }
      if (checkPush && (x !== s.x || z !== s.z)) this.follow(s, x, z);
    }
    for (const s of S) s.draft = false;
    for (let i = 0; i < S.length; i++) for (let j = i + 1; j < S.length; j++) {
      const a = S[i], b = S[j]; if (this.goldTakedown(a, b)) continue; if ((this.world.track.open && (a.done || b.done)) || a.dead > 0 || b.dead > 0 || a.fell > 0 || b.fell > 0 || a.parked || b.parked || a.flight || b.flight || Math.abs(a.y - b.y) > 2.6) continue;
      const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz) || 1e-3;
      if (d < 24 && d > 4) for (const [p, q, sx, sz] of [[a, b, dx, dz], [b, a, -dx, -dz]] as const) { const v = speedOf(p); if (v > 30 && speedOf(q) > 25 && (sx * p.vx + sz * p.vz) / (d * v) > 0.97) p.draft = true; }
      const sx = (b.vx - a.vx) * DT, sz = (b.vz - a.vz) * DT;
      if (d > 3 + Math.abs(sx) + Math.abs(sz)) continue;
      let span = 3;
      if (this.world.level.route && !this.horses) {
        const along = (s: Sled) => Math.abs(dx * Math.sin(s.yaw) - dz * Math.cos(s.yaw)) / d;
        span *= lerp(STANDING, 1, (along(a) + along(b)) / 2);
      }
      const t = impactTime(dx, dz, sx, sz, span);
      if (!t && d > span) continue;
      const nx = t ? (dx - sx * t) / span : dx / d, nz = t ? (dz - sz * t) / span : dz / d;
      if (t) { a.x -= a.vx * DT * t; a.z -= a.vz * DT * t; b.x -= b.vx * DT * t; b.z -= b.vz * DT * t; }
      else {
        const x = nx * (span - d) / 2, z = nz * (span - d) / 2;
        a.x -= x; a.z -= z; b.x += x; b.z += z;
        if (checkPush) { this.follow(a, a.x + x, a.z + z); this.follow(b, b.x - x, b.z - z); }
      }
      const va = a.vx * nx + a.vz * nz, vb = b.vx * nx + b.vz * nz, closing = va - vb; if (closing <= 0) continue;
      const firm = Number(a.power.gold > 0) - Number(b.power.gold > 0);
      if (firm <= 0) { a.vx -= nx * closing * 0.8; a.vz -= nz * closing * 0.8; }
      if (firm >= 0) { b.vx += nx * closing * 0.8; b.vz += nz * closing * 0.8; }
      if (closing < 3) continue;
      const [hitter, struck] = Math.abs(va) + a.mode * 8 >= Math.abs(vb) + b.mode * 8 ? [a, b] : [b, a];
      this.hurt(struck, closing * (hitter.mode ? 0.06 : 0.028)); this.emit("bump", hitter, clamp(closing / 16, 0.3, 1));
      if (struck.damage > 1) this.wreck(struck, hitter);
    }
  }

  private topSpeedShare(s: Sled) {
    if (s.human >= 0) return 1;
    if (!this.tier.boosts) return this.tier.skill;
    return this.tier.skill < 0.9 ? 0.9 : 1;
  }
  private plannedSpeedShare(s: Sled) { return s.human < 0 ? 0.5 + 0.5 * Math.min(1.04, s.skill) : 1; }
  private ringOverspeed(s: Sled, v: number, ringSpeed: number, distance: number, off: number) {
    if (s.done) return v - EASY;
    const turn = Math.abs(off) < 1.57 ? Math.sin(Math.abs(off)) : 1;
    const brakingSpeed = Math.sqrt(ringSpeed ** 2 + 2 * AIR_BRAKING_MPS2 * distance), turnSpeed = (AIR_TURN_RADPS * distance) / Math.max(1e-3, 2 * turn);
    const planned = this.plannedSpeedShare(s) * Math.max(RING_MIN_MPS, Math.min(brakingSpeed, turnSpeed));
    return v - Math.min(SONIC * this.topSpeedShare(s), planned);
  }
  /** Flies to a spot a little off the middle of the next ring, and looks at the one after as it gets close. */
  private pilot(s: Sled, f: Flight, c: Course): Input {
    const n = c.rings.length, r = c.rings[s.ring % n], b = c.rings[(s.ring + 1) % n];
    const d = Math.hypot(r.x-s.x,r.z-s.z), m = middle(r,this.time + d/Math.max(30,f.v));
    const k = clamp(1-d/90,0,1) * .006 * r.r, lane = s.lane * Math.min(1,r.r/18), mine = { x: m.x-r.nz*lane, y: m.y+lane*.6, z: m.z+r.nx*lane };
    const row = this.stations.find(p => p.ring === s.ring % n), to = (row && this.nearest(s, row, mine, 9)) ?? mine;
    const x = lerp(to.x,b.x,k), y = lerp(to.y,b.y,k), z = lerp(to.z,b.z,k);
    const off = wrapAngle(Math.atan2(x - s.x, -(z - s.z)) - s.yaw - s.turn * 0.1), climb = Math.atan2(y - s.y, Math.max(20, Math.hypot(x - s.x, z - s.z)));
    const ringSpeeds = this.own(s) && s.tuned ? this.ringSpeedsMps : null;
    const over = ringSpeeds ? this.ringOverspeed(s, f.v, ringSpeeds[s.ring % n], d, off) : -Infinity;
    return { ...idle(), throttle: over > 0 ? 0 : 1, brake: ringSpeeds ? clamp(over / 8, 0, 1) : Math.abs(off) > 1 && f.v > 40 ? 0.7 : 0, steer: clamp(off * 3, -1, 1), ahead: clamp(climb / 0.95, -1, 1), boost: (this.tier.boosts || s.human >= 0) && over < -15 && Math.abs(off) < 0.25 && !s.done && (s.mode === 1 && s.pad <= 0 ? s.charge > 0.02 : s.charge > 0.6 + (s.id % 5) * 0.08) };
  }
  private lure(s: Sled, { items }: Station, goal: number) {
    let best: Item | null = null, near = 6; for (const p of items) { const d = Math.abs(p.side - goal); if (d < near && this.available(s, p)) { near = d; best = p; } } return best;
  }
  /** Drives a rival, and also a human's sled after the finish. */
  autopilot(s: Sled): Input {
    if (this.course) return s.flight ? this.pilot(s, s.flight, this.course) : { ...idle(), throttle: 1 };
    const t = this.world.track, n = t.n, v = speedOf(s), at = Math.round(s.along / STEP), lake = this.world.level.id === "lake";
    if (t.open && s.done) return { ...idle(), brake: v>1 ? 1 : 0 };
    if (t.open && this.mode==="ride" && at>=n-2 && s.human<0) this.place(s,0,0);
    const plan = this.souped(s) && s.tuned && this.mode === "race" ? this.snowSpeedsMps : null, reach = 13 + v * .5;
    const steady = plan && !t.open && !lake && v < 1.2 * plan[clamp(at, 0, n - 1)] + 5;
    const look = steady ? (at + Math.round(reach / STEP)) % n : t.open ? Math.min(n-1,at+Math.round((5+v*.48)/STEP)) : (at+Math.round((13+v*(lake ? 1 : .42))/STEP))%n;
    let lane = s.lane, brakeAbove = Infinity;
    if (!plan) for (const o of this.sleds) { const gap = o.along - s.along; if (o !== s && !o.parked && gap > 2 && gap < 26 && Math.abs(o.side - s.side) < 3.2) lane += o.side > s.side ? -4 : 4; }
    const spot = this.canyon ? locate(t.x[look], t.z[look]) : null, mid = spot ? offset(CROSSINGS[spot.c].lines[s.line], spot.d) : 0;
    let goal = t.open ? t.line[look]*.6 + lane*.65 : spot ? mid + lane*.6 : t.line[look]+lane;
    const row = this.stations.find(p => p.at > s.along && p.at < s.along + Math.max(90, v * 1.2)), treat = row && !s.done ? this.lure(s, row, goal) : null; if (treat) goal = treat.side + lane - s.lane;
    if (plan) for (const near of [false, true]) for (const o of this.sleds) {
      if (o === s || o.parked) continue;
      const gap = t.open ? o.along - s.along : wrapGap(o.along - s.along, t.length), otherSpeed = speedOf(o);
      if (near !== (Math.abs(gap) < 9) || gap < -9 || gap > 20 + Math.max(0, v - otherSpeed) * 4) continue;
      const way = Math.sign(s.side - o.side || s.id - o.id), blocking = Math.abs(o.side - s.side) < 2.6 && !(t.open && o.done);
      if (near) {
        goal = way > 0 ? Math.max(goal, o.side + 4) : Math.min(goal, o.side - 4);
        if (gap > 1 && blocking) brakeAbove = Math.min(brakeAbove, Math.max(10, otherSpeed - 2));
      } else {
        if (Math.abs(goal - o.side) < 4.5) {
          const clear = o.side + way * 4.5, fits = Math.abs(clear - mid) <= t.half[look] - (t.open ? 1.55 : 3);
          goal = fits ? clear : o.side - way * 4.5;
        }
        if (blocking) brakeAbove = Math.min(brakeAbove, otherSpeed + Math.sqrt(2 * SNOW_BRAKING_MPS2 * Math.max(0, gap - 9)));
      }
    }
    for (const o of this.hazards) { const gap = (o.along - s.along + t.length) % t.length, room = o.r + 4.5; if (gap < 25 + v * 1.3 && Math.abs(goal - o.side) < room) goal = o.side + (goal > o.side ? room : -room) * (Math.abs(o.side + (goal > o.side ? room : -room) - mid) > t.half[look] - 2 ? -1 : 1); }
    const room = t.open ? Math.max(0,t.half[look]-1.55) : t.half[look]-3;
    const side = clamp(goal,mid-room,mid+room), x = t.x[look] - t.tz[look] * side, z = t.z[look] + t.tx[look] * side;
    const lineUp = lake && (!s.grounded || t.jumps.some(j => j >= at && (j - at) * STEP < 110));
    const to = lineUp ? Math.atan2(t.tx[look],-t.tz[look]) : Math.atan2(x-s.x,-(z-s.z));
    const off = wrapAngle(to-s.yaw-s.turn*(t.open ? .045 : .12));
    const slip = (t.open || (lake && s.grounded)) && v>4 ? clamp(wrapAngle(s.yaw-Math.atan2(s.vx,-s.vz)),-.3,.3) : 0;
    let bend = 0, limit = Infinity;
    if (plan) {
      const leap = this.runupBrakingSpeed(s);
      const planned = plan[clamp(at, 0, n - 1)] * (leap ? 1 : this.plannedSpeedShare(s) * Math.min(1, this.handling(s).turn));
      brakeAbove = Math.min(brakeAbove, leap ? Math.min(planned, leap) : s.done ? EASY : planned);
      limit = leap ? brakeAbove : Math.min(brakeAbove, SONIC * this.topSpeedShare(s));
    } else if (t.open) {
      // Plan braking for each bend within stopping distance, including the short run-out at SLO.
      const decel=15, far=18+v*v/(2*decel);
      for (let k=Math.max(-at,-6);k*STEP<far && at+k<n;k+=2) {
        const corner = .68*this.handling(s).turn/Math.max(.004,Math.abs(t.curve[at+k]));
        limit=Math.min(limit,Math.sqrt(corner*corner+2*decel*Math.max(0,k*STEP-8)));
      }
      limit=Math.min(limit,Math.sqrt(12**2+2*decel*Math.max(0,(t.gates.at(-1)!-at)*STEP)));
      for (const o of this.sleds) {
        const gap=o.along-s.along;
        if (o!==s && !o.parked && !o.done && !o.buried && o.dead<=0 && gap>1 && gap<30 && Math.abs(o.side-side)<2.2)
          limit=Math.min(limit,Math.max(10,speedOf(o)+gap-7));
      }
    } else {
      for (let k=6;k<26+v*.75;k+=4) bend=Math.max(bend,Math.abs(t.curve[(at+k)%n])*(1-k/160));
      limit=1.02*this.handling(s).turn/Math.max(bend,.004);
      if (lake) {
        const grip = 40, braking = 25, lookAhead = v * v / (2 * braking);
        for (let k = 0; k * STEP < lookAhead; k += 4) {
          const radius = 1 / Math.max(.001, Math.abs(t.curve[(at + k) % n]));
          limit = Math.min(limit, Math.sqrt(grip * radius + 2 * braking * k * STEP));
        }
      }
    }
    let steer = (off+slip*.52)*(t.open ? 4 : 3);
    if (steady && v > 20 && s.grounded) {
      const headingError = clamp(wrapAngle(to - Math.atan2(s.vx, -s.vz)), -1.5, 1.5), turnRate = 2 * v * Math.sin(headingError) / reach;
      steer = turnRate / (.92 * this.handling(s).turn * Math.min(1, CALM / v));
    }
    const fast=v>limit;
    if (s === this.guide) {
      const lead = this.sleds.filter(q => q.human >= 0).map(q => wrapGap(s.along - q.along, t.length)), gap = Math.min(...lead, 1e9); if (s.lost || gap < -70 || gap > 400) this.place(s, Math.round((s.along - gap + 45) / STEP), 0);
      const want = Math.min(limit, clamp((62 - gap) * 0.9, 0, 62)); s.stuck = 0; return { ...idle(), throttle: v < want ? 1 : 0, brake: v > want + 4 ? 0.8 : 0, steer: clamp(off * 3, -1, 1) };
    }
    if (v < 4 && this.phase === "run") { s.stuck += DT; if (s.stuck > 2.5) { this.recover(s); s.stuck = 0; } } else s.stuck = 0;
    if (s.lost || (t.open && s.away>1)) this.recover(s);
    const { keen, boosts } = this.tier; let toss = false; if (keen !== null && s.human < 0 && this.phase === "run" && !s.done && (s.rest -= DT) <= 0) { const o = this.target(s, Math.sin(s.yaw), -Math.cos(s.yaw), 55, 0.97); s.rest = 0.4; if (o && (s.balls >= 1 || s.power.pins > 0) && (o.human < 0 || o.snowed <= -6)) { toss = true; s.rest = 11 - keen * 3 + this.rand() * 5; } }
    // Tables, doubles and rollers throw a boosted sled off the trail. Two seconds is enough to lose the extra speed.
    const shaped = !plan && !lake && t.jumps.some((j, i) => (j - at + n) % n * STEP < v * 2 && (this.world.level.jumps[i].kind ?? "ramp") !== "ramp");
    const go = (boosts || s.human >= 0) && !fast && !shaped && (plan ? limit > v + 15 : t.open ? limit>v+(s.mode===1 ? 5 : 20) : bend < .008) && Math.abs(off)<.12 && s.grounded;
    return { throttle: fast ? (t.open || plan ? 0 : .25) : 1, brake: plan ? clamp((v-brakeAbove)/4,0,1) : t.open ? clamp((v-limit)/4,0,1) : v > limit * (lake ? 1 : 1.18) ? 0.8 : 0, steer: clamp(steer, -1, 1), boost: go && (s.mode === 1 || s.charge > 0.55 + 0.4 * this.rand() ** 4), drift: !t.open && !plan && Math.abs(off) > 0.3 && v > 30, toss };
  }
  /** Gentle rubber band: rivals ease off ahead of the players and push on behind them. */
  pace() {
    const { skill, ease, chase } = this.tier;
    const front = Math.max(...this.sleds.filter(s => s.human >= 0).map(s => s.s), -1e9);
    for (const s of this.sleds) if (s.human < 0) { const gap = clamp((s.s - front) / (this.fast ? 660 : 220), -1, 1); s.skill = skill + (s.id % 5) * 0.008 - gap * (gap > 0 ? ease : chase); }
  }
}
const wrapGap = (d: number, long: number) => d - long * Math.round(d / long);
export { FOREST };
