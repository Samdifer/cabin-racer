import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";
import { BADGES, SPECIES, TRACKS } from "./contract";

export const oneOf = <T extends string>(names: readonly T[]) => v.union(...names.map(n => v.literal(n)));
export const seat = v.union(v.literal(0), v.literal(1));
export const find = { track: oneOf(TRACKS), species: oneOf(SPECIES) };

/** Convex sorts all columns of an index in the same direction. Negated values sort high scores first. */
export default defineSchema({
  riders: defineTable({
    owner: v.string(), seat, name: v.string(), editedAt: v.number(),
    badges: v.array(oneOf(BADGES)), badgesRank: v.number(),
    finds: v.array(v.object(find)), rod: v.union(v.literal(0), v.literal(1), v.literal(2)),
  })
    .index("by_owner", ["owner", "seat"])
    .index("by_badges", ["badgesRank"]),
  bests: defineTable({ rider: v.id("riders"), board: v.string(), timeMs: v.number(), points: v.number(), pointsRank: v.number() })
    .index("by_rider", ["rider", "board"])
    .index("by_time", ["board", "timeMs", "pointsRank"])
    .index("by_points", ["board", "pointsRank", "timeMs"]),
});
