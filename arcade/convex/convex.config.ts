import { defineApp } from "convex/server";
import { v } from "convex/values";

export default defineApp({ env: { ARCADE_SERVER_SECRET: v.string() } });
