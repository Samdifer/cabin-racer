import { expect, test } from "bun:test";
import { skip, songOf, turn } from "../src/radio";
import { restore } from "../src/ui";
const list = [["a", "Rock"], ["b", "Rock"], ["c", "Surf"]].map(([id, station]) => ({ id, title: id, artist: "", station }));
test("stations go round, and the game's own score is one of them", () => {
  const seen = [""]; for (let i = 0; i < 3; i++) seen.push(turn(seen[i], 1, list)); expect(seen.map(id => songOf(id, list)?.station ?? "")).toEqual(["", "Rock", "Surf", ""]);
  expect(turn("", -1, list)).toBe("c"); expect(["a", "b"]).toContain(turn("c", -1, list)); expect(turn("", 1, [])).toBe("");
});
test("songs go round within their station, and a song that is gone means the score", () => {
  expect([skip("a", 1, list), skip("b", 1, list), skip("a", -1, list), skip("gone", 1, list), skip("", 1, list)]).toEqual(["b", "a", "b", "", ""]);
  expect(restore({ settings: { radio: "gone" } }).settings.radio).toBe(""); expect(restore({ settings: { radio: 3 } }).settings.radio).toBe("");
});
