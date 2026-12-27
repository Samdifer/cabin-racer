import type { Course } from "./course";
import { MPH, type SimEvent, type Sled } from "./sim";
import type { World } from "./world";

export type GoalKind = "points" | "gates" | "rings" | "jumps";
/** `value` is the score at the third checkpoint, or the best streak so far; `streak` is the one running now. */
export interface Goal { kind: GoalKind; value: number; streak: number; target: number; closed: boolean; won: boolean }
/** What one rider really did in this race or ride. It stops changing when that rider has finished. */
export interface Run {
  rescued: boolean; cleanCanyon: boolean; trickStreak: number; bestTrickStreak: number; goal: Goal;
  jumps: number; crashes: number; mistakes: number; hits: number;
  /** Seconds, m/s and m/s. */ air: number; speed: number; crash: number;
  trick: { name: string; points: number };
  /** Speed as this step began, before an impact takes it away. */ was: number;
  /** Tricks of the jump in progress, and a touchdown that still has to survive this step. */ move: string; paid: number; hang: number; due: "" | "air" | "landed" | "perfect";
}

/** For a perfect landing: every turn complete, and the nose within STRAIGHT radians of the way the sled is going. */
export const PERFECT = 500, STRAIGHT = 0.25;
/** Lake Launch counts points up to this many checkpoints from the start line, the line included. */
const LAKE = 1000, LAKE_GATE = 4;

const goal = (kind: GoalKind, target: number): Goal => ({ kind, value: 0, streak: 0, target, closed: false, won: false });
const most = (n: number) => Math.min(8, Math.max(1, Math.ceil(n * 0.75)));
export function goalFor(world: World, course: Course | null): Goal {
  if (course) return goal("rings", most(course.rings.length));
  if (world.level.id === "lake") return goal("points", LAKE);
  if (world.level.id === "canyon") return goal("jumps", 2);
  return goal("gates", most(world.track.gates.length - 1));
}
export const newRun = (g = goal("gates", 1)): Run => ({
  rescued: false, cleanCanyon: false, trickStreak: 0, bestTrickStreak: 0, goal: g, jumps: 0, crashes: 0, mistakes: 0, hits: 0,
  air: 0, speed: 0, crash: 0, trick: { name: "", points: 0 }, was: 0, move: "", paid: 0, hang: 0, due: "",
});

function broke(run: Run) { run.trickStreak = run.goal.streak = 0; run.due = ""; }
export function rescued(run: Run) { run.rescued = true; broke(run); }
/** Tom or the rangers were called. After a crash or a respawn that is part of the mistake already counted. */
export function called(s: Sled) { if (!s.buried && s.dead <= 0 && s.safe <= 0) s.run.mistakes++; rescued(s.run); }
function crashed(run: Run) { run.crashes++; run.crash = Math.max(run.crash, run.was); rescued(run); }
function step(g: Goal) {
  g.value = Math.max(g.value, ++g.streak); const now = !g.won && g.value >= g.target; g.won ||= now; return now;
}
export function best(run: Run, name: string, points: number) { if (points > run.trick.points) run.trick = { name, points }; }

/** The facts of one event, after its points have been paid. True when it decided the goal. */
export function note(e: SimEvent, laps: number): boolean {
  const { run } = e.sled, g = run.goal;
  switch (e.name) {
    case "trick": run.paid = (e.power > 1 ? run.paid : 0) + (e.paid ?? 0); run.move = e.what ?? "Trick"; if (e.power > 1) run.move += ` x${e.power}`; break;
    case "land": if (e.bad) { run.crashes++; run.mistakes++; broke(run); } break;
    case "landed": run.bestTrickStreak = Math.max(run.bestTrickStreak, ++run.trickStreak); best(run, run.move, run.paid + (e.paid ?? 0)); break;
    case "wreck": if (!e.blast) run.mistakes++; crashed(run); break;
    case "buried": case "short": case "long": run.mistakes++; crashed(run); break;
    case "rebuild": case "retry": rescued(run); break;
    case "missed": run.mistakes++; g.streak = 0; break;
    case "cleared": run.jumps++; return g.kind === "jumps" && step(g);
    case "gate":
      if (e.wide) { run.mistakes++; if (g.kind === "gates") g.streak = 0; }
      else if (g.kind === "gates" || g.kind === "rings") return step(g);
      if (g.kind !== "points" || g.closed || e.power < LAKE_GATE) break;
      g.value = e.sled.score; g.won = g.value >= g.target; return g.closed = true;
    case "finish": g.closed = true; run.cleanCanyon = g.kind === "jumps" && run.jumps >= 2 * laps && !run.rescued && !run.crashes; break;
  }
  return false;
}
export function gauge(s: Sled, v: number) {
  const { run } = s, g = run.goal; if (v > run.speed && s.dead <= 0 && s.fell <= 0) run.speed = v;
  if (g.kind === "points" && !g.closed && g.value !== s.score) g.value = s.score;
}

const UNIT: Record<GoalKind, string> = { points: "pts by checkpoint 3", gates: "clean gates in a row", rings: "rings in a row", jumps: "canyon jumps in a row" };
const count = (n: number) => n.toLocaleString("en-US");
export const goalName = (g: Goal) => `${count(g.target)} ${UNIT[g.kind]}`;
export function goalText(g: Goal, before: number) {
  if (g.won) return `Goal! ${count(g.value)} ${UNIT[g.kind]}`;
  if (g.closed) return `Goal missed · ${count(g.value)} of ${goalName(g)}`;
  return `Goal ${count(g.kind === "points" ? g.value : g.streak)} of ${goalName(g)}${before ? ` · Best ${count(before)}` : ""}`;
}
export function goalStat(g: Goal, before: number) {
  if (!g.closed) return `${count(g.value)} · Not finished`;
  return `${g.won ? "Won" : "Missed"} · ${count(g.value)}${g.value > before ? " · New best" : before ? ` · Best ${count(before)}` : ""}`;
}

export interface Award { title: string; stats: string[]; winners: number[] }
/** Six awards between the riders given. Figures that read the same are a tie, and what nobody did has no winner. */
export function awards(riders: { run: Run; done: number }[]): Award[] {
  const give = (title: string, value: (r: Run) => number, stat: (r: Run, v: number) => string): Award => {
    const values = riders.map(r => Math.round(value(r.run))), top = Math.max(0, ...values);
    return { title, stats: riders.map((r, i) => (values[i] > 0 ? stat(r.run, values[i]) : "–")), winners: top ? values.flatMap((v, i) => (v === top ? [i] : [])) : [] };
  };
  const slips = riders.map(({ run, done }) => (done ? Math.max(run.mistakes, Number(run.rescued)) : Infinity)), least = Math.min(...slips);
  return [
    give("Biggest Air", r => r.air * 100, (_, v) => `${(v / 100).toFixed(2)} s`),
    give("Fastest Speed", r => r.speed * MPH, (_, v) => `${v} mph`),
    give("Most Snowball Hits", r => r.hits, (_, v) => String(v)),
    give("Best Trick", r => r.trick.points, (r, v) => `${r.trick.name} +${count(v)}`),
    { title: "Cleanest Driver", stats: slips.map(n => (n === Infinity ? "DNF" : n ? `${n} mistake${n > 1 ? "s" : ""}` : "No mistakes")), winners: least < Infinity ? slips.flatMap((n, i) => (n === least ? [i] : [])) : [] },
    give("Most Spectacular Crash", r => r.crash * MPH, (_, v) => `${v} mph`),
  ];
}
