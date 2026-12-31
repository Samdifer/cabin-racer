import type { Fishing } from "./fishing";
import { scoreOf } from "./audio";
import { browserTag, saveKey } from "./session";
import { type Choice, type Device, FIGHT, HELP, lettered, type Scheme } from "./input";
import type { Box, Foe, Mark } from "./spots";
import type { PowerKind, PowerState } from "./power";
import { skip, SONGS, songOf, turn } from "./radio";
import type { Level } from "./levels";
import { levelOf, MAPS, TOWNS } from "./valley";
import { isClimb } from "./grade";
import { landmarks, type RealStart, roadLine, ROUTES, type Route, STARTS, STOPS } from "./real";
import { KINDS, MAP_LABEL_UNITS, SIGN_BASE, TRAIL_KINDS, trailLabels, trails } from "./trails";
import { isStunt } from "./stunts";
import mountain from "./mountain.json";
import { asHorse, cleanName, EXTRAS, faceless, FACES, FIGURES, HATS, HORSES, isObject, isPrize, LONGEST_NAME, OUTFITS, type Part, parts, percent, type Rider, type SledId, SLEDS, starter, STARTERS, STOCK_SLEDS, surprise, SWATCHES, swatches, tidy, TRAITS } from "./rider";
import { TIERS } from "./difficulty";
import { clamp, clock } from "./util";
import { installSteps, screenMode, toggleFullscreen, setScreenListener } from "./fullscreen";
import { awards, type Goal, goalName, goalStat, goalText, type Run } from "./goals";
import { MPH, type Sled } from "./sim";
import { PLACES, type Split, SPLITS } from "./split";
import { cellAt, N, type World } from "./world";
import { WEATHER, type Weather } from "./weather";

export type Mode = "ski" | "race" | "rings" | "ride" | "school" | "cabin" | "pvp";
export interface Settings { track: Level["id"]; route: Route; realStart?: RealStart; players: 1 | 2; laps: number; rivals: number; level: number; night: boolean; weather: Weather; /** Horses run in place of the sleds. */ horses: boolean; speed: Partial<Record<Level["id"], boolean>>; /** The maps where snowballs explode. */ boom: Level["id"][]; split: Split; /** Player 1 has the second place on the screen. */ swap: boolean; sound: number; music: number; /** The song on the radio; "" plays the score. */ radio: string; riders: Rider[]; /** Names typed in the split-screen editor that are not public yet; null when there is none. */ typed: (string | null)[]; /** How each player plays; null follows what is connected. */ controls: Choice; /** Who gets steered away from the edges in a race on the ground. */ steerAssist: [boolean, boolean]; /** Tom has introduced himself. */ met: boolean; toured: boolean }
const KEEP = saveKey("cabin-racer"), START: Settings = { track: "quay", route:"circuit", toured: true, players: 1, laps: 3, rivals: 5, level: 1, night: false, weather: "storm", horses: false, speed: {}, boom: [], split: "columns", swap: false, sound: 0.8, music: 0.6, radio: "", riders: STARTERS, typed: [null, null], controls: [null, null], steerAssist: [true, true], met: false };
export interface Saved { settings: Settings; best: Record<string, number> }
/** Whatever was in the browser's store becomes whole settings. Saves from before riders existed have `sleds` instead; `tidy` turns either into whole riders. */
export function restore(raw: unknown, open: (seat: number) => readonly SledId[] = () => STOCK_SLEDS): Saved {
  const r = isObject(raw) ? raw : {}, s = isObject(r.settings) ? r.settings : {}, from: unknown[] = Array.isArray(s.riders) ? s.riders : Array.isArray(s.sleds) ? s.sleds : [];
  const one = <T>(list: readonly T[], v: unknown, other: T) => list.find(x => x === v) ?? other, share = (v: unknown, other: number) => (typeof v === "number" && v >= 0 && v <= 1 ? v : other);
  const savedTrack = s.toured === true && typeof s.track === "string" ? s.track : START.track;
  const track = levelOf(savedTrack).id, speeds = isObject(s.speed) ? s.speed : s.fast === true ? { [track]: true } : {};
  return {
    settings: { route:one(Object.keys(ROUTES) as Route[],s.route,START.route), realStart:one(STARTS,s.realStart,"cabin"), track, toured: true, players: one([1, 2] as const, s.players, START.players), laps: one([1, 2, 3, 5], s.laps, START.laps), rivals: one([0, 3, 5, 6], s.rivals, START.rivals), level: one(TIERS.map(t => t.id), s.level, START.level), night: s.night === true, weather: one(Object.keys(WEATHER) as Weather[], s.weather, START.weather), horses: s.horses === true, speed: Object.fromEntries(MAPS.filter(l => speeds[l.id] === !l.fast).map(l => [l.id, !l.fast])), boom: MAPS.map(l => l.id).filter(id => Array.isArray(s.boom) && s.boom.includes(id)), split: one(Object.keys(SPLITS) as Split[], s.split, s.side === false ? "rows" : START.split), swap: s.swap === true, sound: share(s.sound, START.sound), music: share(s.music, START.music), radio: songOf(String(s.radio))?.id ?? "", riders: STARTERS.map((d, i) => tidy(from[i], d, open(i))), typed: [0, 1].map(i => { const t: unknown = Array.isArray(s.typed) ? s.typed[i] : null; return typeof t === "string" ? cleanName(t) : null; }), met: s.met === true, steerAssist: START.steerAssist.map((d, i) => { const a: unknown = Array.isArray(s.steerAssist) ? s.steerAssist[i] : null; return typeof a === "boolean" ? a : d; }) as Settings["steerAssist"], controls: [0, 1].map(i => { const c: unknown = Array.isArray(s.controls) ? s.controls[i] : null; return c === "keys" || c === "pad" || c === "touch" ? c : null; }) as Choice },
    best: Object.fromEntries(Object.entries(isObject(r.best) ? r.best : {}).filter((e): e is [string, number] => typeof e[1] === "number" && e[1] > 0)),
  };
}
export function load(open?: (seat: number) => readonly SledId[]): Saved { try { return restore(JSON.parse(localStorage.getItem(KEEP) ?? "null"), open); } catch { /* a blocked or damaged store just means default settings */ return restore(null); } }
export function arrive(s: Settings, { hash, search }: Pick<Location, "hash" | "search">) {
  if (hash.length > 1) s.track = levelOf(hash.slice(1)).id;
  else if (!new URLSearchParams(search).has("enter")) { s.track = START.track; s.steerAssist = [...START.steerAssist]; }
}
/** True when the browser really kept it. */
export function save(s: Saved): boolean { try { localStorage.setItem(KEEP, JSON.stringify(s)); return true; } catch { /* private window: nothing to keep */ return false; } }

type Child = Node | string | null; type Props = Record<string, string | number | boolean | ((e: Event) => void)>;
export function el(tag: string, props: Props = {}, ...kids: Child[]) { const e = document.createElement(tag); for (const [k, v] of Object.entries(props)) if (typeof v === "function") e.addEventListener(k, v); else if (typeof v === "boolean") e.toggleAttribute(k, v); else e.setAttribute(k, String(v)); for (const c of kids) if (c !== null) e.append(c); return e; }
export const fastRace = (s: Settings, track = s.track) => !s.horses && (s.speed[track] ?? !!levelOf(track).fast);
const speedName = (fast: boolean) => fast ? "500 mph" : "Standard";
export const startsAt = (to: string, track: Level["id"]): Level["id"] => to === "pvp" ? "quay" : to === "ski" ? "real" : (to === "rings" && !levelOf(track).outpost) || (isStunt(track) && ["ride", "school", "cabin", "rings"].includes(to)) ? "valley" : track;
export const riderName = (r: Rider, i: number) => cleanName(r.name) || `Player ${i + 1}`;
export const nth = (n: number) => `${n}${n % 10 === 1 && n !== 11 ? "st" : n % 10 === 2 && n !== 12 ? "nd" : n % 10 === 3 && n !== 13 ? "rd" : "th"}`;

