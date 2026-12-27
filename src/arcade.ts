import { COURSES, FAST, FREE, LONG, MAX_CLOCK_AHEAD_MS, ordersFor, parseRequest, type ArcadeRequest, type MeReply, type ReplyTo, type Route, type RunOrder, type Track } from "../arcade/convex/contract";
import type { RecordRun } from "./logbook";
import { isObject } from "./rider";
import { browserTag, saveKey } from "./session";

export type Trouble = "offline" | "outage" | "busy" | "expired" | "changed" | "rejected";
export const needsPlayer = (trouble: Trouble | null) => trouble === "expired" || trouble === "changed";
export class Lost extends Error {
  constructor(readonly trouble: Trouble, readonly retryAfterSeconds = 0) { super(trouble); }
}
const TROUBLE: Record<number, Trouble> = { 400: "rejected", 401: "expired", 409: "changed", 413: "rejected", 415: "rejected", 429: "busy" };
const FIRST_PAUSE = 2_000, LONGEST_PAUSE = 60_000, QUIET = 15_000;

interface Stamp { name: string; at: number }
export interface ArcadeOptions {
  tag: string;
  storage: Pick<Storage, "getItem" | "setItem" | "removeItem" | "key" | "length"> | null;
  fetch(url: string, init: RequestInit): Promise<Response>;
  now(): number;
  name(seat: number): string;
  renamed(seat: number, name: string): void;
  changed(): void;
}

export class Arcade {
  trouble: Trouble | null = null;
  private readonly outbox: string;
  /** Pages opened before the courses got longer delete results they cannot read, so those results wait where such a page never looks. */
  private readonly longOutbox: string;
  private readonly names: string;
  private readonly unstored = new Map<string, string>();
  private readonly dropped = new Set<string>();
  private readonly reported = new Set<string>();
  private known = false;
  private running: Promise<void> | null = null;
  private pause = FIRST_PAUSE;
  private hold = 0;
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor(private readonly o: ArcadeOptions) {
    this.outbox = saveKey("cabin-racer-outbox", o.tag) + ":";
    this.longOutbox = saveKey("cabin-racer-outbox-long", o.tag) + ":";
    this.names = saveKey("cabin-racer-names", o.tag);
    this.restoreConfirmedNames();
  }
  private restoreConfirmedNames() {
    this.stamps().forEach((s, seat) => { if (s && s.name !== this.o.name(seat)) this.o.renamed(seat, s.name); });
  }

  get pendingCount() { return this.keys().length; }

  finish(seat: number, { track, route, time, points }: Omit<RecordRun, "name">) {
    this.post(seat, { kind: "finish", track, route, timeMs: route === FREE ? 0 : Math.round(time * 1000), points: Math.round(points) });
  }

  discover(seat: number, track: string, species: string) {
    const find = `${seat}/${track}/${species}`;
    if (this.reported.has(find)) return;
    this.reported.add(find);
    this.post(seat, { kind: "discover", track, species });
  }
  upgrade(seat: number, rod: number) { this.post(seat, { kind: "upgrade", rod }); }

  rename(seat: number) {
    const now = this.o.now(), at = Math.min(Math.max(now, (this.stamps()[seat]?.at ?? 0) + 1), now + MAX_CLOCK_AHEAD_MS);
    this.stamp(seat, { name: this.o.name(seat), at });
    this.post(seat, { kind: "name", editedAt: at });
  }

  async ask<R extends ArcadeRequest>(request: R): Promise<ReplyTo<R>> {
    let answer: Response, reply: unknown;
    try {
      answer = await this.o.fetch("/api/arcade", {
        method: "POST", body: JSON.stringify(request), headers: { "content-type": "application/json", "x-arcade-tag": this.o.tag },
        keepalive: true, redirect: "error", signal: AbortSignal.timeout(QUIET),
      });
    } catch { throw new Lost("offline"); }
    if (answer.status !== 200) throw new Lost(TROUBLE[answer.status] ?? "outage", Number(answer.headers.get("retry-after")) || 0);
    try { reply = await answer.json(); } catch { throw new Lost("outage"); }
    const whole = isObject(reply) && (request.op === "post" ? reply.ok === true : Array.isArray(request.op === "me" ? reply.riders : reply.rows));
    if (!whole) throw new Lost("outage");
    return reply as ReplyTo<R>;
  }

