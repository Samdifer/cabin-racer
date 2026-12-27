import * as THREE from "three";
import { Build } from "./build";
import type { Craters } from "./crater";
import type { Groomer } from "./groomer";
import type { Pane, Scheme } from "./input";
import type { Place } from "./levels";
import { plastic } from "./light";
import type { Pack } from "./logbook";
import { SITES, type Site } from "./worksites";
import type { RiderPanel } from "./panel";
import { glowMat, sign } from "./props";
import type { Circle } from "./sim";
import type { Goal } from "./tree";
import { type Dot, el, rich } from "./ui";
import { clock as lapTime } from "./util";
import { cellAt, CRATER, FOREST, GROOMED, height, SNOW, type World } from "./world";

export const JOBS_BOARD: Place = [-31, -13];

/** Half of what her tools cover, and how far they are ahead of her middle. The blade cuts a cell's width early, so she never climbs what it is about to take. */
const HALF = 2.6, BLADE = 6.2, TILLER = -5;
/** Metres between the parts of a lane, how far she goes between two cuts, what a tool still reaches of the cut before, and how high a pile stops a lifted blade. */
const PART = 3, CUT = 0.6, OVERLAP = 1.3, STUCK = 0.6;
const SHARE = 0.1, GATE = 9, NEAR = 60;
type Spot = { x: number; z: number };
interface Part extends Spot { yaw: number }
export interface Job { readonly site: Site; readonly line: readonly Part[]; readonly blade: Uint8Array; readonly tiller: Uint8Array; /** Parts that each seat has packed. */ by: [number, number]; time: number; pending: boolean; readonly marks: THREE.Group }
export interface Pay { seat: number; points: number; best: boolean }
const at = ([x, north]: Place): Spot => ({ x, z: -north }), apart = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.z - b.z);
const soft = (kind: number) => { const k = kind & 127; return k === SNOW || k === FOREST || k === CRATER || k >= GROOMED; };
const ribs = (yaw: number) => GROOMED + ((Math.round(yaw / (Math.PI / 8)) % 8) + 8) % 8;
function parts(path: readonly Place[]): Part[] {
  const out: Part[] = []; let left = 0;
  for (let i = 1; i < path.length; i++) {
    const a = at(path[i - 1]), b = at(path[i]), long = apart(a, b), yaw = Math.atan2(b.x - a.x, a.z - b.z);
    for (; left <= long; left += PART) out.push({ x: a.x + (b.x - a.x) * left / long, z: a.z + (b.z - a.z) * left / long, yaw }); left -= long;
  }
  return out;
}
export function pay(pack: Pack, { id, reward }: Site, seconds: number): Omit<Pay, "seat"> {
  const old = pack.groomed?.[id], best = old === undefined || seconds < old; if (best) pack.groomed = { ...pack.groomed, [id]: seconds };
  if (old === undefined) pack.balance += reward; return { points: old === undefined ? reward : 0, best };
}

