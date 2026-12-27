import { expect, test } from "bun:test";
import { Mishaps } from "../src/mishaps";

type Kind = "wreck" | "buried" | "blast" | "tow";
function rider() {
  const m = new Mishaps(); let now = 0, lines = 0;
  const chance = () => { if (m.due) { m.spoke(); lines++; } };
  const crash = () => { m.crash(); chance(); }, tow = () => { m.tow(now); chance(); }, free = () => { chance(); m.settle(false, now); };
  const pass = (seconds: number, trouble: boolean) => { for (let t = 0; t < seconds; t += 0.05) { now += 0.05; m.settle(trouble, now); } };
  const incident = (kind: Kind) => {
    lines = 0; if (kind !== "tow") { crash(); pass(2, true); } if (kind === "blast" || kind === "tow") { tow(); pass(2, true); }
    free(); return lines;
  };
  return { m, crash, tow, free, pass, incident, take: () => { const n = lines; lines = 0; return n; } };
}

test.each<Kind>(["wreck", "buried", "blast", "tow"])("over and over %s: one line in the first and the fifth, none in between", kind => {
  const r = rider(), said: number[] = []; for (let k = 0; k < 12; k++) { said.push(r.incident(kind)); r.pass(1, false); }
  expect(said).toEqual([1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0]);
});

test("different kinds share one count, and each rider has their own", () => {
  const a = rider(), b = rider(), mix: Kind[] = ["wreck", "buried", "blast", "tow", "blast", "tow", "buried", "tow"], seen: number[][] = [[], []];
  mix.forEach((kind, k) => { seen[0].push(a.incident(kind)); a.pass(5, false); if (k % 2) { seen[1].push(b.incident(kind)); b.pass(5, false); } });
  expect(seen).toEqual([[1, 0, 0, 0, 1, 0, 0, 0], [1, 0, 0, 0]]);
});

test("a tow soon after a crash is still that crash, a later one is not, and neither is a tow after a finished rescue", () => {
  const spoken = (gap: number, first: Kind) => { const r = rider(); r.incident(first); r.pass(gap, false); r.incident("tow"); const said = [0, 1, 2].map(() => { r.pass(9, false); return r.incident("wreck"); }); return said.indexOf(1); };
  expect(spoken(2, "wreck")).toBe(-1); expect(spoken(6, "wreck")).toBe(2); expect(spoken(1, "blast")).toBe(2);
});

test("a line that had to wait comes at the next chance, and leaving in the middle ends the incident", () => {
  const m = new Mishaps(); m.crash(); expect(m.due).toBe(true); m.settle(false, 1); m.crash(); expect(m.due).toBe(true); m.spoke(); expect(m.due).toBe(false);
  m.leave(); for (let k = 0; k < 3; k++) { m.crash(); expect(m.due).toBe(false); m.leave(); } m.crash(); expect(m.due).toBe(true);
});
