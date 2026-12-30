/**
 * Trender, as apps/pipeline builds it each night into R2. Until a night has
 * (a fresh bucket, local dev), worked out here on the read instead.
 */
import { Hono } from "hono"
import { buildTrends, trendsKey } from "@workspace/shared"
import { trendReads } from "@workspace/store"
import { stockholmDay } from "../clock.ts"
import type { AppEnv } from "../env.ts"

export const trends = new Hono<AppEnv>()

trends.get("/", async (c) => {
  c.header("Cache-Control", "public, max-age=3600")
  const stored = await c.env.DATA.get(trendsKey)
  if (stored)
    return c.body(stored.body, 200, { "Content-Type": "application/json" })
  return c.json(await buildTrends(trendReads(c.env.DB), stockholmDay()))
})
