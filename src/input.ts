import { clamp } from "./util";
import type { Input } from "./sim";
import type { Touch } from "./touch";
import { Cursor, cycleTabFocus, nearest, press as click, canMoveFocus, slide, targets } from "./cursor";
/** One player's intent this frame. `use` and `reset` are not part of the physics. */
export interface Hands extends Input { reeling: boolean; use: boolean; reset: boolean; toss: boolean; look: boolean; /** The left stick pushed forward (1) or pulled back (-1), for walking. */ ahead: number; /** The binoculars are held up (L2). */ glass: boolean; /** The right stick: looking around, or aiming the binoculars. Right and up are above 0. */ aimX: number; aimY: number; /** The button that takes off when it is pressed three times: Circle, or the drift key. */ wing: boolean; fire: boolean; missile: boolean; scope: boolean }
/** The three ways to play. "pad" is laid out for a PS5 controller; other standard controllers have the same places under other names. */
export type Scheme = "keys" | "pad" | "touch";
/** What each player picked in the settings; null picks by itself. */
export type Choice = [Scheme | null, Scheme | null];
/** What this device has. `coarse`: a finger is the main pointer, as on a phone. `touch`: there is a touchscreen at all. */
export interface Device { pads: number; coarse: boolean; touch: boolean }
/** The controls everybody really gets. A pick counts only if the device has it. With one controller and two players it goes to player 2 unless somebody asked for it. */
export function schemes(players: number, want: Choice, d: Device): Scheme[] {
  const auto = d.pads ? "pad" : d.coarse ? "touch" : "keys", w = want[0];
  if (players === 1) return [!w ? auto : w === "pad" ? (d.pads ? "pad" : d.coarse ? "touch" : "keys") : w === "touch" && !d.touch ? "keys" : w];
  const out: Scheme[] = ["keys", "keys"]; let left = d.pads; for (const i of [0, 1]) if (want[i] === "pad" && left > 0) { out[i] = "pad"; left--; } for (const i of [1, 0]) if (want[i] !== "keys" && out[i] === "keys" && left > 0) { out[i] = "pad"; left--; } return out;
}
const KEYS = [
  { power: ["KeyX"], airBrake: ["KeyZ"], up: ["KeyW"], down: ["KeyS"], left: ["KeyA"], right: ["KeyD"], boost: ["ShiftLeft", "KeyC"], drift: ["Space"], toss: ["KeyF"], use: ["KeyE"], reset: ["KeyR"], look: ["KeyQ"], fire: ["KeyV"], missile: ["KeyG"] },
  { power: ["KeyJ"], airBrake: ["KeyH"], up: ["ArrowUp"], down: ["ArrowDown"], left: ["ArrowLeft"], right: ["ArrowRight"], boost: ["ShiftRight", "KeyL"], drift: ["Enter", "Slash"], toss: ["KeyK"], use: ["Period"], reset: ["Backspace"], look: ["Comma"], fire: ["KeyO"], missile: ["KeyP"] },
] as const;
type Keys = Partial<Record<keyof (typeof KEYS)[number] | "aimUp" | "aimDown" | "aimLeft" | "aimRight", readonly string[]>>;
const DUEL: readonly Keys[] = [
  { ...KEYS[0], aimUp: ["KeyT"], aimDown: ["KeyG"], aimLeft: ["KeyF"], aimRight: ["KeyH"] },
  { ...KEYS[1], airBrake: ["KeyN"], boost: ["ShiftRight", "Semicolon"], aimUp: ["KeyI"], aimDown: ["KeyK"], aimLeft: ["KeyJ"], aimRight: ["KeyL"] },
];
/** The weapon in use this frame: the rifle counts on foot only, the guns and missiles on a sled or in the air only. */
export type Weapon = "rifle" | "mounts";
const RIFLE: readonly Keys[] = [
  { ...KEYS[0], aimUp: ["KeyY"], aimDown: ["KeyB"], aimLeft: ["KeyT"], aimRight: ["KeyU"] },
  { ...KEYS[1], boost: ["ShiftRight", "Semicolon"], toss: ["BracketLeft"], aimUp: ["KeyI"], aimDown: ["KeyK"], aimLeft: ["KeyJ"], aimRight: ["KeyL"] },
];
const GRIPPED: readonly string[] = [...DUEL, ...RIFLE].flatMap(k => [k.fire, k.missile, k.look, k.aimUp, k.aimDown, k.aimLeft, k.aimRight].flatMap(c => c ?? []));
/** One row per action: left keys, right keys, PS5 controller, touchscreen. What stands in [brackets] is drawn as the button itself; [L] and [R] on the controller are its sticks. */
export const HELP: [string, string, string, string, string][] = [["Go, brake, steer", "[W] [S] [A] [D]", "[↑] [↓] [←] [→]", "[R2] [L2] [L] left stick", "Go, Brake, left thumb"], ["Boost", "[Left Shift] or [C]", "[Right Shift] or [L]", "[Cross]", "Boost"], ["Wheelie on a moving snowmobile", "[Left Shift] or [C] three times", "[Right Shift] or [L] three times", "[Cross] three times", "Tap Boost three times"], ["Drift, tricks in the air", "[Space]", "[Enter] or [/]", "[Circle] or [R1]", "Drift"], ["Take off or land in free ride", "[Space] three times", "[Enter] three times", "[Circle] three times", "Tap Drift three times to fly, Trick three times to land"], ["Flying: up, down, turn", "[S] [W] [A] [D]", "[↓] [↑] [←] [→]", "[L] back, forward, sideways", "Left thumb back, forward, sideways"], ["Flying: engine, brake, boost", "[X], [Z], [Left Shift]", "[J], [H], [Right Shift]", "[R2], [L2], [Cross]", "Power, Brake, Boost"], ["Flying: barrel roll, loop", "[Space] with [A] or [D], [W] or [S]", "[Enter] with [←] or [→], [↑] or [↓]", "[Circle] with [L] sideways, up or down", "Trick with left thumb"], ["Throw a snowball", "[F]", "[K]", "[Square] or [L1]", "Throw"], ["On foot: walk", "[W] [S] [A] [D]", "[↑] [↓] [←] [→]", "[L] left stick", "Go, Back, left thumb"], ["On foot: jump", "[Space]", "[Enter] or [/]", "[Cross]", "Jump"], ["On foot: run, tuck on skis", "[Left Shift] or [C]", "[Right Shift] or [L]", "[Circle]", "Run"], ["On foot: skis on or off", "[F]", "[K]", "[Square] or [L1]", "Skis"], ["Rifle on foot: fire", "[V]", "[O]", "[R2] or [R1]", "Fire"], ["Rifle on foot: scope", "Hold [Q]", "Hold [Comma (,)]", "Hold [L2]", "Tap Scope"], ["Rifle on foot: aim", "[Y] [B] [T] [U]", "[I] [K] [J] [L]", "[R] right stick", "Left thumb"], ["Rifle on foot: skis on or off", "[F]", "[Left bracket]", "[L1]", "–"], ["Rifle on foot: call your sled", "[R]", "[Backspace]", "[Square]", "Call sled"], ["Armed sled, also flying: guns", "[V]", "[O]", "[R1]", "Guns"], ["Armed sled, also flying: missile", "[G]", "[P]", "[L1]", "Missile"], ["Armed sled: call for a tow", "[R]", "[Backspace]", "Hold [Square], standing still", "Yellow button"], ["Look around, on foot also where you walk", "–", "–", "[R] right stick", "–"], ["Look back, throw behind", "[Q]", "[Comma (,)]", "[R3], press the stick", "–"], ["On foot: binoculars", "[Q]", "[Comma (,)]", "Hold [L2], or [R3]", "Look"], ["Get off, ride, talk, saw, dig", "[E]", "[Period (.)]", "[Triangle]", "Yellow button"], ["Call Tom Collins for a tow, or for your sled", "[R]", "[Backspace]", "[R1] + [R2], standing still", "Yellow button"], ["The whole map", "[M]", "[Quote (')]", "[Touchpad], [PS] or [Create] on PS5, [View] on Xbox", "Tap Map, then Close"], ["Pause", "[Esc]", "[Esc]", "[Options]", "Pause"]];
export const FIGHT: typeof HELP = [
  ["On foot: fire the rifle", "[V]", "[O]", "[R2], also [R1]", ""],
  ["On foot: scope, hold", "[Q]", "[Comma (,)]", "[L2]", ""],
  ["On foot: aim, also in the scope", "[T] [G] [F] [H]", "[I] [K] [J] [L]", "[R] right stick", ""],
  ["On foot: move, also in the scope", "[W] [S] [A] [D]", "[↑] [↓] [←] [→]", "[L] left stick or d-pad", ""],
  ["On foot: jump", "[Space]", "[Enter] or [/]", "[Cross]", ""],
  ["On foot: run", "[Left Shift] or [C]", "[Right Shift] or [;]", "[Circle]", ""],
  ["Get off, get on", "[E]", "[Period (.)]", "[Triangle]", ""],
  ["On foot: bring your sled to you", "[R]", "[Backspace]", "[Square]", ""],
  ["Sled and air: guns", "[V]", "[O]", "[R1]", ""],
  ["Sled and air: missile", "[G]", "[P]", "[L1]", ""],
  ["Sled: go, brake, steer", "[W] [S] [A] [D]", "[↑] [↓] [←] [→]", "[R2] [L2] [L] left stick", ""],
  ["Sled: boost", "[Left Shift] or [C]", "[Right Shift] or [;]", "[Cross]", ""],
  ["Sled: drift, three times to fly or land", "[Space]", "[Enter] or [/]", "[Circle]", ""],
  ...HELP.filter(r => r[0].startsWith("Flying")).map(([what, left, right, pad, touch]): (typeof HELP)[number] => [what, left, right.replace("[H]", "[N]"), pad, touch]),
];
const LETTERS: Record<string, string> = { R2: "RT", L2: "LT", R1: "RB", L1: "LB", R3: "RS", Square: "X", Triangle: "Y", Circle: "B", Cross: "A" };
export const lettered = (text: string) => text.replace(/\[(\w+)\]/g, (all, k: string) => LETTERS[k] ? `[${LETTERS[k]}]` : all);
/** Both directions of a stick together, so that it feels the same all the way round: a loose stick is nothing, everything comes a little before the rim, and in between small moves stay small. */
export function round(x: number, y: number, curve: number): [number, number] { const m = Math.hypot(x, y); if (m < 0.14) return [0, 0]; const k = Math.min(1, (m - 0.14) / 0.8) ** curve / m; return [x * k, y * k]; }
const WEAPONS: readonly string[] = KEYS.flatMap(k => [...k.fire, ...k.missile]);
export const xbox = (p?: Gamepad) => !!p && /xbox|xinput|045e/i.test(p.id);
const halves = (sets: readonly Keys[]) => new Map(sets.flatMap((k, i) => Object.values(k).flat().map((c): [string, number] => [c, i])));
const HALF = new Map([...halves(KEYS), ...halves(RIFLE)]), DUEL_HALF = halves(DUEL);
const NAV = new Map([["KeyE", 0], ["Space", 1], ["KeyW", 12], ["KeyS", 13], ["KeyA", 14], ["KeyD", 15], ["Period", 0], ["Enter", 0], ["Slash", 1], ["ArrowUp", 12], ["ArrowDown", 13], ["ArrowLeft", 14], ["ArrowRight", 15]]);
const PAD = 64, LEFT = 32, RIGHT = 33, UP = 34, DOWN = 35, AIM = 36, MAPS = [17, 8, 16];
const grip = (p: Gamepad): number[] => {
  const [x = 0, y = 0, ax = 0, ay = 0] = p.axes, out = p.buttons.flatMap((b, i) => b.pressed || b.value > 0.15 ? [i] : []);
  if (Math.abs(x) > 0.55) out.push(x < 0 ? LEFT : RIGHT); if (Math.abs(y) > 0.55) out.push(y < 0 ? UP : DOWN); if (Math.hypot(ax, ay) >= 0.14) out.push(AIM);
  return out;
};
const busy = (p: Gamepad) => p.buttons.some((b, i) => i !== 10 && (b.pressed || b.value > 0.15)) || [0, 2].some(i => Math.hypot(p.axes[i] ?? 0, p.axes[i + 1] ?? 0) > 0.35);
type PadId = Pick<Gamepad, "index" | "id">;
const still = (): Hands => ({ throttle: 0, brake: 0, steer: 0, boost: false, drift: false, reeling: false, use: false, reset: false, toss: false, look: false, ahead: 0, glass: false, aimX: 0, aimY: 0, wing: false, fire: false, missile: false, scope: false });
export interface Pane { root: HTMLElement; stick?: (x: number, y: number, dt: number) => void; /** R2 above 0, L2 below. */ zoom?: (by: number, dt: number) => void; selected?: string }
interface Bound extends Pane { cursor: Cursor; play: boolean; hand: string; held: Set<number>; move: string; again: number }

