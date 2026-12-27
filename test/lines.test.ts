import { expect, test } from "bun:test";
import { existsSync, statSync } from "node:fs";
import text from "../src/lines.json";
import { angler, buttons, pick, verdict, VOICES } from "../src/lines";
const said = Object.entries(text as Record<string, string>), root = `${import.meta.dir}/..`, file = (id: string) => `${root}/assets/voices/${id}.mp3`;
test("every line is recorded, and nothing else is", () => {
  expect(said.filter(([id]) => !existsSync(file(id)) || statSync(file(id)).size < 1500).map(([id]) => id)).toEqual([]);
  const extra = [...new Bun.Glob("*.mp3").scanSync(`${root}/assets/voices`)].map(f => f.slice(0, -4).replace(/\.h$/, "")).filter(id => !(id in text)); expect(extra).toEqual([]);
});
test("speakers are known, and Tom Collins is always both names", () => { for (const [id, t] of said) { expect(VOICES[id.split(".")[0]]).toBeDefined(); expect(t.replaceAll("Tom Collins", "")).not.toMatch(/\bTom\b/); } });
test("every line the game asks for exists", async () => {
  const code = (await Promise.all(["main", "school", "lines"].map(f => Bun.file(`${root}/src/${f}.ts`).text()))).join("\n"), keys = new Set([...code.matchAll(new RegExp(`["\`]((?:${Object.keys(VOICES).join("|")})\\.[a-z][\\w.]*)["\`]`, "g"))].map(m => m[1]).filter(k => !k.endsWith(".")));
  expect(keys.size).toBeGreaterThan(40); for (const k of keys) expect(() => pick(k)).not.toThrow();
});
test("buttons are filled in", () => { const names = { go: "R2", steer: "stick", brake: "L2", drift: "R1", boost: "X", call: "Y" } as unknown as Parameters<typeof buttons>[1]; for (const [, t] of said) expect(buttons(t, names)).not.toMatch(/[{}]|undefined/); });
test("a line is not said twice running", () => { let was = ""; for (let i = 0; i < 40; i++) { const { id } = pick("tom.tip"); expect(id).not.toBe(was); was = id; } });
test("the verdict fits the place", () => {
  expect(verdict(1, 1).id).toStartWith("tom.solo"); expect(verdict(1, 8).id).toStartWith("tom.win"); expect(verdict(3, 8).id).toStartWith("tom.podium");
  for (let i = 0; i < 40; i++) { expect(verdict(6, 8).id).not.toBe("tom.lost.2"); expect(verdict(8, 8).id).not.toBe("tom.lost.1"); }
});
test("an angler's own words are found", () => { const [id, t] = said.find(([k]) => k.startsWith("fisher.fish"))!; expect(angler(t)?.id).toBe(id); expect(angler("Nothing of the kind.")).toBeNull(); });