/** A picture of a button: a key of the keyboard, a button, stick or trigger of the controller, or the yellow button of the phone with `text` on it. */
export const cap = (kind: Scheme, name: string, text = "") => el("kbd", { class: `cap ${kind}`, "data-name": name, role: "img", "aria-label": kind === "pad" && /^[LR]$/.test(name) ? `${name === "L" ? "Left" : "Right"} stick` : name }, kind === "touch" ? text : /^(Triangle|Circle|Cross|Square)$/.test(name) && kind === "pad" ? null : name.match(/\((.)\)/)?.[1] ?? name);
/** A line of text with the buttons drawn where it names them in [brackets]. */
export const rich = (kind: Scheme, text: string) => text.split(/\[([^\]]+)\]/).map((t, i) => (i % 2 && kind !== "touch" ? cap(kind, t) : t));
export const ACTION_GAP = "     ";
/** The readouts over one player's picture. */
export class Hud {
  readonly root: HTMLElement; private e: Record<string, HTMLElement> = {}; private old: Record<string, string> = {}; private toastAt = 0; private sign!: HTMLElement; private flag!: HTMLElement; private compass!: HTMLElement; private turned = NaN; private pit!: HTMLElement; private lens!: HTMLElement; private can!: HTMLElement; private life!: HTMLElement; private aim!: HTMLElement; private scope!: HTMLElement; private rival!: HTMLElement; private quiet = 0; private stock = {} as Record<PowerKind, HTMLElement>; private peak = { pin: 0, gold: 0 }; readonly map: HTMLCanvasElement; readonly player: 1 | 2;
  constructor(name: string, open: () => void, player?: 1 | 2) { this.player = player ?? 1; const part = (k: string, tag = "div") => (this.e[k] = el(tag, { class: k })); this.root = el("section", { class: "hud", "aria-label": name }, part("splat"), el("div", { class: "tl" }, part("who"), part("place"), part("lap"), part("time"), part("points"), part("feat"), part("goal"), (this.life = el("div", { class: "life", hidden: true, role: "img" }, part("hp", "i")))), (this.e.angling = el("div", { class: "angling", hidden: true }, (this.e.water = el("div", { class: "water" }, part("zone"), part("targetFish"))), (this.e.catchMeter = el("div", { class: "catchMeter" }, part("fill"))), el("div", {}, part("lineTitle", "b"), part("lineInfo", "p")))), el("div", { class: "talk", role: "status" }, part("face", "i"), el("div", {}, part("speaker", "b"), part("words", "p"))), part("toast"), part("prompt"), (this.compass = el("div", { class: "bearing", hidden: true, role: "img" }, part("needle", "i"))), (this.pit = el("div", { class: "pit", hidden: true }, part("button"), part("heave", "b"), el("div", { class: "bar" }, part("dug", "i")))), (this.sign = el("div", { class: "next", hidden: true }, part("arrow", "b"), part("far"), part("gate", "small"))), (this.flag = el("div", { class: "next pin", hidden: true }, el("b", { class: "arrow" }), (this.e.pinFar = el("div", { class: "far" })), el("small", {}, "Pin"))), (this.scope = el("div", { class: "scope", hidden: true })), (this.aim = el("div", { class: "sight", hidden: true })), (this.rival = el("div", { class: "foe", hidden: true }, el("b", {}, `P${3 - this.player}`), part("yards", "span"), part("chevron", "i"))), (this.lens = el("div", { class: "lens", hidden: true }, el("div", { class: "book" }, el("b", {}, "Birds"), part("birds", "p")), part("bird", "b"))), el("div", { class: "br" }, el("div", { class: "speed" }, part("nudge", "i"), part("mph", "b"), el("span", {}, "mph")), el("div", { class: "bar" }, part("charge", "i")), el("div", { class: "balls", role: "img", "aria-label": "Snowballs" }, part("balls-left", "i")), el("div", { class: "stock" }, ...(["pin", "smore", "gold"] as const).map(k => (this.stock[k] = el("div", { class: `chip ${k}`, hidden: true, role: "group", "aria-label": { pin: "Exploding snowballs", smore: "S'more boost", gold: "Golden helmet" }[k] }, el("i"), part(`${k}-text`, "b"), k === "smore" ? null : part(`${k}-left`, "u"))))), part("engine"), (this.can = el("div", { class: "gas", hidden: true }, part("fuel", "b"), el("div", { class: "bar" }, part("tank", "i")))), el("div", { class: "extra" }, part("cup", "b"), part("tuning", "b")))); this.e.toast.setAttribute("aria-live", "polite"); this.set("who", name);
    const size = player ? 450 : 570, n = `Player ${player}`;
    this.map = el("canvas", { width: size, height: size }) as HTMLCanvasElement;
    this.root.append(el("button", { class: "map", id: player ? `map-button-${player}` : "map-button", "aria-label": player ? `Open map for ${name === n ? n : `${name}, player ${player}`}` : "Open map", click: open }, this.map, el("span", {}, player ? `P${player} map` : "Map")));
  }
  /** Somebody speaks; Tom Collins unless `by` says who. The words stay long enough to read, or until the next ones when `stay` is on. */
  tell(text: string, now: number, stay = false, by: readonly [name: string, color: string] = ["Tom Collins", ""]) { this.set("speaker", by[0]); this.set("face", by[1] ? by[0][0] : ""); this.e.face.className = by[1] ? "tom other" : "tom"; this.e.face.style.backgroundColor = by[1]; this.set("words", text); this.root.classList.toggle("teaching", stay); this.quiet = stay ? Infinity : now + 2.2 + text.length * 0.065; }
  /** Somebody's words are still on the screen. */
  talking(now: number) { return now < this.quiet; }
  tag = "Tuned · 500 mph";
  /** How things are called: on horses nobody speaks of sleds. */ word: (t: string) => string = String;
  /** What this player plays with, so that buttons are drawn as they look there. */ kind: Scheme = "keys";
  set(k: string, v: string) {
    const now = v.includes("[") ? this.kind + v : v;
    if (this.old[k] === now) return;
    if (k === "prompt" || k === "time" || k === "points") this.pane = "";
    this.old[k] = now;
    const text = this.word(v);
    if (k === "prompt" && text.includes(ACTION_GAP)) {
      this.e[k].replaceChildren(...text.split(ACTION_GAP).flatMap((action, i) =>
        [i ? ACTION_GAP : "", el("span", { class: "prompt-action" }, ...rich(this.kind, action))]));
    } else this.e[k].replaceChildren(...rich(this.kind, text));
  }
  private aimed = ""; private featAt = 0;
  goal(g: Goal, before: number) { const now = `${g.kind} ${g.value} ${g.streak} ${g.closed} ${g.won}`; if (now === this.aimed) return; this.aimed = now; this.pane = ""; this.set("goal", goalText(g, before)); this.e.goal.classList.toggle("won", g.won); }
  feat(text: string, now: number) { this.pane = ""; this.featAt = now + 3; this.set("feat", text); }
  private purse = -1; private pts = "";
  /** The rider's saved points: the big line, or under `title` where that has something else to say. */
  wallet(balance: number, title = "") {
    if (this.purse !== balance) { this.purse = balance; this.pts = balance.toLocaleString("en-US") + " pts"; }
    this.set("place", title || this.pts); this.set("points", title && this.pts);
  }
  fishing(g: Fishing | null, key: string) {
    const panel = this.e.angling;
    panel.hidden = !g;
    if (!g) return;
    const reel = this.kind === "touch" ? "Reel" : key;
    this.set("lineTitle", g.phase === "wait" ? "Line in · Watch for a bite" : g.phase === "bite" ? `Bite! Press ${this.kind === "touch" ? "Hook" : key}` : `Hold ${reel} to lift · Release to lower`);
    this.set("lineInfo", g.phase === "fight" ? "Keep the fish in the green zone" : "Steer away to pull your line in");
    const track = this.e.water;
    track.hidden = g.phase !== "fight";
    this.e.catchMeter.hidden = track.hidden;
    this.e.zone.style.bottom = (g.depth - g.band) * 100 + "%";
    this.e.zone.style.height = g.band * 200 + "%";
    this.e.targetFish.style.bottom = g.fish * 100 + "%";
    this.e.fill.style.height = g.progress * 100 + "%";
    panel.classList.toggle("hooked", g.close);
  }
  prompt(text: string, warn = false, pace = false) {
    this.set("prompt", text);
    this.e.prompt.classList.toggle("warn", warn);
    this.e.prompt.classList.toggle("pace", pace);
  }
  /** How far a buried sled is dug out, 0 to 1; null when it is not buried. */
  /** Something to press again and again: how far along it is, a picture of the button, and what to do. */
  dig(far: number | null, kind: Scheme = "keys", name = "", text = "", on = "") { this.pit.hidden = far === null; if (far === null) return; this.set("heave", text); if (this.old.button !== kind + name + on) { this.old.button = kind + name + on; this.e.button.replaceChildren(cap(kind, name.replace(/^\[|\]$/g, ""), this.word(on))); } this.e.dug.style.transform = `scaleX(${far.toFixed(3)})`; }
  /** The view through the binoculars: which bird is in the middle, and the list of all of them. Null puts them away. */
  glass(bird: string | null, book: string) { this.lens.hidden = bird === null; if (bird === null) return; this.set("bird", bird); this.set("birds", book); }
  /** The arrow at the top of a race, `angle` clockwise from the rider's nose; null puts it away. */
  bearing(angle: number | null) {
    const on = angle !== null; if (this.compass.hidden === on) { this.compass.hidden = !on; this.root.classList.toggle("guided", on); }
    if (!on) return; const turn = Math.round((angle * 180) / Math.PI); if (turn === this.turned) return; this.turned = turn;
    this.e.needle.style.transform = `rotate(${turn}deg)`; const off = Math.abs(turn), way = `Next checkpoint ${off <= 45 ? "ahead" : off >= 135 ? "behind" : turn < 0 ? "to the left" : "to the right"}`; if (this.old.way !== way) this.compass.setAttribute("aria-label", (this.old.way = way));
  }
  /** Where the next checkpoint stands and how far off it is, or whatever is next. Not shown within `close` metres. */
  next(target: Mark | null, gate: string, close = 30, pin: Mark | null = null) {
    const guide = target && (target.far >= close || target.side) ? target : null;
    this.post(this.sign, "next", "far", guide);
    if (guide) this.set("gate", gate);
    const under = !!pin && !!guide && Math.abs(pin.x - guide.x) < 0.35 &&
      (Math.abs(pin.y - guide.y) < 0.4 || (!!pin.side && pin.side === guide.side));
    this.post(this.flag, under ? "next pin under" : "next pin", "pinFar", pin && { ...pin, y: under ? Math.min(pin.y, guide.y) : pin.y });
  }
  private post(sign: HTMLElement, kind: string, far: string, m: Mark | null) {
    sign.hidden = !m; if (!m) return; sign.style.left = `${50 + m.x * 50}%`; sign.style.top = `max(${50 - m.y * 50}%, var(--clear, 0px))`; sign.className = `${kind}${m.side < 0 ? " left" : m.side > 0 ? " right" : ""}`;
    this.set(far, distance(m.far));
  }
  duel(d: { hp: number; kills: number; goal: number; rival: string; theirs: number; shielded: boolean; missile: string }) {
    this.root.classList.add("duel"); this.life.hidden = false; this.life.classList.toggle("low", d.hp < 0.35); this.life.classList.toggle("safe", d.shielded); this.e.hp.style.transform = `scaleX(${d.hp.toFixed(3)})`; this.life.setAttribute("aria-label", `Health ${Math.round(d.hp * 100)}%`);
    this.set("place", `${d.kills} / ${d.goal}`); this.set("lap", `${d.rival} ${d.theirs}`); this.set("time", d.shielded ? "Shielded until you shoot" : ""); this.set("points", d.missile);
  }
  sight(at: { x: number; y: number } | null, locked = false, scoped = false, hit = false) {
    this.scope.hidden = !scoped; this.aim.hidden = !at; if (!at) return;
    this.aim.style.left = `${50 + at.x * 50}%`; this.aim.style.top = `${50 - at.y * 50}%`; this.aim.className = `sight${locked ? " locked" : ""}${scoped ? " fine" : ""}${hit ? " hit" : ""}`;
  }
  private boxes: Box[] = []; private pane = ""; private look = 0;
  taken(w: number, h: number, now: number): Box[] {
    const pane = `${w} ${h}`; if (pane === this.pane && now < this.look) return this.boxes; this.pane = pane; this.look = now + 0.25; const o = this.root.getBoundingClientRect();
    return this.boxes = [...this.root.querySelectorAll(".tl, .map, .br, .prompt, .toast.on")].map(e => e.getBoundingClientRect()).filter(b => b.width > 0).map(b => ({ l: b.left - o.left - 4, r: b.right - o.left + 4, t: b.top - o.top - 4, b: b.bottom - o.top + 4 }));
  }
  foe(m: Foe | null) {
    this.rival.hidden = !m; if (!m) return; const x = -Math.sin(m.angleFromDown), y = Math.cos(m.angleFromDown), k = 50 / Math.max(Math.abs(x), Math.abs(y)), { style } = this.e.chevron;
    this.set("yards", `${Math.round(m.far * 1.094)} yd`); this.rival.style.transform = `translate(calc(${m.x.toFixed(1)}px - 50%),calc(${m.y.toFixed(1)}px - 50%))`;
    style.left = `${(50 + x * k).toFixed(1)}%`; style.top = `${(50 + y * k).toFixed(1)}%`; style.transform = `translate(-50%,-50%) rotate(${m.angleFromDown.toFixed(3)}rad) translateY(11px)`;
  }
  /** How full the tank is, 0 to 1; null where nobody needs gas. */
  gas(left: number | null, filling: boolean, low: boolean) { this.can.hidden = left === null; if (left === null) return; this.set("fuel", filling ? "Filling up" : left === 0 ? "Out of gas" : low ? "Low on gas" : "Gas"); this.e.tank.style.transform = `scaleX(${left.toFixed(3)})`; this.can.classList.toggle("low", low && !filling); }
  /** What this rider has picked up and how long it lasts, `key` being the button that throws; null shows nothing. */
  power(p: PowerState | null, key: string) {
    const pins = p && p.pins > 0 && p.pinTime > 0 ? p.pins : 0, gold = p ? p.gold : 0; this.stock.pin.hidden = !pins; this.stock.gold.hidden = gold <= 0; this.stock.smore.hidden = !p?.primed && !p?.extended;
    this.timer("pin", pins && p ? p.pinTime : 0); this.timer("gold", gold); this.stock.gold.classList.toggle("last", gold > 0 && gold < 1.5);
    if (p && pins) this.set("pin-text", `×${pins} · ${Math.ceil(p.pinTime)} s${this.kind === "touch" ? "" : ` ${key}`}`);
    if (gold > 0) this.set("gold-text", `${Math.ceil(gold)} s`);
    if (p?.extended || p?.primed) { this.set("smore-text", p.extended ? "Long boost" : "Boost ready"); this.stock.smore.classList.toggle("on", p.extended); }
  }
  private timer(k: "pin" | "gold", left: number) { this.peak[k] = left > 0 ? Math.max(this.peak[k], left) : 0; const v = left > 0 ? (left / this.peak[k]).toFixed(2) : "0"; if (this.old[`${k}-left`] !== v) { this.old[`${k}-left`] = v; this.e[`${k}-left`].style.transform = `scaleX(${v})`; } }
  toast(text: string, now: number, kind = "") { this.pane = ""; const t = this.e.toast; t.textContent = this.word(text); t.className = "toast"; void t.offsetWidth; t.className = `toast on ${kind}${text.length > 24 ? " long" : ""}`; this.toastAt = now; }
  sled(s: Sled, v: number, now: number, walking: boolean, skiing = false) { if (this.featAt && now > this.featAt) { this.featAt = 0; this.pane = ""; this.set("feat", ""); } this.root.classList.toggle("walk", walking); this.root.classList.toggle("ski", skiing); this.root.classList.toggle("told", now < this.quiet); if (now - this.toastAt > ((this.e.toast.textContent?.length ?? 0) > 24 ? 3.4 : 1.7)) this.e.toast.className = "toast"; this.set("mph", String(Math.round(v * MPH))); this.set("cup", s.drink > 0 ? `2x speed · ${Math.ceil(s.drink)} s` : ""); this.set("tuning", s.tuned ? this.tag : ""); this.e.tuning.classList.toggle("on", s.sonic); const helped = Math.abs(s.assist) > 0.04; this.e.nudge.classList.toggle("on", helped); if (helped) this.e.nudge.style.scale = s.assist < 0 ? "-1 1" : "1 1"; this.e.charge.style.transform = `scaleX(${s.charge.toFixed(3)})`; this.root.style.setProperty("--heat", s.heat.toFixed(2)); this.root.classList.toggle("hot", s.heat > 0.72); this.e["balls-left"].style.width = `${Math.floor(s.balls) * 22}px`; this.e.splat.style.opacity = String(Math.min(1, Math.max(0, s.snowed) * 1.4)); this.set("engine", s.dead > 0 ? "Rebuilding" : s.snowed > 0 ? "Covered in snow" : s.buried ? "Stuck in the snow" : s.mode === 2 ? "Overdrive, let go before it blows" : s.heat > 0.72 ? "Hot, find deep snow" : s.charge > 0.98 ? "Boost full" : ""); }
}

