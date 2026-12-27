import { v } from "convex/values";
import type { Doc } from "./_generated/dataModel";
import { internalMutation, internalQuery, type QueryCtx } from "./_generated/server";
import {
  type AchievementsReply, advance, beats, BOARD_SIZE, boardKey, type BoardReply, type MeReply, ordersFor, type PostReply, ROUTES, type Seat,
} from "./contract";
import { find, oneOf, seat } from "./schema";

const course = { track: find.track, route: oneOf(ROUTES) };
const event = v.union(
  v.object({ kind: v.literal("name"), editedAt: v.number() }),
  v.object({ kind: v.literal("finish"), ...course, timeMs: v.number(), points: v.number() }),
  v.object({ kind: v.literal("discover"), ...find }),
  v.object({ kind: v.literal("upgrade"), rod: v.union(v.literal(1), v.literal(2)) }),
);

const riderAt = (ctx: QueryCtx, owner: string, seat: Seat) =>
  ctx.db.query("riders").withIndex("by_owner", q => q.eq("owner", owner).eq("seat", seat)).unique();
const mine = (rider: Doc<"riders">, viewer: string) => rider.owner === viewer ? { seat: rider.seat } : {};

export const me = internalQuery({
  args: { owner: v.string() },
  handler: async (ctx, { owner }): Promise<MeReply> => {
    const profile = async (seat: Seat) => {
      const rider = await riderAt(ctx, owner, seat);
      return rider && { name: rider.name, editedAt: rider.editedAt, badges: rider.badges };
    };
    return { riders: [await profile(0), await profile(1)] };
  },
});

export const board = internalQuery({
  args: { owner: v.string(), order: oneOf(["time", "points"]), ...course },
  handler: async (ctx, { owner, order, track, route }): Promise<BoardReply> => {
    const key = boardKey(order, track, route), bests = ctx.db.query("bests");
    const top = await (order === "time"
      ? bests.withIndex("by_time", q => q.eq("board", key))
      : bests.withIndex("by_points", q => q.eq("board", key))).take(BOARD_SIZE);
    const rows = await Promise.all(top.map(async ({ rider: id, timeMs, points }) => {
      const rider = await ctx.db.get("riders", id);
      return rider ? [{ name: rider.name, points, timeMs, ...mine(rider, owner) }] : [];
    }));
    return { rows: rows.flat() };
  },
});

export const achievements = internalQuery({
  args: { owner: v.string() },
  handler: async (ctx, { owner }): Promise<AchievementsReply> => {
    const top = await ctx.db.query("riders").withIndex("by_badges", q => q.lt("badgesRank", 0)).take(BOARD_SIZE);
    return { rows: top.map(rider => ({ name: rider.name, badges: rider.badges, ...mine(rider, owner) })) };
  },
});

export const post = internalMutation({
  args: { owner: v.string(), seat, name: v.string(), event },
  handler: async (ctx, { owner, seat, name, event }): Promise<PostReply> => {
    const before = await riderAt(ctx, owner, seat), after = advance(before, name, event);
    const state = { name: after.name, editedAt: after.editedAt, badges: after.badges, badgesRank: 0 - after.badges.length, finds: after.finds, rod: after.rod };
    if (before && after !== before) await ctx.db.patch("riders", before._id, state);
    const rider = before?._id ?? await ctx.db.insert("riders", { owner, seat, ...state });
    if (event.kind !== "finish") return { ok: true };

    const { track, route, timeMs, points } = event, run = { timeMs, points, pointsRank: 0 - points };
    for (const order of ordersFor(route)) {
      const board = boardKey(order, track, route);
      const old = await ctx.db.query("bests").withIndex("by_rider", q => q.eq("rider", rider).eq("board", board)).unique();
      if (!old) await ctx.db.insert("bests", { rider, board, ...run });
      else if (beats(order, run, old)) await ctx.db.patch("bests", old._id, run);
    }
    return { ok: true };
  },
});
