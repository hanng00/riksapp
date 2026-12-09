/** MP portraits, proxied and cached so the app only loads from its own origin. */
import { Hono } from "hono"
import { riksdagen } from "../riksdagen.ts"
import { cachedFetch, TTL } from "../upstream.ts"
import type { AppEnv } from "../env.ts"

export const photos = new Hono<AppEnv>()

const SIZES = {
  "80": "bild_url_80",
  "192": "bild_url_192",
  max: "bild_url_max",
} as const

photos.get("/:iid/:size", async (c) => {
  const field = SIZES[c.req.param("size") as keyof typeof SIZES]
  if (!field) return c.json({ error: "Size must be 80, 192 or max" }, 400)

  const person = await riksdagen(c.executionCtx).person(c.req.param("iid"))
  const src = person?.[field]
  if (!src) return c.json({ error: "No photo for that MP" }, 404)

  const res = await cachedFetch(src, TTL.forever, c.executionCtx)
  return new Response(res.body, res)
})