/** Metres to a dot of the map, its middle, and how much smaller a small course is drawn, terrain and markers alike, so that a rider's whole marker fits beside its outermost trail. */
const DOT = 8.2, MID = 110, FIT = 0.77;
/** A rider's own mark on the map, for as long as this ride lasts. */
export interface Pinned { pin?: { x: number; z: number } }
export const PIN = "#ff4fd8";
export const distance = (m: number) => m > 1609 ? `${(m / 1609).toFixed(1)} mi` : `${m < 25 ? Math.round(m * 1.094) : Math.round((m * 1.094) / 10) * 10} yd`;
/** Something on the map: a dot, a player (a big numbered disc with an arrow the way they face), or a sign beside its spot, so that the finish line and Bob's cabin never cover each other. */
export interface Dot { x: number; z: number; color: string; r: number; /** Written beside it on the whole big map. */ label?: string; /** Stays on the rim of a map that moves along under the rider. */ keep?: boolean; encounter?: boolean; player?: 1 | 2; onlyPlayer?: 1 | 2; /** The rider whose map this is, who stands out from everybody else on it. */ own?: boolean; yaw?: number; sign?: "finish" | "cabin"; pin?: boolean; /** Which way the sign stands off, as a unit vector. */ dx?: number; dz?: number }
const TIP = 1.85, OWN = { r: 13, tip: 2.35, halo: 5.5 }, reach = (d: Dot) => d.player ? d.r * (d.own ? OWN.tip : TIP) + 2.5 : d.r + 1.75;
interface Spot { x: number; y: number }
export function keepClear(spot: Spot, riders: (Spot & { gap: number })[], rim: number): Spot {
  const free = (p: Spot) => riders.every(o => Math.hypot(p.x - o.x, p.y - o.y) >= o.gap - 1e-6);
  if (free(spot)) return spot;
  const distance = (p: Spot) => Math.hypot(p.x - spot.x, p.y - spot.y);
  const nearest = (list: Spot[]) => list.filter(p => free(p) && Math.hypot(p.x, p.y) <= rim + 1e-6)
    .sort((a, b) => distance(a) - distance(b))[0];
  const me = riders[0], length = distance(me);
  const nx = length ? (spot.x - me.x) / length : 1, ny = length ? (spot.y - me.y) / length : 0;
  const rings = [...riders, { x: 0, y: 0, gap: rim }];
  const ahead = nearest(rings.flatMap(o => {
    const x = o.x - me.x, y = o.y - me.y, along = x * nx + y * ny;
    const halfChord2 = o.gap ** 2 - (x * ny - y * nx) ** 2;
    if (halfChord2 < 0) return [];
    const half = Math.sqrt(halfChord2);
    return [along - half, along + half].filter(t => t > 0).map(t => ({ x: me.x + nx * t, y: me.y + ny * t }));
  }));
  if (ahead) return ahead;
  const crossings = rings.flatMap((a, i) => rings.slice(i + 1).flatMap(b => {
    const x = b.x - a.x, y = b.y - a.y, d = Math.hypot(x, y);
    if (!d || d > a.gap + b.gap || d < Math.abs(a.gap - b.gap)) return [];
    const along = (a.gap ** 2 - b.gap ** 2 + d * d) / (2 * d);
    const half = Math.sqrt(Math.max(0, a.gap ** 2 - along ** 2));
    return [half, -half].map(h => ({ x: a.x + (x * along - y * h) / d, y: a.y + (y * along + x * h) / d }));
  }));
  return nearest(crossings) ?? spot;
}
export function drawDot(c: CanvasRenderingContext2D, x: number, y: number, d: Dot) {
  const disc = (r: number, fill: string, line: string, w: number) => { c.beginPath(); c.arc(0, 0, r, 0, 7); c.fillStyle = fill; c.fill(); c.lineWidth = w; c.strokeStyle = line; c.stroke(); }, INK = "#0e1826"; c.save(); c.translate(x, y); c.lineJoin = "round";
  if (d.sign) {
    const { dx = 0, dz = -1 } = d, r = d.r; c.beginPath(); c.moveTo(0, 0); c.lineTo(dx * r - dz * r * 0.5, dz * r + dx * r * 0.5); c.lineTo(dx * r + dz * r * 0.5, dz * r - dx * r * 0.5); c.closePath(); c.lineWidth = 5; c.strokeStyle = INK; c.stroke(); c.fillStyle = d.color; c.fill(); c.translate(dx * r * 1.35, dz * r * 1.35); disc(r + 1.5, d.color, INK, 2.5);
    if (d.sign === "finish") { const q = r * 0.42; for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) { c.fillStyle = (i + j) % 2 ? "#ffffff" : INK; c.fillRect((i - 2) * q, (j - 1.5) * q, q, q); } c.lineWidth = 1; c.strokeStyle = INK; c.strokeRect(-2 * q, -1.5 * q, 4 * q, 3 * q); }
    else { c.fillStyle = "#7a4a24"; c.fillRect(-r * 0.55, -r * 0.1, r * 1.1, r * 0.75); c.fillStyle = "#ffe27a"; c.fillRect(-r * 0.16, r * 0.15, r * 0.32, r * 0.5); c.beginPath(); c.moveTo(-r * 0.85, 0); c.lineTo(0, -r * 0.8); c.lineTo(r * 0.85, 0); c.closePath(); c.fillStyle = "#c4161f"; c.fill(); }
  } else if (d.player) {
    if (d.own) {
      const nose = () => { c.beginPath(); c.moveTo(0, -d.r * OWN.tip); c.lineTo(d.r * 1.05, -d.r * 0.7); c.lineTo(-d.r * 1.05, -d.r * 0.7); c.closePath(); };
      c.save(); c.rotate(d.yaw ?? 0); nose(); c.lineWidth = 5; c.strokeStyle = INK; c.stroke(); disc(d.r + OWN.halo, "#ffd23f", INK, 2.5); nose(); c.fillStyle = "#ffd23f"; c.fill(); c.restore();
    } else {
      c.save(); c.rotate(d.yaw ?? 0); c.beginPath(); c.moveTo(0, -d.r * TIP); c.lineTo(d.r * 0.85, -d.r * 0.55); c.lineTo(-d.r * 0.85, -d.r * 0.55); c.closePath(); c.lineWidth = 5; c.strokeStyle = INK; c.stroke(); c.fillStyle = "#ffffff"; c.fill(); c.restore();
    }
    disc(d.r + 1.5, INK, INK, 2); disc(d.r - 1.5, d.color, "#ffffff", 3); c.font = `900 ${d.r * 1.35}px system-ui, sans-serif`; c.textAlign = "center"; c.textBaseline = "middle"; c.lineWidth = 3.5; c.strokeStyle = INK; c.strokeText(String(d.player), 0, 1); c.fillStyle = "#ffffff"; c.fillText(String(d.player), 0, 1);
  } else if (d.pin) { disc(d.r, d.color, INK, 2.5); disc(d.r * 0.35, "#ffffff", INK, 1); }
  else if (d.encounter) { disc(d.r + 1, INK, INK, 1.5); disc(d.r - 0.5, d.color, "#ffffff", 1.5); }
  else disc(d.r, d.color, INK, 1.5);
  c.restore();
}
/** Top-down drawing of the survey with the loop on it. The big map is wider than the picture, so there the drawing moves along under the rider. */
export class Map2 {
  /** All of it at once, to unfold while riding, and in the pause and the front page. */ readonly whole = el("canvas", { class: "whole", "aria-label": "The whole map" }) as HTMLCanvasElement; private base: HTMLCanvasElement; private signs: Dot[]; private big: boolean; /** Where the drawing starts, in metres. */ private x0: number; private z0: number;
  private route?: Route;
  private network?: HTMLCanvasElement;
  private rim?: HTMLCanvasElement;
  private dots: Dot[]=[];
  pins: Pinned[] = [];
  constructor(w: World) {
    this.route=w.level.route;
    const { x: [x], z: [z] } = w.track, l = Math.hypot(x, z) || 1; this.signs = [{ x: 0, z: 0, color: "#ffc233", r: 11, keep: true, sign: "cabin", dx: -x / l, dz: -z / l }, ...(w.cols === N ? [{ x, z, color: "#ffffff", r: 11, sign: "finish" as const, dx: x / l, dz: z / l }] : [])];
    const b = (this.base = document.createElement("canvas")), big = (this.big = w.cols !== N), W = (b.width = big ? Math.ceil((w.cols * w.cell) / DOT) : 220), H = (b.height = big ? Math.ceil((w.rows * w.cell) / DOT) : 220), x0 = (this.x0 = big ? w.x0 : -MID * DOT), z0 = (this.z0 = big ? w.z0 : -MID * DOT); const c = b.getContext("2d"); if (!c) return; let low = 1e9; for (let i = 0; i < w.h.length; i += 97) low = Math.min(low, w.h[i]); const img = c.createImageData(W, H);
    const shade = (data: ImageData, i: number, j: number, x: number, z: number) => {
      const q = cellAt(w, x, z), k = w.kind[q] & 127, up = Math.min(1, (w.h[q] - low) / (w.top - low));
      const light = 1 + clamp((w.h[q] - w.h[Math.max(0, q - 3 * (w.cols + 1))]) * 0.05, -0.25, 0.25);
      const col = k === 2 ? [58, 128, 160] : k === 4 ? [70, 100, 110] : [150 + up * 90, 165 + up * 80, 195 + up * 55];
      data.data.set([col[0] * light, col[1] * light, col[2] * light, 235], (j * W + i) * 4);
    };
    const surround = big ? null : c.createImageData(W, H);
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      if (surround) {
        const r = Math.hypot(i - MID, j - MID);
        if (r > MID - 1) continue;
        if (r <= 96 && r >= (MID - 2) * FIT) shade(surround, i, j, (i - MID) * DOT / FIT, (j - MID) * DOT / FIT);
      }
      shade(img, i, j, x0 + i * DOT, z0 + j * DOT);
    }
    c.putImageData(img,0,0);
    if (surround) {
      this.rim = document.createElement("canvas");
      this.rim.width = W; this.rim.height = H;
      const dial = this.rim.getContext("2d")!;
      dial.putImageData(surround, 0, 0);
      dial.translate(MID, MID);
      dial.beginPath(); dial.arc(0, 0, 102, 0, Math.PI * 2);
      dial.lineWidth = 14; dial.strokeStyle = "#203954"; dial.stroke();
      for (let i = 0; i < 32; i++) {
        const major = i % 8 === 0;
        dial.fillStyle = i === 0 ? "#ffc233" : "#c3d0e2";
        dial.fillRect(major ? -1.5 : -0.5, -106, major ? 3 : 1, major ? 8 : 4);
        dial.rotate(Math.PI / 16);
      }
    }
    const t=w.track;
    c.lineJoin="round"; c.lineCap="round";
    if (this.route) {
      const pave = (roads: World["roads"]) => { for (const road of roads) {
        const trail=road.kind==="trail", piste=road.kind==="piste";
        const west = isClimb(road);
        c.lineWidth=piste ? 4 : road.width!>7 ? 3.5 : west ? 3.1 : trail ? 1.9 : 1.25;
        c.strokeStyle=piste ? "#eefcff" : trail ? "#006b6c" : "#43586f";
        c.setLineDash(west ? [7,4] : trail ? [4,3] : []);
        c.beginPath();
        for (const [x,n] of road.line) c.lineTo((x-x0)/DOT,(-n-z0)/DOT);
        if (west) {
          c.save();
          c.strokeStyle = "#f4ffff";
          c.lineWidth += 2;
          c.stroke();
          c.restore();
        }
        c.stroke();
      } };
      const plain = (r: World["roads"][number]) => !r.kind || r.kind === "road";
      pave(w.roads.filter(plain));
      this.survey(c);
      pave(w.roads.filter(r => !plain(r)));
      c.setLineDash([]);
      c.fillStyle="#3d414b";
      for (const h of w.houses) {
        const x = (h.x - x0) / DOT, z = (h.z - z0) / DOT;
        if (!h.home) { c.fillRect(x, z, 2, 2); continue; }
        const width = Math.max(1.3, h.w / DOT), depth = Math.max(1, h.d / DOT);
        c.save(); c.translate(x, z); c.rotate(-h.yaw);
        c.fillRect(-width / 2, -depth / 2, width, depth);
        c.restore();
      }
      c.beginPath();
      for (const [x,n] of mountain.stations) c.lineTo((x-x0)/DOT,(-n-z0)/DOT);
      c.lineWidth=4; c.strokeStyle="#3e2a7e"; c.stroke();
      this.network=document.createElement("canvas");
      this.network.width=W; this.network.height=H;
      this.network.getContext("2d")!.drawImage(b,0,0);
      this.highlight(c,this.route);
    } else {
      c.beginPath();
      for (let i=0;i<t.n;i+=4) c.lineTo((t.x[i]-x0)/DOT,(t.z[i]-z0)/DOT);
      c.closePath();
      for (const [width,col] of [[6,"#0e1826"],[3,"#ff6a2a"]] as const) {
        c.lineWidth=width; c.strokeStyle=col; c.stroke();
      }
    }
  }
  private survey(c: CanvasRenderingContext2D) {
    for (const kind of KINDS) {
      const { color, width, dash, edge } = TRAIL_KINDS[kind];
      c.beginPath();
      for (const t of trails) if (t.kind === kind) t.line.forEach(([x, n], i) => c[i ? "lineTo" : "moveTo"]((x - this.x0) / DOT, (-n - this.z0) / DOT));
      if (edge) { c.setLineDash([]); c.lineWidth = width + 1.4; c.strokeStyle = edge; c.stroke(); }
      c.setLineDash(dash); c.lineWidth = width; c.strokeStyle = color; c.stroke();
    }
  }
  private highlight(c:CanvasRenderingContext2D,route:Route) {
    c.beginPath();
    for (const [x,n] of roadLine(route)) c.lineTo((x-this.x0)/DOT,(-n-this.z0)/DOT);
    c.lineJoin="round"; c.lineCap="round";
    c.strokeStyle="#152438"; c.lineWidth=9; c.stroke();
    c.strokeStyle="#ff6c24"; c.lineWidth=5; c.stroke();
  }
  get bounds() {
    return {x:this.x0,z:this.z0,width:this.base.width * DOT,depth:this.base.height * DOT};
  }
  /** The whole map with everything on it, and the names of the places. */
  chart(dots: Dot[]) {
    const canvas = document.createElement("canvas");
    canvas.className = "guideMap"; this.full(dots, canvas); return canvas;
  }
  /** The whole map as it is now, on one rider's own canvas, without what only the other rider should see, and without pins, which `mapPaper` draws. */
  live(player: 1 | 2, to: HTMLCanvasElement, hunting = false) { this.full(this.dots.filter(d => !d.onlyPlayer || d.onlyPlayer === player), to, undefined, [], hunting); }
  full(dots: Dot[]=this.dots, to = this.whole, route=this.route, pins=this.pins, hunting=false) {
    const { base: b } = this, k = this.big ? 2 : 4; if (to.width !== b.width * k) { to.width = b.width * k; to.height = b.height * k; } const c = to.getContext("2d"); if (!c) return; c.setTransform(k, 0, 0, k, 0, 0); c.clearRect(0, 0, b.width, b.height); if (this.network && hunting) {
      c.drawImage(this.network, 0, 0);
    } else if (this.network && route && route!==this.route) {
      c.drawImage(this.network,0,0); this.highlight(c,route);
    } else c.drawImage(b,0,0);
    const s = route ? b.height / MAP_LABEL_UNITS : this.big ? b.width / 460 : 0.6;
    const on = (d: Dot, dx = 0, dy = 0) => {
      c.save(); c.translate((d.x - this.x0) / DOT, (d.z - this.z0) / DOT);
      c.scale(s, s);
      if (dx || dy) {
        c.beginPath(); c.moveTo(0, 0); c.lineTo(dx, dy);
        c.lineWidth = 4; c.strokeStyle = "#0e1826"; c.stroke();
        c.beginPath(); c.arc(0, 0, 2.5, 0, 2 * Math.PI); c.fillStyle = "#fff"; c.fill();
      }
      drawDot(c, dx, dy, d); c.restore();
    };
    const riders = () => {
      const [one, two] = dots.filter(d => d.player);
      if (!one) return;
      if (!two) return on(one);
      const unit = DOT * s, dx = (two.x - one.x) / unit, dy = (two.z - one.z) / unit;
      const distance = Math.hypot(dx, dy), gap = Math.max(reach(one) + two.r, reach(two) + one.r) + 2.5;
      if (distance >= gap) { on(one); on(two); return; }
      const halfX = distance ? dx * gap / (2 * distance) : gap / 2, halfY = distance ? dy * gap / (2 * distance) : 0;
      const margin = Math.max(one.r, two.r) + 2.5;
      const x = (one.x - this.x0) / unit, y = (one.z - this.z0) / unit;
      const midX = clamp(x + dx / 2, margin + Math.abs(halfX), b.width / s - margin - Math.abs(halfX));
      const midY = clamp(y + dy / 2, margin + Math.abs(halfY), b.height / s - margin - Math.abs(halfY));
      on(one, midX - x - halfX, midY - y - halfY);
      on(two, midX - x - dx + halfX, midY - y - dy + halfY);
    };
    if (hunting) return riders();
    for (const d of [...dots.filter(d => !d.player), ...this.signs]) on(d);
    const labels: { x:number; y:number; half:number }[] = [];
    const clear = (X: number, half: number, base: number, ways: number[]) => ways.map(dy => base + dy*s).find(y =>
      labels.every(l => Math.abs(y-l.y) >= 17*s || Math.abs(X-l.x) >= half+l.half));
    if (this.big) {
      if (route && route!=="circuit") on({x:3440,z:-1864,sign:"finish",color:"#fff",r:10,dx:1,dz:-.2});
      c.textAlign="center"; c.lineJoin="round";
      for (const [name,[x,north]] of (route ? landmarks : TOWNS)) {
        const ridge=name==="SAND MOUNTAIN NORTH";
        const lines=ridge ? ["SAND MOUNTAIN","NORTH"] : [name];
        c.font=`800 ${(ridge ? 8.5 : route ? 12 : 11)*s}px system-ui, sans-serif`;
        const half=c.measureText(lines[0]).width/2+8*s;
        const X=ridge ? half : Math.max(half,Math.min(b.width-half,(x-this.x0)/DOT));
        const above = ["HAHNS PEAK","FREESTYLE PARK","LAKE DAM","TREE FORK"].includes(name);
        const Y=(-north-this.z0)/DOT+(above ? -11 : name==="BOB & DODY’S" ? 39 : 21)*s;
        const highlight = name==="SAND MOUNTAIN" || name==="SLO OUTPOST";
        if (route && name!=="BOB & DODY’S" && !(name==="SLO OUTPOST" && route!=="circuit"))
          on({x,z:-north,color:highlight ? "#ffc233" : name==="MILL CREEK GAS" ? "#35d07f" : name.includes("LIFT")?"#c899ff":"#fff",r:highlight ? 7 : 4});
        c.lineWidth=(ridge ? 3 : 4)*s; c.strokeStyle="#0e1826";
        c.fillStyle=highlight ? "#ffe283" : "#fff";
        lines.forEach((line,i)=>{
          const y=Y+10*s*i;
          c.strokeText(line,X,y); c.fillText(line,X,y);
          labels.push({x:X,y,half});
        });
      }
    }
    if (this.big) for (const d of dots) if (d.label) {
      const half=c.measureText(d.label).width/2+8*s, X=Math.max(half,Math.min(b.width-half,(d.x-this.x0)/DOT));
      const base = (d.z-this.z0)/DOT;
      const Y = clear(X, half, base, [-11,22,-29,40]) ?? base-11*s;
      labels.push({x:X,y:Y,half});
      c.lineWidth=4*s; c.strokeStyle="#0e1826"; c.strokeText(d.label,X,Y); c.fillStyle=d.color; c.fillText(d.label,X,Y);
    }
    if (route) {
      for (const [,[x,n]] of landmarks) labels.push({x:(x-this.x0)/DOT,y:(-n-this.z0)/DOT+4*s,half:7*s});
      c.font=`700 ${9.5*s}px system-ui, sans-serif`;
      for (const [text,[x,n],base=SIGN_BASE] of trailLabels) {
        const X=(x-this.x0)/DOT, half=c.measureText(text).width/2+4*s;
        if (X<half || X>b.width-half) continue;
        const Y=clear(X,half,(-n-this.z0)/DOT,[base]);
        if (Y===undefined) continue;
        labels.push({x:X,y:Y,half});
        c.lineWidth=3*s; c.strokeStyle="#fff3d6"; c.strokeText(text,X,Y); c.fillStyle="#3c1f08"; c.fillText(text,X,Y);
      }
    }
    for (const { pin } of pins) if (pin) on({ ...pin, color: PIN, r: 10, pin: true });
    riders();
  }
  /** Dots that are too far away for the picture are left out; one that you must be able to find stays on the rim, with `keep`. */
  draw(dots: Dot[], maps: Pick<Hud, "player" | "map">[]) {
    this.dots = dots;
    const fit = this.big ? 1 : FIT, rim = 84, view = 100, marks = [...dots.filter(d => !d.player && !d.encounter), ...this.signs, ...dots.filter(d => d.encounter)];
    for (const { player, map: canvas } of maps) {
      const c = canvas.getContext("2d"), me = dots.find(d => d.player === player), k = canvas.width / (2 * MID); if (!c || !me) continue;
      const mx = this.big ? me.x : 0, mz = this.big ? me.z : 0;
      c.setTransform(k, 0, 0, k, 0, 0); c.clearRect(0, 0, 220, 220); c.save();
      c.beginPath(); c.arc(MID, MID, MID - 1, 0, 7); c.clip(); c.fillStyle = "#c3d0e2"; c.fillRect(0, 0, 220, 220);
      if (this.rim) c.drawImage(this.rim, 0, 0);
      c.drawImage(this.base, MID + (this.x0 - mx) / DOT * fit, MID + (this.z0 - mz) / DOT * fit, this.base.width * fit, this.base.height * fit); c.restore();
      const at = (d: { x: number; z: number }, limit = Infinity) => { const x = (d.x - mx) / DOT * fit, y = (d.z - mz) / DOT * fit, out = Math.max(1, Math.hypot(x, y) / limit); return { x: x / out, y: y / out, out }; };
      const mine = { ...me, r: OWN.r, own: true }, own = at(mine, MID - 1 - reach(mine)), riders = [
        { dot: mine, spot: own },
        ...dots.filter(d => d.player && d !== me).map(d => ({ dot: { ...d, r: 10 }, spot: keepClear(at(d, rim), [{ ...own, gap: 34 }], rim) })),
      ];
      for (const d of marks) {
        if (d.onlyPlayer && d.onlyPlayer !== player) continue;
        const real = at(d, this.big ? view : Infinity); if (real.out > 1 && !d.keep) continue;
        const p = d.encounter ? keepClear(real, riders.map(({ dot, spot }) => ({ x: spot.x, y: spot.y, gap: reach(dot) + reach(d) + 1 })), view) : real;
        drawDot(c, MID + p.x, MID + p.y, d);
      }
      const pin = this.pins[player - 1]?.pin;
      if (pin) { const p = at(pin, 97); drawDot(c, MID + p.x, MID + p.y, { ...pin, color: PIN, r: 10, pin: true }); }
      for (const { dot, spot } of riders.reverse()) drawDot(c, MID + spot.x, MID + spot.y, dot);
    }
  }
}

