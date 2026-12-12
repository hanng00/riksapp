/**
 * Partierna: how often each pair of parties took the same line in contested
 * votes, overall and per committee. Worked out from the pipeline's
 * party_vote facts on each read; the rules are `toPartyAgreement`'s.
 */
import { Hono } from "hono"
import { toPartyAgreement } from "@workspace/shared"
import { partyLines } from "@workspace/store"
import type { AppEnv } from "../env.ts"
import { TTL } from "../upstream.ts"

export const parties = new Hono<AppEnv>()

parties.get("/agreement", async (c) => {
  const lines = await partyLines(c.env.DB)
  // The facts change only when the pipeline loads new votes, at night.
  c.header("Cache-Control", `public, max-age=${TTL.hour}`)
  return c.json(toPartyAgreement(lines))
})
