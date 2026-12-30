/** A member's or minister's portrait, from Riksdagen, by intressent_id. */
import { Hono } from "hono"
import type { AppEnv } from "../env.ts"
import { riksdagen } from "../riksdagen.ts"
import { cachedFetch, TTL } from "../upstream.ts"

export const photo = new Hono<AppEnv>()

photo.get("/:iid{[0-9]+}/:size{192|max}", async (c) => {
  const person = await riksdagen(c.executionCtx).person(c.req.param("iid"))
  const url =
    c.req.param("size") === "max" ? person?.bild_url_max : person?.bild_url_192
  if (!url) return c.json({ error: "Ingen bild." }, 404)
  const image = await cachedFetch(url, TTL.forever, c.executionCtx)
  return new Response(image.body, {
    headers: {
      "Content-Type": image.headers.get("Content-Type") ?? "image/jpeg",
      "Cache-Control": `public, max-age=${TTL.day}`,
    },
  })
})