export const choose = (label: string, name: string, options: [string, string | number][], now: string | number, set: (v: string) => void) => el("fieldset", { class: "pick", "data-pick":name }, el("legend", {}, label), el("div", {}, ...options.map(([text, v]) => { const id = `${name}-${v}`, i = el("input", { type: "radio", name, id, value: v, change: () => set(String(v)) }) as HTMLInputElement; i.checked = v === now; return el("span", {}, i, el("label", { for: id }, text)); })));
function pickBoom(s: Settings, set: () => void, track = s.track) {
  const none = isStunt(track), box = choose("Exploding snowballs", "boom", [["Off", 0], ["On", 1]], !none && s.boom.includes(track) ? 1 : 0, v => { s.boom = s.boom.filter(id => id !== track); if (v === "1") s.boom.push(track); set(); });
  box.toggleAttribute("disabled", none); return box;
}
export const COLUMN: Record<Scheme, string> = { keys: "Keyboard", pad: "PS5 controller", touch: "Touchscreen" };
/** The buttons of the controls that are in use, and only those. */
export function helpTable(kinds: Scheme[], rows = HELP, xbox?: (player: number) => boolean) {
  const alone = kinds.filter(k => k === "keys").length === 1, two = kinds.length === 2 && !alone;
  const cols = kinds.flatMap((kind, i): [string, number, boolean?][] => {
    const letters = kind === "pad" && !!xbox?.(i), label = letters ? "Xbox controller" : COLUMN[kind];
    const title = two || rows === FIGHT ? `${i + 1}: ${label}` : label;
    if (kind === "pad") return [[title, 3, letters]];
    if (kind === "touch") return [[title, 4]];
    return alone ? [[title, 1], ["or", 2]] : [[title, i + 1]];
  });
  return el("div", { class: "help" }, el("table", {}, el("thead", {}, el("tr", {}, el("th", {}, ""), ...cols.map(([t]) => el("th", {}, t)))), el("tbody", {}, ...rows.filter(r => cols.some(([, c]) => r[c] !== "–")).map(r => el("tr", {}, el("th", {}, r[0]), ...cols.map(([, c, box]) => el("td", {}, ...rich(c === 3 ? "pad" : c === 4 ? "touch" : "keys", box ? lettered(r[c]) : r[c]))))))));
}
/** A phone has no room for a second player, unless both hold a controller. */
const phone = (d: Device) => d.coarse && d.pads < 2;
/** How two players share the screen, and who sits where. */
function pickSplit(s: Settings, done: () => void, players = s.players) {
  return players < 2 ? [] : [choose("Split screen", "split", (Object.keys(SPLITS) as Split[]).map((k): [string, string] => [SPLITS[k], k]), s.split, v => { s.split = v as Split; done(); }), choose(`${riderName(s.riders[0], 0)} is`, "swap", PLACES[s.split].map((t, i): [string, number] => [t, i]), s.swap ? 1 : 0, v => { s.swap = v === "1"; done(); })];
}
/** The choice of controls, one row for each player, and what to do when the chosen thing is not there yet. */
function pickControls(s: Settings, a: { kinds(): Scheme[]; device(): Device; duelXbox?: (i: number) => boolean }, done: () => void, players = s.players): HTMLElement[] {
  const kinds = a.kinds(), two = players === 2, all: [string, Scheme][] = [["PS5 controller", "pad"], ["Keyboard", "keys"], ["iPhone or touchscreen", "touch"]], out: HTMLElement[] = [], missing = kinds.map((k, i) => (s.controls[i] && s.controls[i] !== k && !(two && s.controls[i] === "touch") ? s.controls[i] : null));
  kinds.forEach((k, i) => out.push(choose(two ? `Rider ${i + 1} uses` : "Controls", `controls${i}`, two ? [[a.duelXbox?.(i) ? "Xbox controller" : COLUMN.pad, "pad"], all[1]] : all, missing[i] ?? k, v => { s.controls[i] = v as Scheme; done(); })));
  if (missing.includes("pad")) out.push(el("p", { class: "note", role: "status" }, "Press any button on the controller to wake it up here. To pair it first, hold Create (the small button left of the touchpad) and the PS button until the light bar flashes, then pick it under Bluetooth. Until then this plays with the " + (kinds[missing.indexOf("pad")] === "touch" ? "touchscreen." : "keyboard.")));
  if (missing.includes("touch")) out.push(el("p", { class: "note", role: "status" }, "This screen cannot feel a finger. Open the same address on your iPhone and turn it sideways; the buttons are there. Here you still have the keyboard."));
  return out;
}
const riderAssistToggles = (s: Settings, done: () => void) => s.riders.slice(0, s.players).map((_, i) => choose(s.players === 2 ? `Rider ${i + 1} steer assist` : "Steer assist", `assist${i}`, [["Off", 0], ["On", 1]], s.steerAssist[i] ? 1 : 0, v => { s.steerAssist[i] = v === "1"; done(); }));