export class Controls {
  private down = new Set<string>(); private was = [0, 1].map(() => ({ use: false, reset: false })); private steer = [0, 0]; /** How long R1 and R2 have been down together. */ private both = [0, 0]; private touchHeld = false; private sent = new Set<number>(); onMap: (player?: number) => void = () => {}; onPause: () => void = () => {}; playing = false; touch: Touch | null = null; combat = false; private locked = [false, false]; private gear: (Weapon | undefined)[] = [undefined, undefined];
  /** The settings' own array, so a change there counts at once. */ want: Choice = [null, null]; /** What everybody has now; see `plan`. */ kinds: Scheme[] = ["keys"];
  private solo?: PadId; private seats: (PadId | undefined)[] = []; private kept = false; private pick = ""; private crew = 0;
  private panes: (Bound | null)[] = [null, null]; private on = [false, false]; private muted = new Set<number>(); private dead = new Set<string>(); private taps = new Set<string>();
  private big: (Pane & { hand: string }) | null = null;
  constructor() {
    window.addEventListener("keydown", e => {
      if ((e.code === "KeyM" || e.code === "Quote") && !(e.metaKey || e.altKey || e.ctrlKey) && !(e.target instanceof HTMLInputElement && e.target.type === "text")) {
        e.preventDefault(); if (!e.repeat) this.chart(e.code === "KeyM" ? 0 : 1); return;
      }
      if (this.local(e)) return; if (e.repeat && this.dead.has(e.code)) return e.preventDefault(); this.dead.delete(e.code);
      if (e.code === "Escape" && !e.repeat) this.onPause(); if (!this.playing) return this.browse(e); if (e.repeat && WEAPONS.includes(e.code)) return; if (!(e.metaKey || e.ctrlKey || e.altKey) && this.halfOf.has(e.code)) e.preventDefault(); this.down.add(e.code); });
    window.addEventListener("keyup", e => { this.down.delete(e.code); this.dead.delete(e.code); }); window.addEventListener("blur", () => { this.down.clear(); this.dead.clear(); this.taps.clear(); }); window.addEventListener("pointerdown", () => document.body.classList.remove("padded"));
    window.addEventListener("focusin", e => { const t = this.typists(); if (t.length === 1 && this.active(t[0]) && e.target instanceof HTMLElement && e.target.matches(":focus-visible")) this.panes[t[0]]?.cursor.take(e.target); });
  }
  seat(players: 1 | 2) { this.crew = players; return this.plan(players); }
  pane(player: number, target: Pane | null): () => void {
    this.panes[player]?.cursor.hide();
    const p: Bound | null = target && { ...target, cursor: new Cursor(target.root, target.selected), play: this.playing, hand: this.hand(player), held: new Set(), move: "", again: 0 };
    this.panes[player] = p; this.active(player); this.hush(player);
    return () => { if (p && this.panes[player] === p) this.pane(player, null); };
  }
  /** The full-screen map is open, until `clear`. Every controller moves it, as in the other menus. */
  chartOpen(map: Pane) { this.big = { ...map, hand: "" }; }
  missing(player: number) { return !!this.seats[player] && !this.sitting(player); }
  private active(player: number) {
    const p = this.panes[player], on = !!p && p.play === this.playing && p.root.isConnected;
    if (on !== this.on[player]) { this.on[player] = on; this.hush(player); }
    return on;
  }
  private setup() { return !this.playing && [0, 1].some(i => this.active(i)); }
  private grips(player: number) { const p = this.padOf(player); return this.kinds.length === 1 && !player ? this.pads() : p ? [p] : []; }
  private hand(player: number) { return `${this.kinds[player]} ${this.grips(player).map(p => `${p.index} ${p.id}`)}`; }
  private typists() {
    if (this.kinds.length === 1) return [0];
    const keys = [0, 1].filter(i => this.kinds[i] === "keys"), sure = this.playing ? keys : keys.filter(i => !this.missing(i)); return sure.length ? sure : keys;
  }
  private get halfOf() { return this.combat ? DUEL_HALF : HALF; }
  private typist(code: string) { const half = this.halfOf.get(code), t = this.typists(); return half === undefined ? undefined : t.length === 1 ? t[0] : t.find(i => i === half); }
  private mute(pads: Gamepad[]) { for (const p of pads) for (const k of grip(p)) this.muted.add(p.index * PAD + k); }
  private hush(player: number) {
    this.mute(this.grips(player));
    for (const c of [...this.down, ...this.taps]) if (this.typist(c) === player) { this.down.delete(c); this.taps.delete(c); this.dead.add(c); }
    this.steer[player] = this.both[player] = 0; this.was[player] = { use: false, reset: false };
  }
  private chart(half: number) {
    if (this.setup()) return; const t = this.typists();
    if (this.playing && this.kinds.length === 2) this.onMap(t.length === 1 ? t[0] : half); else this.onMap();
  }
  private local(e: KeyboardEvent): boolean {
    const live = [0, 1].filter(i => this.active(i)); if (!live.length) return false;
    const to = e.target instanceof HTMLElement ? e.target : null, home = live.find(i => this.panes[i]?.root.contains(to)), act = e.code === "Enter" || e.code === "Space";
    if (home !== undefined && to instanceof HTMLInputElement && to.type === "text") { if (e.code === "Escape" || e.code === "Enter") { e.preventDefault(); to.blur(); } return true; }
    if (e.code === "Escape") {
      const t = this.typists(), i = t.length === 1 ? t[0] : home; if (this.playing || e.repeat || i === undefined || !live.includes(i)) return false;
      this.panes[i]?.cursor.tap(".back"); return true;
    }
    const i = this.typist(e.code); if (i === undefined) return false;
    if (!live.includes(i)) { if (!this.playing && home !== undefined && act) e.preventDefault(); return false; }
    if (e.metaKey || e.ctrlKey || e.altKey) return true;
    if (act && to && home === i && this.typists().length === 1 && this.panes[i]?.cursor.at() === to && to.matches(":focus-visible")) {
      this.dead.add(e.code);
      return true;
    }
    e.preventDefault(); if (e.repeat && this.dead.has(e.code)) return true;
    this.dead.delete(e.code); this.down.add(e.code); if (!e.repeat) this.taps.add(e.code); return true;
  }
  private topSharedSheet() { return [...document.querySelectorAll<HTMLElement>("#ui .sheet")].filter(e => !this.panes.some(p => p?.root.contains(e))).at(-1); }
  private browse(e: KeyboardEvent) {
    if ((e.code !== "Tab" && !e.code.startsWith("Arrow")) || e.metaKey || e.ctrlKey || e.altKey) return;
    const root = this.topSharedSheet() ?? document.querySelector<HTMLElement>(".home");
    if (!root?.matches(".home, #pause-screen, #map-screen, .map-drawer, .logbook")) return;
    if (e.code === "Tab") { if (root.matches(".sheet")) { e.preventDefault(); cycleTabFocus(root, e.shiftKey ? -1 : 1); } return; }
    const x = +(e.code === "ArrowRight") - +(e.code === "ArrowLeft"), y = +(e.code === "ArrowDown") - +(e.code === "ArrowUp");
    const at = document.activeElement, now = at instanceof HTMLElement && root.contains(at) ? at : null;
    if (e.shiftKey || root.querySelector(".placing") || (now && !canMoveFocus(now, x))) return;
    const to = now ? nearest(root, now, x, y) : root.querySelector<HTMLElement>("button.main") ?? targets(root)[0];
    if (to) { e.preventDefault(); to.focus(); }
  }
  clear() { if (this.big) { this.big = null; this.mute(this.pads()); } this.down.clear(); this.taps.clear(); this.steer = [0, 0]; this.touch?.clear(); this.locked.fill(true); }
  disarm(player: number) { this.locked[player] = true; }
  ignoreHeldTriggers(player: number) { this.drop(player, [4, 5, 6, 7], GRIPPED); }
  private drop(player: number, buttons: number[], codes: readonly string[]) {
    this.locked[player] = false;
    for (const p of this.grips(player)) for (const k of grip(p)) if (buttons.includes(k)) this.muted.add(p.index * PAD + k);
    for (const c of this.down) if (codes.includes(c) && this.typist(c) === player) { this.down.delete(c); this.dead.add(c); }
  }
  private releaseHeldOnChange(player: number, gear: Weapon | undefined) {
    const was = this.gear[player]; if (gear === was) return; this.gear[player] = gear;
    if (gear === "rifle" || was === "rifle") this.drop(player, [2, 4, 5, 6, 7], GRIPPED); else this.drop(player, [2, 4, 5], WEAPONS);
  }
  private loosen(pads: Gamepad[]) { if (!this.muted.size) return; const gripped = new Set(pads.flatMap(p => grip(p).map(k => p.index * PAD + k))); for (const k of this.muted) if (!gripped.has(k)) this.muted.delete(k); }
  pads() { return (navigator.getGamepads?.() ?? []).filter((p): p is Gamepad => !!p && p.connected && p.mapping === "standard"); }
  device(): Device { return { pads: this.pads().length, coarse: matchMedia("(pointer: coarse)").matches, touch: navigator.maxTouchPoints > 0 }; }
  /** Work out who plays with what. The page is laid out for thumbs when they are used. */
  plan(players: number) {
    players = Math.max(players, this.crew); const device = this.device();
    const pick = players === 2 ? this.want.join() : "";
    this.kept = players === 2 && (this.kept || this.playing || this.crew === 2);
    if (this.kept && this.pick === pick && this.seats.some(Boolean)) this.reseat();
    else {
      const kinds = this.kinds = schemes(Math.max(1, players), this.want, device), own = kinds.map((k, i) => this.kept && k === "pad" ? this.sitting(i) : undefined), free = this.pads().filter(p => !own.some(o => o?.index === p.index));
      if (kinds.length === 1) {
        const current = this.find(this.solo, free);
        if (free.length < 2) this.solo = free[0];
        else if (!current || !busy(current)) this.solo = free.find(busy) ?? current ?? free[0];
      }
      this.seats = pick ? kinds.map((k, i) => k === "pad" ? own[i] ?? free.shift() : undefined) : [];
    }
    this.pick = pick;
    const touch = this.kinds[0] === "touch";
    document.body.classList.toggle("touch", touch);
    document.body.classList.toggle("compact", touch || (device.coarse && (this.kinds.length === 1 || Math.min(innerWidth, innerHeight) < 600)));
    return this.kinds;
  }
  leave() { this.kept = false; this.crew = 0; }
  private find(s: PadId | undefined, pads = this.pads()) { return s && pads.find(p => p.index === s.index && p.id === s.id); }
  private sitting(player: number) { return this.find(this.seats[player]); }
  private reseat() {
    const order = [...[0, 1].filter(i => this.want[i] === "pad"), ...[1, 0].filter(i => this.want[i] !== "pad" && this.want[i] !== "keys")];
    for (const p of this.pads()) {
      if (this.seats.some(s => s?.index === p.index && s.id === p.id)) continue;
      const free = order.filter(i => !this.sitting(i)), i = free.find(i => this.seats[i]?.id === p.id) ?? free.find(i => this.seats[i]) ?? free[0];
      if (i !== undefined) this.seats[i] = p;
    }
    this.kinds = [0, 1].map(i => this.sitting(i) ? "pad" : "keys");
  }
  padOf(player: number): Gamepad | undefined {
    if (this.kinds[player] !== "pad") return;
    const pads = this.pads();
    if (this.kinds.length === 1) return this.find(this.solo, pads) ?? pads[0];
    return this.seats[player] ? this.find(this.seats[player], pads) : pads[this.kinds.slice(0, player).filter(k => k === "pad").length];
  }
  /** Alone on the keyboard you have both halves of it. */
  half(player: number) { return this.kinds.filter(k => k === "keys").length === 1 ? 0 : player; }
  /** On foot Cross jumps and Circle runs, as in most games with somebody walking about. Flying uses separate pitch and power controls. */
  read(player: number, dt: number, as: "ride" | "foot" | "fly" = "ride", /** L2 is for the binoculars. */ glass = false, /** Seconds R1 and R2 have to be down together to call for help. Endless while they mean drift and gas. */ wait = as === "foot" ? 0 : Infinity, weapon?: Weapon): Hands {
    if (this.active(player)) return still(); this.loosen(this.pads());
    const foot = as === "foot", fly = as === "fly", rifle = foot && (this.combat || weapon === "rifle"), mounts = !foot && (this.combat || weapon === "mounts"), armed = rifle || mounts, half: readonly Keys[] = this.combat ? DUEL : rifle ? RIFLE : KEYS;
    this.releaseHeldOnChange(player, armed && !this.combat ? weapon : undefined);
    const kind = this.kinds[player], alone = this.kinds.length === 1, sets = kind === "keys" ? (this.kinds.filter(k => k === "keys").length === 1 ? half : [half[player]]) : alone && !this.want[0] ? half : [], on = (k: keyof Keys) => sets.some(s => s[k]?.some(c => this.down.has(c))), pad = this.playing ? this.padOf(player) : undefined, b = (i: number) => (pad && (i > 1 || !this.stale.has(pad.index * 2 + i)) && !this.muted.has(pad.index * PAD + i) ? pad.buttons[i]?.value : 0) ?? 0, t = kind === "touch" ? this.touch?.read() : undefined;
    const want = (on("right") ? 1 : 0) - (on("left") ? 1 : 0), now = this.steer[player], rate = want === 0 ? 9 : Math.sign(want) !== Math.sign(now) && now !== 0 ? 14 : 5.5; this.steer[player] = now + clamp(want - now, -rate * dt, rate * dt);
    const soft = (v: number) => (Math.abs(v) < 0.12 ? 0 : Math.sign(v) * ((Math.abs(v) - 0.12) / 0.88) ** 1.35), ax = (k: number) => pad?.axes[k] ?? 0, [sx, sy] = round(ax(0), ax(1), 1.15), [aimX, aimY] = pad && this.muted.has(pad.index * PAD + AIM) ? [0, 0] : round(ax(2), ax(3), 1.5), stick = pad && as !== "ride" ? sx : t?.steerCurved ? t.steer : soft(pad?.axes[0] ?? t?.steer ?? 0), up = Math.max(on("up") ? 1 : 0, b(12), t?.up ?? 0), low = Math.max(on("down") ? 1 : 0, b(13), t?.brake ?? 0), dpad = b(15) - b(14), tap = (i: number) => b(i) > 0.5;
    const helpPressed = armed ? !this.combat && tap(2) : tap(5) && tap(7), calling = helpPressed && wait < Infinity; this.both[player] = helpPressed ? this.both[player] + (calling ? dt : 0) : 0; const called = calling && this.both[player] >= wait;
    const use = on("use") || tap(3) || !!t?.use, reset = on("reset") || called || (this.combat && tap(2)) || !!t?.reset, w = this.was[player], out: Hands = { reeling: use || !!t?.reeling, throttle: Math.max((calling && !armed) || rifle ? 0 : b(7), fly ? Math.max(on("power") ? 1 : 0, t?.throttle ?? 0) : Math.max(up, t?.throttle ?? 0)), brake: Math.max(glass || rifle ? 0 : b(6), fly ? Math.max(on("airBrake") ? 1 : 0, t?.brake ?? 0) : low), steer: clamp(this.steer[player] + stick + dpad, -1, 1), boost: on("boost") || tap(foot ? 1 : 0) || !!t?.boost, drift: on("drift") || tap(foot ? 0 : 1) || (!foot && !calling && !armed && tap(5)) || !!t?.drift, toss: on("toss") || (tap(2) && !(armed && calling)) || (tap(4) && !mounts) || !!t?.toss, use: !!t?.use || (use && !w.use), reset: !!t?.reset || (reset && !w.reset), look: on("look") || tap(11) || !!t?.look, /* In the air you pull back to climb. */ ahead: fly ? clamp((t?.pitch ?? 0) + (on("down") ? 1 : 0) - (on("up") ? 1 : 0) + b(13) - b(12) + sy, -1, 1) : -sy, glass: glass && b(6) > 0.4, aimX, aimY: -aimY, wing: on("drift") || tap(1) || !!t?.wing, fire: false, missile: false, scope: false };
    w.use = use; w.reset = reset;
    if (!armed) return out;
    const fire = on("fire") || tap(5) || (foot && tap(7)) || !!t?.fire, missile = !foot && (on("missile") || tap(4) || !!t?.missile);
    const held = this.locked[player] &&= fire || missile;
    out.fire = fire && !held; out.missile = missile && !held;
    if (this.combat) { out.toss = false; out.reset &&= foot; }
    if (foot) {
      const [thumbX, thumbY] = round(t?.aimX ?? 0, t?.aimY ?? 0, 1.5);
      out.scope = on("look") || b(6) > 0.4 || !!t?.scope; if (this.combat) out.look &&= !on("look"); else out.look = out.glass = false;
      out.aimX += Number(on("aimRight")) - Number(on("aimLeft")) + thumbX;
      out.aimY += Number(on("aimUp")) - Number(on("aimDown")) + thumbY;
    }
    return out;
  }
  /** Shake one player's controller: the heavy motor, the light one, for this many milliseconds. */
  /** Until when each controller is busy with the last thing it shook for. */ private shaking = [0, 0];
  /** The engine in your hands, 0 to 1. Call every frame; a crash goes before it. */
  hum(player: number, k: number) { if (k > 0 && performance.now() > this.shaking[player] - 30) this.rumble(player, k * 0.5, k, 120); }
  rumble(player: number, strong: number, weak: number, ms: number) { this.shaking[player] = performance.now() + ms; this.padOf(player)?.vibrationActuator?.playEffect?.("dual-rumble", { duration: ms, strongMagnitude: clamp(strong, 0, 1), weakMagnitude: clamp(weak, 0, 1) })?.catch(() => { /* no motors in this one */ }); }
  pollStart() {
    const pads = this.pads(), was = this.sent, now = this.sent = new Set(pads.flatMap(p => [...MAPS, 9].filter(k => p.buttons[k]?.pressed || p.buttons[k]?.value > 0.5).map(k => p.index * PAD + k)));
    const hit = (from: Gamepad[], ...keys: number[]) => from.some(p => keys.some(k => now.has(p.index * PAD + k) && !was.has(p.index * PAD + k)));
    const touch = !!this.touch?.pause(), pause = hit(pads, 9) || (touch && !this.touchHeld); this.touchHeld = touch;
    if (this.setup()) {
      for (const p of [0, 1].filter(i => this.active(i) && hit(this.grips(i), 9)).map(i => this.panes[i])) if (p && this.panes.includes(p)) p.cursor.tap(".back");
      return;
    }
    if (this.playing && this.kinds.length === 2) {
      for (const i of [0, 1].filter(i => hit(this.grips(i), ...MAPS))) this.onMap(i);
      if (pause) this.onPause();
    } else if (hit(pads, ...MAPS)) this.onMap(); else if (pause) this.onPause();
  }
  private drive(p: Pane, pads: Gamepad[], dt: number) {
    const free = (d: Gamepad, k: number) => !this.muted.has(d.index * PAD + k) && grip(d).includes(k), aim = pads.find(d => free(d, AIM));
    const pull = (k: number) => Math.max(0, ...pads.map(d => free(d, k) ? (d.buttons[k].value - 0.15) / 0.85 : 0)), by = pull(7) - pull(6);
    if (aim) p.stick?.(...round(aim.axes[2] ?? 0, aim.axes[3] ?? 0, 1.5), dt);
    if (by) p.zoom?.(by, dt);
  }
  private guide(player: number, p: Bound, dt: number) {
    const hand = this.hand(player); if (hand !== p.hand) { p.hand = hand; this.hush(player); }
    const pads = this.grips(player), was = p.held, now = p.held = new Set(pads.flatMap(d => grip(d).filter(k => !this.muted.has(d.index * PAD + k))));
    for (const [c, k] of NAV) {
      if (this.typist(c) !== player) continue; const tapped = this.taps.has(c);
      if (tapped || this.down.has(c)) now.add(k); if (tapped) { was.delete(k); if (k > 1) p.move = ""; }
    }
    const on = (k: number) => +now.has(k), hit = (k: number) => now.has(k) && !was.has(k), x = on(15) - on(14) || on(RIGHT) - on(LEFT), y = on(13) - on(12) || on(DOWN) - on(UP), move = x || y ? `${x},${y}` : "", first = move !== p.move, live = () => this.panes[player] === p && this.active(player);
    this.drive(p, pads, dt);
    p.again -= dt; p.move = move;
    if (live() && move && (first || p.again <= 0)) { p.again = first ? 0.38 : 0.12; p.cursor.move(x, y); }
    if (live()) { if (hit(0)) p.cursor.press(); else if (hit(1)) p.cursor.tap(".back"); else for (const k of [2, 3, 11]) if (hit(k)) { p.cursor.tap(`[data-pad="${k}"]`); break; } }
    if (live()) p.cursor.at();
  }

