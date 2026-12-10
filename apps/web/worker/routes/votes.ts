/**
 * "Se röster": how every member voted in one vote, from the model that
 * apps/pipeline loads into D1.
 */
import { Hono } from "hono"
import { voteringId } from "@workspace/domain"
import { toVoteDetail } from "@workspace/shared"
import { voteDetail } from "@workspace/store"
import type { AppEnv } from "../env.ts"
import { TTL } from "../upstream.ts"

export const votes = new Hono<AppEnv>()

votes.get("/:voteId", async (c) => {
  const id = voteringId(c.req.param("voteId"))
  const detail = id ? await voteDetail(c.env.DB, id) : null
  if (!detail) return c.json({ error: "Ingen omröstning med det id:t" }, 404)
  // A held vote never changes.
  c.header("Cache-Control", `public, max-age=${TTL.day}`)
  return c.json(toVoteDetail(detail))
})