/** Kitty's grooming jobs, and the packed trail she leaves wherever a player tills fresh snow. Only on the Realistic map, in the free ride. */
export class Shifts {
  readonly group = new THREE.Group(); readonly solids: Circle[] = []; readonly jobs: Job[]; job: Job | null = null;
  private from: Spot | null = null; private signed: (Spot & { seat: number }) | null = null; private stopped = false;
  constructor(private w: World, private snow: Craters) {
    this.jobs = SITES.map((site): Job => { const line = parts(site.path), marks = markers(w, site, line); this.group.add(marks); return { site, line, blade: new Uint8Array(line.length), tiller: new Uint8Array(line.length), by: [0, 0], time: 0, pending: false, marks }; });
    this.group.add(board(w, JOBS_BOARD, { x: -12, z: 6 }, "Kitty's grooming jobs", SITES.map(s => `${s.name} ${s.reward.toLocaleString("en-US")}`).join("  ·  ")), ...SITES.map(s => board(w, s.board, at(s.spawn), s.name, `${s.level} · ${s.reward.toLocaleString("en-US")} pts`)));
    for (const p of [JOBS_BOARD, ...SITES.map(s => s.board)]) this.solids.push({ ...at(p), r: 1.4, top: height(w, p[0], -p[1]) + 4 });
    this.reset(null);
  }
  /** Before a free ride: piles, or a packed lane where one of these riders has done the job. Without packs everything is put away; the ground itself is for `Craters.reset`. */
  reset(packs: readonly Pack[] | null) {
    this.group.visible = !!packs; this.job = this.from = this.signed = null; this.stopped = false;
    for (const j of this.jobs) { this.blank(j); j.pending = j.marks.visible = false; if (!packs) continue; if (packs.some(p => p.groomed?.[j.site.id] !== undefined)) this.packed(j); else this.pile(j); }
  }
  private blank(j: Job) { j.blade.fill(0); j.tiller.fill(0); j.by = [0, 0]; j.time = 0; }
  private round({ x, z }: Spot, r: number, each: (o: number, far: number) => void) {
    const { w } = this, c = w.cell; for (let j = Math.floor((z - r - w.z0) / c); j <= (z + r - w.z0) / c; j++) for (let i = Math.floor((x - r - w.x0) / c); i <= (x + r - w.x0) / c; i++) { const far = Math.hypot((i + 0.5) * c + w.x0 - x, (j + 0.5) * c + w.z0 - z); if (far <= r) each(j * w.cols + i, far); }
  }
  private packed(j: Job) { const now = new Set<number>(); for (const p of j.line) this.round(p, HALF, o => { if (soft(this.w.kind[o])) { this.snow.lay(o, ribs(p.yaw)); now.add(o); } }); this.snow.show(now); }
  private pile(j: Job) {
    const { every, r, high } = j.site.heaps, now = new Set<number>(), up = new Map<number, number>(); this.blank(j); j.pending = j.marks.visible = true;
    for (const p of j.line) this.round(p, r + 1.5, o => now.add(o)); this.snow.undo(now);
    for (let k = 0, n = Math.round(every / PART / 2); n < j.line.length; k++, n += Math.round(every / PART)) { const p = j.line[n], side = k % 2 ? 0.7 : -0.7; this.round({ x: p.x + Math.cos(p.yaw) * side, z: p.z + Math.sin(p.yaw) * side }, r, (o, far) => { if (soft(this.w.kind[o])) up.set(o, Math.max(up.get(o) ?? 0, high * (1 - (far / r) ** 2))); }); }
    for (const [o, h] of up) { this.snow.lay(o, SNOW, h); now.add(o); } this.snow.show(now);
  }
  speedFactor(k: Groomer) {
    this.stopped = false; if (!this.job?.pending) return 1; const fx = Math.sin(k.yaw), fz = -Math.cos(k.yaw); let high = 0;
    for (let d = 4; d <= BLADE + 1 + k.speed ** 2 / 18; d += 1.2) for (const s of [-2, 0, 2]) high = Math.max(high, this.snow.above(cellAt(this.w, k.at.x + fx * d - fz * s, k.at.z + fz * d + fx * s)));
    if (k.bladeDown) return 1 - Math.min(0.45, high * 0.2); this.stopped = high > STUCK; return this.stopped ? 0 : 1;
  }
  /** After each frame that `seat` drives her. Works only where she went forwards, on the ground her tools passed over. */
  work(dt: number, k: Groomer, seat: number) {
    const j = this.job, { x, z } = k.at, was = this.from; if (j?.pending && (j.time > 0 || j.blade.includes(1))) j.time += dt;
    if (!was || k.speed < 0.3 || apart(was, k.at) > PART) { this.from = { x, z }; return; }
    const fx = Math.sin(k.yaw), fz = -Math.cos(k.yaw), go = (x - was.x) * fx + (z - was.z) * fz;
    if (go < 0 || go >= CUT) this.from = { x, z };
    if (go < CUT) return;
    this.arrive(k.at); const now = new Set<number>(), kind = ribs(k.yaw), long = go + OVERLAP;
    if (k.bladeDown) this.swath(k, BLADE, long, o => { if (this.snow.above(o) > 0.05) { this.snow.lay(o, SNOW, 0); now.add(o); } });
    if (k.tillerDown) this.swath(k, TILLER, long, o => { const was = this.w.kind[o]; if (soft(was) && was !== kind && this.snow.above(o) <= STUCK) { this.snow.lay(o, kind); now.add(o); } });
    if (now.size) this.snow.show(now); const job = this.job; if (!job?.pending) return;
    job.line.forEach((p, n) => {
      const dx = p.x - x, dz = p.z - z, ahead = dx * fx + dz * fz, side = Math.abs(dz * fx - dx * fz), under = (tool: number) => side <= HALF + 0.4 && ahead <= tool && ahead >= tool - long;
      if (k.bladeDown && under(BLADE)) job.blade[n] = 1; if (k.tillerDown && job.blade[n] && !job.tiller[n] && under(TILLER)) { job.tiller[n] = 1; job.by[seat ? 1 : 0]++; }
    });
  }
  private swath(k: Groomer, reach: number, long: number, each: (o: number) => void) {
    const { w } = this, fx = Math.sin(k.yaw), fz = -Math.cos(k.yaw), mid = reach - long / 2;
    this.round({ x: k.at.x + fx * mid, z: k.at.z + fz * mid }, Math.hypot(HALF, long / 2), o => { const dx = (o % w.cols + 0.5) * w.cell + w.x0 - k.at.x, dz = (Math.floor(o / w.cols) + 0.5) * w.cell + w.z0 - k.at.z, ahead = dx * fx + dz * fz; if (Math.abs(dz * fx - dx * fz) <= HALF && ahead <= reach && ahead >= reach - long) each(o); });
  }
  private arrive(p: Spot) {
    const far = (j: Job) => Math.min(...j.line.map(q => apart(q, p))), near = this.jobs.find(j => j.pending && apart(at(j.site.spawn), p) < 400 && far(j) < 14);
    if (near) this.job = near; else if (this.job && far(this.job) > 150) this.job = null;
  }
  next(j: Job) { return j.tiller.indexOf(0); }
  share(j: Job) { return Math.floor(j.tiller.reduce((n, v) => n + v, 0) / j.tiller.length * 100); }
  ready(k: Groomer): "gate" | "near" | null { const j = this.job; if (!j?.pending || this.next(j) >= 0) return null; const far = apart(at(j.site.finish), k.at); return far < GATE ? "gate" : far < NEAR ? "near" : null; }
  sign(k: Groomer, seat: number, packs: readonly Pack[]): { site: Site; time: number; pays: Pay[] } | null {
    const j = this.job; if (!j || !this.ready(k)) return null; const time = Math.max(0.01, Math.round(j.time * 100) / 100), pays = packs.flatMap((p, i): Pay[] => j.by[i] >= j.line.length * SHARE ? [{ seat: i, ...pay(p, j.site, time) }] : []);
    j.pending = j.marks.visible = false; this.job = null; this.signed = { x: k.at.x, z: k.at.z, seat }; return { site: j.site, time, pays };
  }
  nextJob(k: Groomer, seat: number, accept: boolean) {
    if (this.signed?.seat !== seat || apart(this.signed, k.at) >= NEAR) return false;
    if (accept) this.signed = null;
    return true;
  }
  /** Brings a free Kitty to a lane, where it was left off, for `seat`. Says why not. `others` are the other riders; `things` is whatever stands about. Nobody else is moved. */
  begin(j: Job, k: Groomer, seat: number, others: readonly Spot[], things: readonly Spot[]): string | null {
    if (k.driver !== null && k.driver !== seat) return "Your friend is driving Kitty. Ask for a turn.";
    if (k.driver === null && others.some(p => apart(p, k.at) < 12)) return "Your friend is next to Kitty. Ask first.";
    const all = [...others, ...things]; if (!j.pending && all.some(p => j.line.some(q => apart(p, q) < 9))) return "Somebody or something is on the lane. Clear it first.";
    const n = j.pending ? this.next(j) : 0, { spawn, path } = j.site, a = at(spawn), b = at(path[0]), back = j.line[(n < 0 ? j.line.length : n) - 5], to: Part = back ?? { ...a, yaw: Math.atan2(b.x - a.x, a.z - b.z) };
    const fx = Math.sin(to.yaw), fz = -Math.cos(to.yaw); if (all.some(p => [2.6, -2.6].some(d => apart(p, { x: to.x + fx * d, z: to.z + fz * d }) < 4.4))) return "Something stands at the start. Move it first.";
    if (!j.pending) this.pile(j); k.place(to.x, to.z, to.yaw); this.job = j; this.from = this.signed = null; return null;
  }
  near(x: number, z: number, within = 5): Job | "all" | null { const by = (p: Place) => apart(at(p), { x, z }) < within; return by(JOBS_BOARD) ? "all" : this.jobs.find(j => by(j.site.board)) ?? null; }
  tip(k: Groomer, names: { toss: string; drift: string; use: string }): string {
    const j = this.job; if (!j?.pending) return ""; const n = this.next(j);
    if (n < 0) return this.ready(k) ? `Lane done. Cross the checkered gate, or stop and ${names.use} Sign off` : "Lane done. Go to the checkered gate";
    if (this.stopped) return `This pile is too high. ${names.toss} Lower the blade`; if (!k.bladeDown) return `${names.toss} Lower the blade to cut the piles`; if (!k.tillerDown) return `${names.drift} Lower the tiller to pack the snow`;
    if (this.missed(j, k)) return `Go back ${Math.max(10, Math.round(apart(j.line[n], k.at) / 10) * 10)} m. ${j.blade[n] ? "The tiller" : "The blade"} missed a part there`;
    return j.blade.includes(1) ? "Follow the striped poles" : "Drive forward between the poles";
  }
  /** Work is left behind her: a later part is done, and the first open one is not just behind the tiller. */
  private missed(j: Job, k: Groomer) { const n = this.next(j); return j.tiller.indexOf(1, n) >= 0 && apart(j.line[n], k.at) > 14; }
  goal(k: Groomer): Goal | null {
    const j = this.job; if (!j?.pending) return null; const n = this.next(j), sure = n >= 0 && (this.missed(j, k) || !j.blade.includes(1)), p = n < 0 ? at(j.site.finish) : j.line[Math.min(j.line.length - 1, sure ? n : n + 9)];
    return { text: n < 0 ? "Sign off" : sure && j.blade.includes(1) ? "Missed snow" : "Groom here", x: p.x, y: height(this.w, p.x, p.z) + 4, z: p.z, close: 12 };
  }
  dots(): Dot[] { return this.jobs.map(({ site, pending }) => ({ ...at(site.spawn), color: pending ? "#ff8a1a" : "#8fd6a0", r: 5, label: pending ? `${site.name} · ${site.reward.toLocaleString("en-US")} pts` : `${site.name} · groomed` })); }
}