function mapPreview(a: Pick<MenuActions, "chart" | "map">, id?: string) {
  const button: HTMLElement = el("button", { class: "map-preview", click: () => a.chart(button) }, a.map, el("span", {}, "Map"));
  if (id) button.setAttribute("id", id);
  return button;
}

export interface MenuActions { chart(from: HTMLElement): void; journals(): HTMLElement; /** A picture of the big map, for the level that has one. */ map: HTMLElement; volume(): void; radio(id: string): void; play(m: Mode | "quick"): void; rider(i: number): void; track(id: string): void; changed(): void; click(): void; kinds(): Scheme[]; device(): Device; prix?: { label(): string; open(): void; page(draw: () => void): (HTMLElement | null)[]; leave(): void } }
const css = (c: number) => `#${c.toString(16).padStart(6, "0")}`;
/** The menu that is on screen, so a gamepad plugged in later can refresh its help. */
let refresh: (() => void) | null = null; if (typeof window !== "undefined") for (const k of ["gamepadconnected", "gamepaddisconnected"]) window.addEventListener(k, () => refresh?.());
export const riderRenamed = () => refresh?.();
function volumeControls(s: Settings, changed: () => void) {
  const slide = (label: string, k: "sound" | "music") => el("label", { class: "slide" }, label, el("input", { type: "range", min: 0, max: 1, step: 0.05, value: s[k], input: (e: Event) => { s[k] = +(e.target as HTMLInputElement).value; changed(); } }));
  return [slide("Sound", "sound"), slide("Music", "music")];
}
interface Credit { title: string; artist: string; url: string; license: string; credit: string; source: string }
const creditList = () => JSON.parse(document.getElementById("recording-credits")?.textContent || "{}") as Record<string, Credit>;
/** The radio that is on screen, so it can show the song that came on by itself. */
let dial: (() => void) | null = null; export const radioMoved = () => dial?.();
/** A station, and a song on it. Nothing in a build without songs. */
function radio(s: Settings, tune: (id: string) => void) {
  if (!SONGS.length) return null;
  const [mix, about] = scoreOf(creditList()).length ? ["Game mix", "Follows the ride"] : ["Off", "Pick a station"];
  const station = el("output", {}), song = el("output", {}), key = (id: string, text: string, label: string, to: () => string) => el("button", { type: "button", id, "aria-label": label, click: () => tune(to()) }, text);
  const songs = el("div", { class: "song" }, key("song-back", "‹", "Song before", () => skip(s.radio, -1)), song, key("song-next", "›", "Next song", () => skip(s.radio, 1)));
  dial = () => { const now = songOf(s.radio); station.textContent = now?.station ?? mix; song.textContent = song.title = now ? `${now.title}, ${now.artist}` : about; songs.classList.toggle("mix", !now); }; dial();
  return el("div", { class: "radio", role: "group", "aria-label": "Radio" }, el("span", {}, "Radio"), el("div", {}, key("station-back", "‹", "Station before", () => turn(s.radio, -1)), station, key("station-next", "›", "Next station", () => turn(s.radio, 1))), songs);
}
function soundCredits() {
  const list = creditList(), music = scoreOf(list).length > 0 || SONGS.length > 0;
  const box = el("details", {}, el("summary", {}, music ? "Music and recording credits" : "Recording credits"));
  box.addEventListener("toggle", () => {
    if (box.childElementCount > 1) return;
    box.append(el("p", {}, "Recordings were trimmed, levelled, looped or converted to MP3." + (music ? " Music by Epidemic Sound artists." : "")));
    const seen = new Set<string>();
    const link = (url: string, text: string) => el("a", { href: url, target: "_blank", rel: "noopener", style: "color:inherit;overflow-wrap:anywhere" }, text);
    for (const c of Object.values(list)) {
      if (seen.has(c.source)) continue;
      seen.add(c.source);
      box.append(el("p", {}, link(c.url, c.title), " by " + c.artist + " · ", link(c.license, c.credit)));
    }
    box.append(el("p", {}, "The voices and the rainbow horses were made with ElevenLabs."), SONGS.length ? el("p", {}, "On the radio") : "", ...SONGS.map(s => el("p", {}, link(`https://www.epidemicsound.com/music/search/?term=${encodeURIComponent(`${s.title} ${s.artist}`)}`, s.title), ` by ${s.artist} · Epidemic Sound`)));
  });
  return box;
}
function fullscreenControl(d: Device) {
  if (!d.coarse) return null;
  const button = el("button", { type: "button", id: "fullscreen", click: () => { void toggleFullscreen().then(ok => { if (!ok) show(true); }); } }), note = el("p", { role: "status" }), box = el("div", { class: "fullscreen" }, button, note);
  const show = (refused: boolean) => {
    const mode = screenMode();
    box.hidden = mode === "installed"; button.hidden = mode === "show-steps"; button.textContent = mode === "exit" ? "Exit fullscreen" : "Play fullscreen";
    note.textContent = mode === "show-steps" ? `To play fullscreen, ${installSteps()}` : refused && mode === "enter" ? `Fullscreen did not open. Tap again, or ${installSteps()}` : ""; note.hidden = !note.textContent;
  };
  setScreenListener(show); show(false); return box;
}
export type Page = "play" | "course" | "start" | "route" | "modes" | "prix" | "setup" | "logbook" | "settings";
const BACK: Record<Exclude<Page, "play">, [Page, string]> = {
  course: ["play", "choose-course"], start: ["play", "choose-start"], route: ["play", "choose-route"],
  modes: ["play", "more-modes"], prix: ["modes", "go-prix"], setup: ["play", "race-setup"],
  logbook: ["play", "lobby-logbook"], settings: ["play", "lobby-settings"],
};
export function menu(s: Settings, a: MenuActions, page: Page = "play"): HTMLElement {
  const root = el("main", { class: "menu home" });
  const howTo = el("summary", {}, "How to play"), how = el("details", { id: "how" }), audio = el("details", { id: "audio-options" }, el("summary", {}, "Sound and music"), ...volumeControls(s, a.volume)), credits = soundCredits(), map = mapPreview(a, "lobby-map");
  const open = (to: Page, focus = `lobby-${to}`) => { if (page === "prix") a.prix?.leave(); page = to; if (to === "prix") a.prix?.open(); a.click(); draw(); root.scrollTop = 0; if (focus) document.getElementById(focus)?.focus({ preventScroll: true }); };
  const done = () => { a.changed(); a.click(); draw(); }, set = (f: (v: string) => void) => (v: string) => { f(v); done(); };
  const tab = (to: Page, text: string) => el("button", { id: `lobby-${to}`, ...(page === to || (to === "play" && page !== "settings" && page !== "logbook") ? { "aria-current": "page" } : {}), click: () => open(to) }, text, to === "logbook" ? el("small", {}, "Wildlife") : null);
  const part = (title: string, ...kids: (HTMLElement | null)[]) => el("section", { class: "opts" }, el("h3", {}, title), ...kids), note = (text: string) => el("p", { class: "note" }, text);
  const under = (title: string, ...kids: (HTMLElement | null)[]) => [el("div", { class: "page-head" },
    el("button", { class: "back", id: "lobby-back", click: () => { if (page !== "play") open(...BACK[page]); } }, page === "course" || page === "start" || page === "route" ? "Done" : "Back"), el("h2", {}, title), map), ...kids];
  const go = (m: Mode, text: string, where = startsAt(m, s.track) === s.track ? "" : levelOf(startsAt(m, s.track)).name) =>
    el("button", { id: `go-${m}`, class: m === "ride" || m === "race" ? "main" : "", click: () => a.play(m) },
      el("span", {}, text), where ? el("small", {}, where) : null);
  const door = (to: Page, id: string, text: string, detail = "", focus = "lobby-back") =>
    el("button", { id, class: "lobby-door", click: () => open(to, focus) },
      el("span", {}, text), detail ? el("small", {}, detail) : null);
  const play = () => {
    const real = s.track === "real", laps = real ? (s.route === "circuit" ? "1 lap" : "Point to point") : `${s.laps} ${s.laps === 1 ? "lap" : "laps"}`;
    const start = STOPS[s.realStart ?? "cabin"].name;
    return [
      el("div", { class: "course-card" }, door("course", "choose-course", "Change course", levelOf(s.track).name), map),
      el("div", { class: "play-starts" },
        go("ride", "Free ride", real ? start : undefined), go("race", "Race", real ? ROUTES[s.route] : ""),
        real ? door("start", "choose-start", "Change start") : null, real ? door("route", "choose-route", "Change race route") : null),
      el("div", { class: "play-options" },
        el("button", { id: "go-quick", title: "One lap of Lake Launch. Score 1,000 by checkpoint 3.", click: () => a.play("quick") }, el("span", {}, "Quick Play"), el("small", {}, "Lake Launch")),
        door("setup", "race-setup", "Race setup", `${laps} · ${s.rivals || "No"} rivals`),
        door("modes", "more-modes", "More modes", phone(a.device()) ? "Ski · Grand Prix" : s.players === 2 ? "Split screen · 2P" : "Split screen · PvP")),
    ];
  };
  const modes = () => {
    const ringed = startsAt("rings", s.track), small = phone(a.device());
    return under("More modes",
      small ? null : choose("Riders", "players", [["Solo", 1], ["Split screen", 2]], s.players, set(v => (s.players = v === "2" ? 2 : 1))),
      el("div", { class: "go" },
        a.prix ? door("prix", "go-prix", "Grand Prix", a.prix.label(), "prix-start") : null,
        go("rings", "Ring race", ringed === s.track ? "" : `${levelOf(ringed).name} · ${speedName(fastRace(s, ringed))}`),
        go("ski", "Ski park"), go("school", "Ride school"), go("cabin", "Visit the cabin"),
        small ? null : go("pvp", "PvP", `Two riders · ${levelOf("quay").name}`)));
  };
  const course = () => under("Courses", choose("Course", "track", MAPS.map(l => [l.name, l.id]), s.track, v => { a.track(v); draw(); }));
  const start = () => under("Free ride start", choose("Start", "start", STARTS.map(k => [STOPS[k].name, k]), s.realStart ?? "cabin", set(v => { s.realStart = v as RealStart; })));
  const route = () => under("Race route", choose("Route", "route", (Object.keys(ROUTES) as Route[]).map(k => [ROUTES[k], k]), s.route, set(v => { s.route = v as Route; a.track("real"); })));
  const rules = () => {
    const { name, sky, fast: speed } = levelOf(s.track), stunt = isStunt(s.track);
    const designed = !!speed, own = s.speed[s.track];
    const fast = el("div", { class: "fast" }, el("input", { type: "checkbox", id: "fast", "aria-describedby": "fast-hint", checked: fastRace(s), disabled: s.horses, change: e => { const on = (e.target as HTMLInputElement).checked; if (on === designed) delete s.speed[s.track]; else s.speed[s.track] = on; done(); } }),
      el("label", { for: "fast" }, "500 mph races"), el("small", { id: "fast-hint" }, `Designed for ${speedName(designed)}${s.horses ? ". Choose Snowmobiles in Race setup to change it." : own === undefined ? "" : ` · you chose ${speedName(own)}`}`));
    return under("Race setup", fast,
      part("Ride", choose("You ride", "horses", [["Snowmobiles", 0], ["Rainbow horses", 1]], s.horses ? 1 : 0, set(v => (s.horses = v === "1"))),
        stunt || s.horses ? note((stunt ? `${name} always uses snowmobiles. ` : "") + (s.horses ? "While Rainbow horses is chosen, 500 mph races stay off." : "")) : null, ...riderAssistToggles(s, done)),
      part("Race", s.track === "real" ? note("This race runs once from start to finish, so there are no laps to set.") : choose("Laps", "laps", [["1", 1], ["2", 2], ["3", 3], ["5", 5]], s.laps, set(v => (s.laps = +v))),
        choose("Rivals", "rivals", [["None", 0], ["3", 3], ["5", 5], ["6", 6]], s.rivals, set(v => (s.rivals = +v))), choose("Rivals ride", "level", TIERS.map((t): [string, number] => [t.name, t.id]), s.level, set(v => (s.level = +v)))),
      part("Snow and sky", choose("Weather", "weather", (Object.keys(WEATHER) as Weather[]).map((k): [string, string] => [WEATHER[k], k]), s.weather, set(v => (s.weather = v as Weather))), choose("Sky", "night", [[sky, 0], ["Northern lights", 1]], s.night ? 1 : 0, set(v => (s.night = v === "1"))),
        pickBoom(s, done), note(stunt ? `Snowballs do not explode on ${name}.` : `Exploding snowballs are set for ${name} only.`)));
  };
  const settings = () => {
    how.replaceChildren(howTo, helpTable(a.kinds()),
      el("p", {}, "Menu · Change course, then choose Free ride or Race. Open More modes for Grand Prix, Ski park and Ride school. Use Back, Escape or Circle (B on Xbox) to go back a page."),
      el("p", {}, "Map · Drag to pan, pinch or scroll to zoom. Find me returns to your rider. Fit shows the whole course. Open Map key for trail types and Journals for your inventory and logbook. Escape or Circle takes you back one step."),
      el("p", {}, "Wildlife · Open Logbook, then Wildlife for birds, fish and mammals. In split screen, open your own map and select Wildlife. You can both fish the same hole."),
      el("p", {}, "Whole Valley Realistic · Use Change start to pick the cabin, Sand Mountain or SLO Outpost. Open Map and pick a destination under Guide to. At SLO, get off and walk in for the store on the left or the restaurant on the right. Orange race lines, gray roads, teal game trails and purple lifts show the way. Brown lines mark forest roads, red dashes mark paths and blue bands mark winter routes. Dotted gray tracks are restricted. Tap or point at a line to identify it. With a controller, zoom in and move the right stick over a trail. The teal summit climbs and ski resort are game additions. © OpenStreetMap contributors and Overture Maps Buildings (ODbL 1.0), USFS and Colorado Parks and Wildlife. For play only."),
      el("p", {}, "Your pin · In a Free ride, open Map and choose Place pin. Tap the spot, or move the ring to it with the arrow keys or the right stick and choose Pin here. The pink Pin sign then shows the way and how far it is, on the ground and in the air. Select the pink distance button to find your pin again. Choose Move pin to change it or Clear pin to remove it."),
      el("p", {}, "500 mph races · Each map is designed for 500 mph or Standard, and Race setup shows which. The 500 mph box changes it for that course only. In a 500 mph Race or Ring race every snowmobile can reach 500 mph, rivals too. You need no tune and pay no points. The speed builds while you hold the gas on a long, clear stretch, so brake early for the bends. These races have their own best times and leaderboards."),
      el("p", {}, "Power-ups · Ride through one in a race to take it. The white snowball with the red pin gives you three exploding snowballs, thrown as usual, for about 20 seconds. The s'more fills the boost bar and makes your next boost last longer. The golden helmet protects you for 7 seconds, and its glow pulses when it is about to run out. What you hold shows by your speed. Each rider can take one from every row, once a lap."),
      el("p", {}, "Steer assist · In a race on the ground it turns you back in when you are about to leave the trail. A small arrow by your speed shows when. Gas, brake, boost and drift stay yours."),
      el("p", {}, "Skis · Push off, then let the slope carry you. Carve with gentle steering, tuck for speed and brake to skid. Hold Look and push forward or back for a nose or tail press."),
      el("p", {}, "In the air · Tap a direction to spin or flip. Hold for extra turns or press Jump again during a spin to tilt off-axis. Tuck grabs a ski. Look does a shifty. Release before landing. Land forward or switch, then vary your tricks within five seconds to build a combo."),
      el("p", {}, (s.horses ? asHorse : String)("Boost burns the bar. When it is empty, press boost again for overdrive: faster still, but hold it too long and the engine blows your sled to bricks. Deep snow cools it, ice does not. A snowball slows whoever it hits; deep snow packs new ones quickest. In a race the lit yellow gate is the checkpoint you have to pass next, and Tom Collins brings you back when you go too far off the trail. Drifts, tricks, close calls with trees and riding in a rival's wake fill the bar. Land a big jump badly and the snow buries you: press the use button again and again to dig out, while Tom Collins pulls on the rope. In a blizzard follow the lit ropes, blue on your left and amber on your right. The red groomer keeps to the right edge of the trail.")));
    return under("Settings", fullscreenControl(a.device()),
      part("Controls", ...pickControls(s, a, done), ...pickSplit(s, done), phone(a.device()) ? null : note(s.players === 2 ? "Each rider keeps their own controls when you swap places." : "Choose Split screen under Play, More modes to set up a second rider.")),
      part("Sound", radio(s, a.radio), audio), part("Help", how, credits));
  };
  const pages: Record<Page, () => (HTMLElement | null)[]> = {
    play, course, start, route, modes, prix: () => under("Grand Prix", ...(a.prix?.page(draw) ?? [])),
    setup: rules, logbook: () => under("Logbook", a.journals()), settings,
  };
  const draw = () => {
    if (phone(a.device())) s.players = 1;
    const now = document.activeElement, held = now instanceof HTMLElement && root.contains(now) ? now : null;
    root.dataset.track = s.track;
    root.dataset.page = page;
    root.replaceChildren(el("header", {}, el("h1", {}, "Cabin Racer"), el("nav", { "aria-label": "Menu" }, tab("play", "Play"), el("button", { id: "rider0", click: () => a.rider(0) }, "Riders"), tab("logbook", "Logbook"), tab("settings", "Settings"))),
      ...pages[page]().filter(e => e !== null));
    if (held) ((held.id && document.getElementById(held.id)) || held).focus();
  };
  if (page === "prix") a.prix?.open();
  draw();
  root.addEventListener("refresh", draw);
  root.addEventListener("toggle", e => { const d = e.target as HTMLDetailsElement; if (d.open) d.scrollIntoView({ block: "nearest" }); }, true);
  refresh = () => { if (root.isConnected) draw(); }; return root;
}