  // Multiple tabs can retry the same result. The server counts it once.
  kick(): Promise<void> {
    if (this.running) return this.running;
    if (this.o.now() < this.hold) return Promise.resolve();
    clearTimeout(this.timer);
    this.running = this.drain().then(() => { this.trouble = null; this.pause = FIRST_PAUSE; }, (e: unknown) => {
      const lost = e instanceof Lost ? e : new Lost("outage");
      this.trouble = lost.trouble;
      if (needsPlayer(lost.trouble)) return;
      const wait = lost.trouble === "busy" ? Math.min(Math.max(lost.retryAfterSeconds, 1), 300) * 1000 : this.pause;
      if (lost.trouble === "busy") this.hold = this.o.now() + wait;
      this.pause = Math.min(this.pause * 2, LONGEST_PAUSE);
      this.timer = setTimeout(() => void this.kick(), wait);
    }).finally(() => { this.running = null; this.o.changed(); });
    return this.running;
  }
  private async drain() {
    for (;;) {
      const [key] = this.keys();
      if (key) {
        const request = this.read(key);
        if (request) try { await this.ask(request); } catch (e) { if (!(e instanceof Lost && e.trouble === "rejected")) throw e; }
        this.drop(key); this.o.changed();
      } else if (!this.known) {
        const { riders } = await this.ask({ op: "me" });
        this.known = true; this.adoptNewerNames(riders);
      } else return;
    }
  }

  private adoptNewerNames(riders: MeReply["riders"]) {
    riders.forEach((profile, seat) => {
      if (!profile) return;
      const { name, editedAt } = profile, at = this.stamps()[seat]?.at ?? 0, now = this.o.name(seat);
      if (editedAt > at) this.stamp(seat, { name, at: editedAt });
      if (name !== now && (editedAt > at || (!at && now === `Player ${seat + 1}`))) this.o.renamed(seat, name);
    });
  }

  private post(seat: number, event: object) {
    const now = this.o.now(), request = parseRequest({ op: "post", seat, name: this.o.name(seat), event }, now);
    if (request?.op !== "post") return;
    const box = request.event.kind === "finish" && request.event.route.includes(LONG) ? this.longOutbox : this.outbox;
    const key = `${box}${now.toString(36).padStart(9, "0")}-${Math.random().toString(36).slice(2)}`, text = JSON.stringify(request);
    this.keep(key, text);
    this.o.changed();
    void this.kick();
  }
  private keep(key: string, text: string) {
    try { if (this.o.storage) { this.o.storage.setItem(key, text); this.unstored.delete(key); return; } } catch { /* Full or blocked. */ }
    this.unstored.set(key, text);
  }
  private keys() {
    const waiting = (key: string) => key.startsWith(this.outbox) || key.startsWith(this.longOutbox), when = (key: string) => key.slice(key.lastIndexOf(":") + 1);
    const keys = [...this.unstored.keys()].filter(waiting), { storage } = this.o;
    try { for (let i = 0; storage && i < storage.length; i++) { const key = storage.key(i); if (key && waiting(key) && !this.dropped.has(key)) keys.push(key); } } catch { /* Storage blocked. */ }
    return keys.sort((a, b) => when(a) < when(b) ? -1 : when(a) > when(b) ? 1 : 0);
  }
  private json(key: string): unknown {
    try { return JSON.parse(this.unstored.get(key) ?? this.o.storage?.getItem(key) ?? "null"); } catch { return null; }
  }
  private read(key: string) {
    const request = parseRequest(this.json(key), this.o.now());
    return request?.op === "post" ? request : null;
  }
  private drop(key: string) {
    this.unstored.delete(key);
    try { this.o.storage?.removeItem(key); } catch { this.dropped.add(key); }
  }
  private stamps(): (Stamp | null)[] {
    const raw = this.json(this.names), list: unknown[] = Array.isArray(raw) ? raw : [];
    return [0, 1].map(seat => {
      const s = list[seat];
      return isObject(s) && typeof s.name === "string" && typeof s.at === "number" && Number.isSafeInteger(s.at) ? { name: s.name, at: s.at } : null;
    });
  }
  private stamp(seat: number, stamp: Stamp) {
    const all = this.stamps(); all[seat] = stamp;
    this.keep(this.names, JSON.stringify(all));
  }
}

export function connect(o: Pick<ArcadeOptions, "name" | "renamed" | "changed">): Arcade | null {
  if (!browserTag) return null;
  let storage: Storage | null = null;
  try { storage = localStorage; } catch { /* Storage blocked. */ }
  const arcade = new Arcade({ ...o, tag: browserTag, storage, fetch: (url, init) => globalThis.fetch(url, init), now: Date.now });
  const kick = () => void arcade.kick();
  addEventListener("online", kick); addEventListener("pageshow", kick);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) kick(); });
  kick();
  return arcade;
}

export const coursesFor = (track: Track, order: RunOrder, fast = false): Route[] => COURSES[track].filter((r: Route) => ordersFor(r).includes(order) && r.endsWith(FAST) === fast);

export function latestOnly() {
  let turn = 0;
  return async <T>(answer: Promise<T>, done: (value: T) => void, lost: (why: unknown) => void) => {
    const mine = ++turn;
    try { const value = await answer; if (mine === turn) done(value); }
    catch (e) { if (mine === turn) lost(e); }
  };
}
