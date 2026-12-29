import type { FlightCue } from "./flight";
import type { Weapon } from "./input";
/** Driving with two thumbs: the left one steers anywhere in its corner, the right one has the buttons. Touch events rather than pointer events, because one thumb may slide from button to button. */
const REACH = 52, IDS = ["go", "boost", "drift", "brake", "toss", "look", "act", "call", "pause"] as const; type Id = (typeof IDS)[number];
/** Boost, drift and throw keep the throttle open, so one thumb is enough. */
const GAS: Id[] = ["go", "boost", "drift", "toss"];
const SWAPPED: readonly Id[] = ["toss", "look"];
const DEAD_PX = 3, FULL_PX = 64, EDGE_PX = 6;
function rideSteer(centerX: number, thumbX: number) {
  const d = thumbX - centerX;
  const span = d < 0 ? Math.max(8, Math.min(FULL_PX, centerX - EDGE_PX)) : FULL_PX;
  const u = Math.min(1, (Math.abs(d) - DEAD_PX) / (span - DEAD_PX));
  return u > 0 ? Math.sign(d) * u * (0.56 + 0.44 * u) : 0;
}
export interface Offer { text: string; does: "use" | "reset" }
export class Touch {
  readonly root = document.createElement("div"); private driving = false; private flying = false; private onSled = false; private y = 0; private knob: HTMLElement; private b = {} as Record<Id, HTMLElement>; private x = 0; private held = new Set<Id>(); private stick: { id: number; x: number; y: number; thumbX: number; thumbY: number } | null = null; private weapon: Weapon | undefined; private scoped = false; private offer: Offer | null = null;
  /** The game looks once a frame, so a quick tap is kept for a tenth of a second. */ private until = new Map<Id, number>();
  constructor() {
    const r = this.root; r.id = "pad"; r.hidden = true; r.innerHTML = `<div id="stick"><div id="base"><div id="knob"></div></div></div>${IDS.map(i => `<button type="button" id="t-${i}">${{ go: "Go", boost: "Boost", drift: "Drift", brake: "Brake", toss: "Throw", look: "Look", act: "", call: "Call sled", pause: "Pause" }[i]}</button>`).join("")}`; this.knob = r.querySelector("#knob")!; for (const i of IDS) this.b[i] = r.querySelector(`#t-${i}`)!; this.b.act.hidden = true;
    for (const k of ["touchstart", "touchmove", "touchend", "touchcancel"] as const) document.addEventListener(k, e => { if (!r.hidden && !(e.target instanceof Element && e.target.closest("#map-button"))) this.feel(e); }, { passive: false }); // On the whole page: a thumb that lands between two buttons and slides onto one still has to be seen leaving.
    for (const k of ["gesturestart", "dblclick", "contextmenu"]) document.addEventListener(k, e => { if (!r.hidden) e.preventDefault(); });
  }
  /** Every tap on the yellow button counts, however fast they come. */ private tapped = false;
  private requireFreshTouch = false; private eligibleFingers = new Set<number>();
  private fresh = false; private seen = false; private gap = 0;
  private boost() {
    const now = performance.now(); if (this.fresh && this.seen) this.gap = now + 20;
    this.seen = now >= this.gap && (this.fresh || this.on("boost")); if (this.seen) this.fresh = false; return this.seen;
  }
  private queuedTaps = 0; private wingDown = false;
  private wing() {
    if (this.queuedTaps && this.wingDown) { this.wingDown = false; return false; }
    this.wingDown = this.queuedTaps > 0 || this.held.has("drift");
    if (this.queuedTaps) this.queuedTaps--;
    return this.wingDown;
  }
  private feel(e: TouchEvent) {
    if (e.cancelable) e.preventDefault(); if (e.type === "touchstart") for (const t of e.changedTouches) if (t.target === this.b.act || (this.offer?.text === "Dig!" && !this.b.act.hidden && !this.root.contains(t.target as Node))) this.tapped = true; /* the big picture of the button works too */ else if (!this.stick && this.root.firstElementChild!.contains(t.target as Node)) this.stick = { id: t.identifier, x: t.clientX, y: t.clientY, thumbX: t.clientX, thumbY: t.clientY };
    const s = this.stick, held = new Set<Id>(), eligibleFingers = new Set(e.type === "touchstart" ? [...e.changedTouches].map(t => t.identifier) : []); let x = 0, y = 0, steering = false;
    for (const t of e.touches) {
      if (s && t.identifier === s.id) { steering = true; s.thumbX = t.clientX; s.thumbY = t.clientY; x = this.steerFromThumb(s);
        if (this.flying || this.weapon === "rifle") {
          y = (t.clientY - s.y)/REACH;
          if (Math.abs(y) > 1) { y = Math.sign(y); s.y = t.clientY - y*REACH; }
        }
        continue; }
      const at = document.elementFromPoint(t.clientX, t.clientY)?.id, i = IDS.find(i => `t-${i}` === at);
      if (!i || !SWAPPED.includes(i) || this.eligibleFingers.has(t.identifier)) eligibleFingers.add(t.identifier); if (i && (!this.requireFreshTouch || eligibleFingers.has(t.identifier))) held.add(i);
    }
    this.eligibleFingers = eligibleFingers; if (!this.weapon && !e.touches.length) this.requireFreshTouch = false;
    if (!steering) this.stick = null; this.set(x, held, y);
  }
  private steerFromThumb(s: { x: number; thumbX: number }) {
    if (this.onSled) return rideSteer(s.x, s.thumbX);
    const x = (s.thumbX - s.x) / REACH; if (Math.abs(x) <= 1) return x; s.x = s.thumbX - Math.sign(x) * REACH; return Math.sign(x);
  }
  private set(x: number, held: Set<Id>, y = 0) { for (const i of held) if (!this.held.has(i)) { this.until.set(i, performance.now() + 100); if (i === "act") this.tapped = true; if (i === "boost") this.fresh = true; if (i === "drift") this.queuedTaps++; if (i === "look" && this.weapon === "rifle") this.scoped = !this.scoped; } this.x = x; this.y = y; this.held = held; this.knob.style.transform = `translate(${x * 42}px,${y * 42}px)`; for (const i of IDS) this.b[i].classList.toggle("on", held.has(i)); }
  private on(i: Id) { return this.held.has(i) || (this.until.get(i) ?? 0) > performance.now(); }
  clear() { this.stick = null; this.tapped = this.fresh = this.seen = this.scoped = this.wingDown = false; this.queuedTaps = 0; this.eligibleFingers.clear(); this.until.clear(); this.set(0, new Set()); }
  pause() { return !this.root.hidden && this.on("pause"); }
  read() { const act = this.tapped ? this.offer?.does : undefined, brake = this.held.has("brake"), rifle = this.weapon === "rifle", shot = !!this.weapon && this.on("toss"); this.tapped = false; return { fire: shot, missile: this.weapon === "mounts" && this.on("look"), scope: this.scoped, aimX: rifle ? this.x : 0, aimY: rifle ? -this.y : 0, reeling: this.held.has("act"), steer: rifle ? 0 : this.x, steerCurved: this.onSled, pitch: !rifle && Math.abs(this.y) > .12 ? this.y : 0, throttle: !brake && (this.driving || this.flying ? this.held.has("go") : GAS.some(i => this.held.has(i) && !(i === "toss" && this.weapon))) ? 1 : 0, brake: brake ? 1 : 0, up: this.on("go") ? 1 : 0, boost: this.boost(), drift: this.on("drift"), wing: this.wing(), toss: !this.weapon && this.on("toss"), look: !this.weapon && this.on("look"), use: act === "use", reset: act === "reset" || this.on("call") }; }
  private equip(weapon: Weapon | undefined) {
    const was = this.weapon, s = this.stick; if (weapon === was) return;
    this.weapon = weapon; this.requireFreshTouch = true; this.eligibleFingers.clear(); this.scoped = false; for (const i of SWAPPED) this.until.delete(i);
    const aiming = weapon === "rifle" || was === "rifle"; if (aiming && s) { s.x = s.thumbX; s.y = s.thumbY; }
    this.set(aiming ? 0 : this.x, new Set([...this.held].filter(i => !SWAPPED.includes(i))), aiming ? 0 : this.y);
  }
  private hinted = "";
  private hint(name: string, cue: FlightCue) {
    const label = cue ? `${name}. Tap three times to ${cue}` : "";
    if (label === this.hinted) return;
    this.hinted = label;
    const b = this.b.drift;
    if (!cue) { b.removeAttribute("data-cue"); b.removeAttribute("aria-label"); return; }
    b.setAttribute("data-cue", cue === "fly" ? "3× Fly" : "3× Land"); b.setAttribute("aria-label", label);
  }
  /** Show the buttons, name them for riding or walking, and put up the yellow button when there is something to do. */
  show(on: boolean, foot = false, offer: Offer | null = null, /** On skis, or null where there is no room for them. */ skis: boolean | null = null, /** Looking through the binoculars, or null where they stay in the bag. */ glass: boolean | null = null, /** In the air. */ fly = false, driving = false, call = false, fishing = false, airborne = false, weapon?: Weapon, cue: FlightCue = null) {
    const armed = fishing || driving || skis || weapon !== (foot && !fly ? "rifle" : "mounts") ? undefined : weapon; if (armed === "rifle") glass = null;
    this.driving = driving || !!skis; this.flying = fly;
    const riding = !foot && !fly && !this.driving && !fishing;
    if (riding !== this.onSled) { this.onSled = riding; const s = this.stick; if (s) { if (riding) s.x = s.thumbX; this.set(this.steerFromThumb(s), this.held); } }
    this.equip(armed);
    this.b.call.hidden = !call;
    this.root.classList.toggle("angling-now", fishing);
    if (this.root.hidden === on) { this.root.hidden = !on; this.clear(); } if (!on) return; const name = (i: Id, t: string) => { if (this.b[i].textContent !== t) this.b[i].textContent = t; };
    this.b.look.hidden = !armed && glass === null && !skis; name("look", armed === "mounts" ? "Missile" : armed === "rifle" ? this.scoped ? "Away" : "Scope" : skis ? "Style" : glass ? "Away" : "Look"); name("go", fly ? "Power" : glass ? "Up" : skis ? airborne ? "Flip" : "Push" : "Go"); name("boost", skis ? airborne ? "Grab" : "Tuck" : foot && !fly ? "Run" : "Boost"); const drift = fly ? "Trick" : foot ? "Jump" : "Drift"; name("drift", drift); this.hint(drift, cue); name("brake", skis && airborne ? "Backflip" : glass ? "Down" : foot && !fly && !skis ? "Back" : "Brake"); name("toss", armed === "rifle" ? "Fire" : armed ? "Guns" : skis ? "Skis off" : foot ? "Skis" : "Throw"); this.b.drift.hidden = this.b.boost.hidden = !!glass; this.b.toss.hidden = !armed && foot && (skis === null || airborne); if (fishing) for (const id of GAS) this.b[id].hidden = true;
    else this.b.go.hidden = false;
    this.b.brake.hidden = fishing;
    if (fishing) this.b.look.hidden = true;
    if (driving) { name("toss", "Blade"); name("drift", "Tiller"); name("brake", "Reverse"); this.b.look.hidden = this.b.boost.hidden = true; this.b.toss.hidden = false; }
    if (offer) {
      if (this.offer?.text !== offer.text) this.b.act.classList.toggle("boarding", offer.text === "Get off" || offer.text === "Ride");
      this.offer = offer; name("act", offer.text);
    }
    this.b.act.hidden = !offer;
  }
}