export type Tab = "rider" | "sled";
export interface Garage { /** How to earn it; null when it is open. */ lock(sled: SledId): string | null; /** Shows a locked sled on the plate; null shows the rider's own. */ preview(sled: SledId | null): void; initial?: SledId }
export interface BuildActions { garage?: Garage; /** What the button that picks things is called on the controller. */ press: string; changed(): void; tab(t: Tab): void; click(): void; done(): void; back(): void; /** After every letter of the name. */ typed?(): void; /** What the two ways out are called. With `leave` null the first button is both. */ ready?: string; leave?: string | null }
/** Name, body, clothes, sled and colours of one rider. Changes `r` as you click; whoever opened it decides what to keep. With `id`, which goes before every id and radio name, it is one of two on the page and leaves the heading to its pane. `open` is every sled this rider may pick. */
export function builder(r: Rider, i: number, two: boolean, a: BuildActions, horses = false, id = "", open: readonly SledId[] = STOCK_SLEDS): HTMLElement {
  /** The locked sled on show. It never goes into `r`. */
  let peek: SledId | null = null; const look = (s: SledId | null) => { if (peek !== s) a.garage?.preview(s); peek = s; };
  let tab: Tab = a.garage?.initial ? "sled" : "rider", part: Part = "coat", paint: "hull" | "trim" = "hull";
  const root = el("form", { class: "menu build", submit: e => { e.preventDefault(); a.click(); a.done(); } }), names = <K extends string>(o: Record<K, string>) => (Object.keys(o) as K[]).map((k): [string, string] => [o[k], k]);
  const draw = (down = root.querySelector(".opts")?.scrollTop ?? 0) => {
    const held = document.activeElement, active = root.contains(held) ? held?.id : "", top = root.scrollTop, l = r.look, seen = parts(l), changed = () => { a.changed(); a.click(); draw(); }; if (!seen.some(p => p[1] === part)) part = "coat";
    // Every option comes straight from the table it is drawn from, so the value is one of its keys.
    const row = <K extends "figure" | "hat" | "face" | "outfit" | "extra">(label: string, k: K, from: Record<string, string>) => choose(label, id + k, names(from), l[k], v => { l[k] = v as (typeof l)[K]; changed(); });
    const colors = (list: [string, number][], now: number, put: (c: number) => void) => el("div", { class: "swatches", role: "group", "aria-label": "Colour" }, ...list.map(([n, c]) => el("button", { type: "button", id: `${id}c-${c}`, title: n, "aria-label": n, "aria-pressed": String(now === c), style: `--c:${css(c)}`, click: () => { put(c); changed(); } })), el("label", { class: "own", title: "Any colour" }, "Any", el("input", { type: "color", id: id + "own", value: css(now), "aria-label": "Any colour", input: e => { put(parseInt((e.target as HTMLInputElement).value.slice(1), 16)); a.changed(); }, change: () => draw() })));
    const page = (t: Tab, text: string) => el("button", { type: "button", id: `${id}tab-${t}`, "aria-pressed": String(tab === t), click: () => { tab = t; look(null); a.tab(t); a.click(); draw(0); } }, text), bear = l.figure === "bear", own = open.includes(r.sled) ? r.sled : starter(r.sled), shown = peek ?? own, now = SLEDS[shown], all = a.garage && !horses ? (Object.keys(SLEDS) as SledId[]) : open;
    root.replaceChildren(
      ...(id ? [] : [el("header", {}, el("h1", {}, two ? `Rider ${i + 1}` : "Your rider"))]),
      el("label", { class: "name" }, "Name", el("input", { id: id + "name", type: "text", maxlength: LONGEST_NAME, value: r.name, placeholder: `Player ${i + 1}`, autocomplete: "off", spellcheck: "false", input: e => { r.name = (e.target as HTMLInputElement).value; a.typed?.(); } }),
        browserTag ? el("small", { class: "public-name" }, id ? "Shown on leaderboards." : "Other riders see this name on the leaderboards.") : null,
        el("small", { class: "hint" }, ...rich("pad", id ? `${a.press} Type` : `Press ${a.press} to type`))),
      el("div", { class: "tabs" }, page("rider", "Rider"), page("sled", horses ? "Horse" : "Sled")),
      ...(tab === "rider" ? [el("div", { class: "opts" }, row("Figure", "figure", FIGURES), bear ? null : row("Hat or hair", "hat", HATS), faceless(l) ? null : row("Face", "face", FACES), row("Outfit", "outfit", OUTFITS), row("Extra", "extra", EXTRAS), choose("Colour of", id + "part", seen, part, v => { part = seen.find(p => p[1] === v)?.[1] ?? "coat"; a.click(); draw(); }), colors(swatches(part), l[part], c => { l[part] = c; }))]
        : [el("div", { class: "opts" }, choose(horses ? "Horse" : "Sled", id + "sled", all.map(s => [open.includes(s) ? s : `${s} · Locked`, s]), shown, v => { const s = v as SledId; if (open.includes(s)) { look(null); r.sled = s; changed(); } else { look(s); a.click(); draw(); } }), el("p", { class: "note" }, horses ? HORSES[starter(own)] : now.note), peek ? el("p", { class: "note locked", role: "status" }, `${a.garage?.lock(peek) ?? ""} You still ride the ${own}.`) : isPrize(own) ? el("p", { class: "note" }, `PvP and Rainbow horses use the ${starter(own)} instead.`) : null, el("dl", { class: "traits" }, ...(Object.keys(TRAITS) as (keyof typeof TRAITS)[]).map(t => { const p = percent(shown, t, horses); return el("div", {}, el("dt", {}, TRAITS[t]), el("dd", { class: p > 0 ? "up" : p < 0 ? "down" : "" }, p ? `${p > 0 ? "+" : "−"}${Math.abs(p)}%` : "stock")); })), choose("Colour of", id + "paint", [["Body", "hull"], ["Trim", "trim"]], paint, v => { paint = v === "trim" ? "trim" : "hull"; a.click(); draw(); }), colors(SWATCHES, r[paint], c => { r[paint] = c; }))]),
      el("div", { class: "row" }, el("button", { class: a.leave === null ? "main back" : "main", id: id + "ready" }, a.ready ?? "Ready"), el("button", { type: "button", id: id + "surprise", click: () => { look(null); surprise(r, Math.random, open); changed(); } }, "Surprise me"), a.leave === null ? null : el("button", { type: "button", id: id + "back", class: "back", click: a.back }, a.leave ?? "Back")));
    root.scrollTop = top; const list = root.querySelector(".opts"); if (list) list.scrollTop = down; if (active) document.getElementById(active)?.focus();
  };
  if (a.garage?.initial) { a.tab("sled"); if (!open.includes(a.garage.initial)) look(a.garage.initial); }
  draw(); return root;
}
/** A keyboard on the screen, for whoever holds a controller. It types into `to`; Done or Circle closes it. One of two on the page has an `id` of its own and leaves the page's focus alone. */
export function board(to: HTMLInputElement, click: () => void, id = ""): HTMLElement {
  let up = false; const shown = el("output", { "aria-live": "polite" }), letters: [HTMLElement, string][] = [];
  const show = () => { shown.textContent = to.value || " "; shown.classList.toggle("full", to.value.length >= to.maxLength); for (const [b, k] of letters) b.textContent = up ? k.toUpperCase() : k; shift.setAttribute("aria-pressed", String(up)); };
  const put = (v: string) => { to.value = v.slice(0, to.maxLength); to.dispatchEvent(new Event("input", { bubbles: true })); up = !to.value || /[ -]$/.test(to.value); click(); show(); };
  const key = (text: string, act: () => void, more: Props = {}) => el("button", { type: "button", click: act, ...more }, text), shift = key("Shift", () => { up = !up; click(); show(); }, { class: "wide" });
  const row = (keys: string, ...rest: HTMLElement[]) => el("div", {}, ...[...keys].map(k => { const b = key(k, () => put(to.value + (up ? k.toUpperCase() : k))); letters.push([b, k]); return b; }), ...rest);
  const root = el("div", { class: "sheet board", id: id + "board", role: "dialog", "aria-label": "Type your name" }, shown, row("1234567890"), row("qwertyuiop"), row("asdfghjkl'"), row("zxcvbnm-", shift), el("div", {}, key("Delete", () => put(to.value.slice(0, -1)), { class: "wide", "data-pad": "2" }), key("Space", () => put(to.value + " "), { class: "wide", "data-pad": "3" }), key("Done", () => { root.remove(); click(); if (!id) to.focus(); }, { class: "wide main back" })));
  up = !to.value; show(); return root;
}
/** Tom steps up with something to say and a few ways to answer. */
export function tomCard(title: string, text: string, answers: [string, () => void][]) { return el("div", { class: "sheet card" }, el("i", { class: "tom" }), el("div", {}, el("h2", {}, title), el("p", {}, text)), el("div", { class: "row" }, ...answers.map(([t, act], i) => el("button", { ...(i ? (i === answers.length - 1 ? { class: "back" } : {}) : { class: "main", id: "yes" }), click: act }, t)))); }
/** The goal and the six awards, a column for each rider. Riders are numbered, because two can have the same name. */
export function awardTable(riders: { name: string; run: Run; done: number; before: number }[]) {
  const two = riders.length > 1, row = (title: string, stats: string[], winners: number[]) => el("tr", {}, el("th", { scope: "row" }, title), ...stats.map((t, i) => el("td", winners.includes(i) ? { class: "won" } : {}, winners.includes(i) ? `★ ${t}` : t)));
  return el("table", { class: "awards" }, el("thead", {}, el("tr", {}, el("th", {}, "Awards"), ...riders.map((r, i) => el("th", { scope: "col" }, two ? `P${i + 1} ${r.name}` : r.name)))), el("tbody", {},
    row(`Goal: ${goalName(riders[0].run.goal)}`, riders.map(r => goalStat(r.run.goal, r.before)), riders.flatMap((r, i) => (r.run.goal.won ? [i] : []))),
    ...awards(riders).map(a => row(a.title, a.stats, two ? a.winners : []))));
}
export function results(rows: { name: string; time: number; best: number; points: number; human: boolean; /** Rings flown past, in a ring race. */ missed?: number; checkpoints?: number }[], record: string, words: string[], again: () => void, back: () => void, extra: HTMLElement | null = null) { return el("div", { class: extra ? "sheet honours" : "sheet" }, el("h2", {}, `${rows[0]?.name} takes it`), el("div", { class: "word" }, el("i", { class: "tom" }), el("div", {}, ...words.map(t => el("p", {}, t)))), record ? el("p", { class: "gold" }, record) : null, el("table", {}, el("thead", {}, el("tr", {}, ...["", "Rider", "Time", "Points", rows[0]?.checkpoints !== undefined ? "Gates" : rows[0]?.missed === undefined ? "Best lap" : "Rings missed"].map(t => el("th", {}, t)))), el("tbody", {}, ...rows.map((r, i) => el("tr", { class: r.human ? "you" : "" }, el("td", {}, r.human && !r.time ? "–" : String(i + 1)), el("td", {}, r.name), el("td", {}, r.time ? clock(r.time) : r.human ? "DNF" : r.missed === undefined ? "On the trail" : "In the air"), el("td", {}, String(r.points)), el("td", {}, r.checkpoints !== undefined ? String(r.checkpoints) : r.missed !== undefined ? String(r.missed) : r.best ? clock(r.best) : "–"))))), extra, el("div", { class: "row" }, el("button", { class: "main", id: "again", click: again }, "Race again"), el("button", { class: "back", click: back }, "Menu"))); }
export function pauseSheet(s: Settings, a: { chart(from: HTMLElement): void; journals(): HTMLElement; map: HTMLElement; resume(): void; restart: (() => void) | null; end: (() => void) | null; menu(): void; volume(): void; radio(id: string): void; kinds(): Scheme[]; device(): Device; changed(): void; duelXbox?: (player: number) => boolean; /** The map being ridden, when the menu has another one. */ track?: Level["id"] }) {
  const two = a.duelXbox ? 2 : s.players, box = el("div", { class: "opts" }), draw = () => { const active = document.activeElement?.id; const done = () => { a.changed(); draw(); }; box.replaceChildren(...(a.duelXbox ? [helpTable(a.kinds(), FIGHT, a.duelXbox)] : [pickBoom(s, done, a.track)]), ...pickSplit(s, done, two), ...pickControls(s, a, done, two), ...(a.duelXbox ? [] : [...riderAssistToggles(s, done), helpTable(a.kinds())])); if (active) document.getElementById(active)?.focus(); }; draw(); refresh = () => { if (box.isConnected) draw(); };
  return el("div", { class: "sheet", id: "pause-screen" }, el("h2", {}, "Paused"), el("div", { class: "row" }, el("button", { class: "main back", id: "resume", click: a.resume }, a.duelXbox ? "Keep fighting" : "Keep riding"), a.restart ? el("button", { click: a.restart }, "Start over") : null, a.end ? el("button", { id: "end-race", click: a.end }, "End race") : null, el("button", { click: a.menu }, "Menu")), fullscreenControl(a.device()), a.journals(), mapPreview(a), ...volumeControls(s, a.volume), radio(s, a.radio), box);
}
export function duelSheet(rows: { name: string; kills: number }[], winner: number, again: () => void, back: () => void) {
  const order = [winner, 1 - winner];
  return el("div", { class: "sheet", id: "duel" }, el("h2", {}, `${rows[winner].name} wins`), el("table", {}, el("thead", {}, el("tr", {}, el("th", {}, "Rider"), el("th", {}, "Kills"))), el("tbody", {}, ...order.map(i => el("tr", { class: i === winner ? "you" : "" }, el("td", {}, rows[i].name), el("td", {}, String(rows[i].kills)))))), el("div", { class: "row" }, el("button", { class: "main", id: "again", click: again }, "Rematch"), el("button", { class: "back", click: back }, "Menu")));
}
/** A slip of paper with the name of the song that just came on. */
export function nowPlaying(id: string): HTMLElement { const s = songOf(id); return el("div", { class: "tune", role: "status" }, el("b", {}, s?.title ?? "No songs found"), s?.artist ?? "The radio folder is missing"); }