const ORANGE = 0xff7a1a, INK = 0x1b1d22, WHITE = 0xf6f8fb;
function pole(b: Build, w: World, x: number, z: number, high: number, tone: number) { const y = height(w, x, z) - 0.3, n = Math.round(high / 0.5); for (let i = 0; i < n; i++) b.box(x, y + i * 0.5, z, 0.22, 0.5, 0.22, i % 2 ? WHITE : tone); return y + n * 0.5; }
function markers(w: World, site: Site, line: readonly Part[]) {
  const b = new Build(), lamps = new Build(), g = new THREE.Group(), put = (p: Spot, yaw: number, side: number, high: number, tone: number) => { const x = p.x + Math.cos(yaw) * side, z = p.z + Math.sin(yaw) * side, y = pole(b, w, x, z, high, tone); lamps.box(x, y, z, 0.34, 0.3, 0.34, 0xffffff); return { x, y, z }; };
  for (let n = 2, k = 0; n < line.length; n += 4, k++) { const p = line[n], side = k % 2 ? 6 : -6, { x, y, z } = put(p, p.yaw, side, 2.5, ORANGE), fx = -Math.sign(side) * Math.cos(p.yaw), fz = -Math.sign(side) * Math.sin(p.yaw); for (const up of [0.5, -0.5]) b.bar([x - fx * 0.2, y - 0.8 + up, z - fz * 0.2], [x + fx, y - 0.8, z + fz], 0.14, 0.3, ORANGE); }
  const a = line[0], e = line[line.length - 1], f = at(site.finish), yaw = Math.atan2(f.x - e.x, e.z - f.z);
  for (const s of [-6, 6]) { put(a, a.yaw, s, 5, ORANGE); const { x, y, z } = put(f, yaw, s, 5, INK), dx = -Math.sign(s) * Math.cos(yaw), dz = -Math.sign(s) * Math.sin(yaw); for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) b.bar([x + dx * (0.2 + i * 0.5), y - 0.4 - j * 0.5, z + dz * (0.2 + i * 0.5)], [x + dx * (0.7 + i * 0.5), y - 0.4 - j * 0.5, z + dz * (0.7 + i * 0.5)], 0.1, 0.5, (i + j) % 2 ? WHITE : INK); }
  const poles = new THREE.Mesh(b.geometry(), plastic()); poles.castShadow = true; g.add(poles, new THREE.Mesh(lamps.geometry(), glowMat(0xff8a1a, 2.4))); return g;
}
function board(w: World, p: Place, eye: Spot, title: string, sub: string) {
  const { x, z } = at(p), g = new THREE.Group(), b = new Build(), y = height(w, x, z) - 0.2; for (const s of [-2.9, 2.9]) for (let i = 0; i < 8; i++) b.box(s, i * 0.55, 0, 0.3, 0.55, 0.3, i % 2 ? WHITE : ORANGE);
  b.box(0, 2.35, 0, 6.1, 1.7, 0.16, INK).box(0, 4.05, 0, 6.3, 0.16, 0.5, 0xf4f8ff); g.position.set(x, y, z); g.rotation.y = Math.atan2(eye.x - x, eye.z - z); const wood = new THREE.Mesh(b.geometry(), plastic()); wood.castShadow = true; g.add(wood);
  if (typeof document === "undefined") return g; const face = new THREE.MeshStandardMaterial({ map: sign(title.toUpperCase(), sub, "#ffc233", "#1b1d22", 1024, 268), roughness: 0.6 });
  for (const s of [0, Math.PI]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(5.9, 1.54), face); m.position.set(0, 3.2, s ? -0.1 : 0.1); m.rotation.y = s; g.add(m); } return g;
}