  /** Cross and Circle still down from a menu: they mean nothing on the trail until they have been let go. */ private stale = new Set<number>();
  private idle = 0; private held = { move: "", press: false, back: false, again: 0, keys: 0 };
  /** Menus with a controller: the d-pad or left stick moves, Cross presses, Circle goes back. Square, Triangle and R3 press the button marked `data-pad` 2, 3 or 11. A press on a text box sends `padtype`, because there is nothing to type with. Call once a frame. */
  menus(dt: number) {
    const pads = this.pads(), h = this.held, hit = (i: number) => pads.some(p => p.buttons[i]?.pressed), ax = (k: number) => { const v = pads.map(p => p.axes[k] ?? 0).find(v => Math.abs(v) > 0.55); return v ? Math.sign(v) : 0; }, press = hit(0), back = hit(1), x = +hit(15) - +hit(14) || ax(0), y = +hit(13) - +hit(12) || ax(1), move = x || y ? `${x},${y}` : ""; const local = this.setup(); this.idle = this.playing || local ? 0 : this.idle + dt; const down = pads.flatMap(p => [0, 1].filter(i => p.buttons[i]?.pressed).map(i => p.index * 2 + i)); this.stale = new Set(this.playing ? down.filter(k => this.stale.has(k)) : down);
    this.loosen(pads);
    for (const i of [0, 1]) { const p = this.panes[i]; if (p && this.active(i)) this.guide(i, p, dt); } this.taps.clear();
    const big = this.big;
    if (big) {
      const top = [...document.querySelectorAll<HTMLElement>("#ui .sheet")].at(-1) === big.root, hand = `${top} ${pads.map(p => `${p.index} ${p.id}`)}`;
      if (hand !== big.hand) { big.hand = hand; this.mute(pads); }
      if (top) this.drive(big, pads, dt);
    }
    document.body.classList.toggle("xbox", pads.some(xbox)); document.body.classList.toggle("pads", pads.length > 0);
    if (this.idle > 0.4) {  // A moment's pause first: a thumb still on boost must not press the button of a card that has just come up.
      const root = this.topSharedSheet() ?? document.getElementById("ui")!, now = document.activeElement instanceof HTMLElement && root.contains(document.activeElement) ? document.activeElement : null; h.again -= dt;
      if (move && (move !== h.move || h.again <= 0)) { h.again = move === h.move ? 0.12 : 0.38; document.body.classList.add("padded"); if (!slide(now, x)) (now ? nearest(root, now, y ? 0 : x, y) : root.querySelector<HTMLElement>("button.main") ?? targets(root)[0])?.focus(); }
      if (press && !h.press) { document.body.classList.add("padded"); const to = now ?? root.querySelector<HTMLElement>("button.main"); if (to) click(to); } if (back && !h.back) {
        if (root === big?.root) this.onPause();
        else root.querySelector<HTMLElement>(".back")?.click();
      }
      for (const i of [2, 3, 11]) if (hit(i) && !(h.keys & (1 << i))) root.querySelector<HTMLElement>(`[data-pad="${i}"]`)?.click();
    }
    h.move = move; h.press = press; h.back = back; h.keys = +hit(2) << 2 | +hit(3) << 3 | +hit(11) << 11;
  }
}
