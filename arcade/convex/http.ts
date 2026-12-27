import { httpRouter } from "convex/server";
import { internal } from "./_generated/api";
import { type ActionCtx, env, httpAction } from "./_generated/server";
import { bearerMatches } from "./bearer";
import { type AchievementsReply, type ArcadeRequest, type BoardReply, type MeReply, parseCall, type PostReply } from "./contract";

const MAX_BODY_BYTES = 4096;
const reply = (status: number, body: object) => new Response(JSON.stringify(body), {
  status, headers: { "Content-Type": "application/json", "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" },
});

async function readJson(request: Request): Promise<unknown> {
  if (request.headers.get("Content-Type")?.split(";")[0].trim().toLowerCase() !== "application/json") return undefined;
  if (Number(request.headers.get("Content-Length")) > MAX_BODY_BYTES) return undefined;
  const body = await request.arrayBuffer();
  if (body.byteLength > MAX_BODY_BYTES) return undefined;
  try { return JSON.parse(new TextDecoder().decode(body)); }
  catch { return undefined; }
}

function answer(ctx: ActionCtx, owner: string, request: ArcadeRequest): Promise<MeReply | PostReply | BoardReply | AchievementsReply> {
  if (request.op === "me") return ctx.runQuery(internal.records.me, { owner });
  if (request.op === "post") return ctx.runMutation(internal.records.post, { owner, seat: request.seat, name: request.name, event: request.event });
  if (request.order === "achievements") return ctx.runQuery(internal.records.achievements, { owner });
  return ctx.runQuery(internal.records.board, { owner, order: request.order, track: request.track, route: request.route });
}

const http = httpRouter();
http.route({
  path: "/arcade",
  method: "POST",
  handler: httpAction(async (ctx, request) => {
    try {
      const secret = env.ARCADE_SERVER_SECRET;
      if (!secret) return reply(503, { error: "unavailable" });
      if (!await bearerMatches(request.headers.get("Authorization"), secret)) return reply(401, { error: "unauthorized" });
      const call = parseCall(await readJson(request), Date.now());
      return call ? reply(200, await answer(ctx, call.owner, call.request)) : reply(400, { error: "invalid" });
    } catch {
      console.error("Arcade request failed");
      return reply(500, { error: "unavailable" });
    }
  }),
});
export default http;
