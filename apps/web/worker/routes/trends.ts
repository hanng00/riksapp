/**
 * Trender, as apps/pipeline builds it each night into R2. Until a night has
 * (a fresh bucket, local dev), worked out here on the read instead.
 *
 * /trends        every curated term, by month
 * /trends/:id    one term's documents, newest first, with their parties
 */
import { Hono } from "hono"
import {
  buildTrends,
  summarise,
  trendItem,
  trendKey,
  TREND_TERMS,
  TRENDS_FROM,
  trendsIndexKey,
} from "@workspace/shared"
import { partyDocTotals, trendRows } from "@workspace/store"
import type { AppEnv } from "../env.ts"

export const trends = new Hono<AppEnv>()

const thisMonth = () => new Date().toISOString().slice(0, 7)

/** The stored JSON as the response, or null when the night has not run. */
async function stored(bucket: R2Bucket, key: string) {
  const o = await bucket.get(key)
  return o
    ? new Response(o.body, {
        headers: {
          "Content-Type": "application/json",
          "Cache-Control": "public, max-age=3600",
          "X-Trends": "nightly",
        },
      })
    : null
}

trends.get("/", async (c) => {
  const hit = await stored(c.env.DATA, trendsIndexKey)
  if (hit) return hit
  const db = c.env.DB
  const { overview } = await buildTrends(
    (t) => trendRows(db, t),
    await partyDocTotals(db),
    thisMonth()
  )
  c.header("Cache-Control", "public, max-age=3600")
  c.header("X-Trends", "live")
  return c.json(overview)
})

trends.get("/:id", async (c) => {
  const t = TREND_TERMS.find((x) => x.id === c.req.param("id"))
  if (!t) return c.json({ error: "no such trend" }, 404)
  const hit = await stored(c.env.DATA, trendKey(t.id))
  if (hit) return hit
  const items = (await trendRows(c.env.DB, t))
    .map(trendItem)
    .sort((a, b) => b.date.localeCompare(a.date))
  c.header("Cache-Control", "public, max-age=3600")
  c.header("X-Trends", "live")
  return c.json({
    summary: summarise(t, items, { from: TRENDS_FROM, to: thisMonth() }),
    items,
  })
})