export interface JobPanelParts {
  seat: number; color: string; shifts: Shifts; pack: () => Pack; picked: Job | null; /** Starts the job, or says why not. */ go: (j: Job) => string | null;
  /** Only for somebody in the cab: out of it, and to their own sled. */ leave: (() => void) | null; kind: Scheme; hint: string; bind: (pane: Pane) => () => void; closed: () => void;
}
export function jobPanel(o: JobPanelParts, host: HTMLElement): RiderPanel {
  const id = `job-${o.seat}-`, body = el("div", { class: "job-list" }), news = el("p", { class: "job-news", role: "status" }); let release = () => {}, picked = o.picked;
  const close = () => { release(); root.remove(); o.closed(); };
  const root = el("section", { class: "rider-panel job-panel", "data-seat": o.seat, "aria-label": `Grooming jobs for player ${o.seat + 1}`, mousedown: e => e.preventDefault() },
    el("div", { class: "rider-bar" }, el("strong", {}, `P${o.seat + 1}`), el("span", { class: "rider-live" }, "Kitty's grooming jobs"), el("button", { class: "back", id: id + "close", click: close }, "Close")), body, news, el("p", { class: "rider-keys" }, ...rich(o.kind, o.hint)));
  root.style.setProperty("--rider", o.color);
  const state = (j: Job) => { const best = o.pack().groomed?.[j.site.id], done = o.shifts.share(j); return `${best === undefined ? `${j.site.reward.toLocaleString("en-US")} pts` : `Paid · best ${lapTime(best)}`}${j.pending ? done ? ` · ${done}% done` : "" : " · groomed"}`; };
  const show = (j: Job | null, focus: string) => {
    picked = j; news.textContent = "";
    if (j) body.replaceChildren(el("h3", {}, j.site.name), el("p", {}, j.site.brief), el("p", {}, `${j.site.level} · ${state(j)}`), el("p", {}, j.pending ? "Kitty and you go to the start." : "This buries the lane again, for a new time."),
      el("div", { class: "job-row" }, el("button", { class: "main", id: id + "start", click: () => { const no = o.go(j); if (no) news.textContent = no; else close(); } }, j.pending ? o.shifts.share(j) ? "Carry on" : "Start" : "Bury it and start"), el("button", { id: id + "list", click: () => show(null, id + j.site.id) }, "Other jobs")));
    else body.replaceChildren(...o.shifts.jobs.map(q => el("button", { class: "job", id: id + q.site.id, click: () => show(q, id + "start") }, el("b", {}, q.site.name), el("span", {}, `${q.site.level} · ${state(q)}`))),
      ...(o.leave ? [el("button", { id: id + "leave", click: () => { o.leave?.(); close(); } }, "Get out at my sled")] : []));
    release = o.bind({ root, selected: focus });
  };
  host.append(root); show(picked, picked ? id + "start" : id + o.shifts.jobs[0].site.id);
  return { root, tick() {}, close };
}
