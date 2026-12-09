/**
 * Everything one MP asked one minister, as a DM: written questions with
 * their written answers, interpellations with the minister's speech.
 */
import { Hono } from "hono"
import { z } from "zod"
import {
  answerRef,
  dmPair,
  interpellationDebateRef,
  toDmQuestion,
  type Dm,
} from "@workspace/shared"
import type { AppContext, AppEnv } from "../env.ts"
import { debateAbout } from "../debates.ts"
import { riksdagen } from "../riksdagen.ts"
import { TTL, cachedJson } from "../upstream.ts"

export const dms = new Hono<AppEnv>()

/** The most questions a DM shows: each is two or three fetches. */
const MAX_QUESTIONS = 8

dms.get("/:dokId", async (c) => {
  const api = riksdagen(c.executionCtx)
  const dokId = c.req.param("dokId")
  const first = await api.status(dokId)
  if (!first || !["fr", "ip"].includes(first.dokument.doktyp))
    return c.json(
      { error: "Ingen fråga eller interpellation med det id:t" },
      404
    )

  return cachedJson(c.req.url, TTL.hour, c.executionCtx, async () => {
    const { asker, minister } = dmPair(first)
    const ids = [
      ...new Set([dokId, ...(await samePair(c, asker.id, minister.id))]),
    ]
    const questions = await Promise.all(
      ids.slice(0, MAX_QUESTIONS).map(async (id) => {
        const q = id === dokId ? first : await api.status(id)
        if (!q) return null
        const answer = answerRef(q)
        const ip = interpellationDebateRef(q)
        return toDmQuestion(
          q,
          answer ? await api.status(answer) : null,
          ip ? await debateAbout(c.env.DATA, ip.rm, q.dokument.dok_id) : null
        )
      })
    )
    const dm: Dm = {
      asker,
      minister,
      questions: questions
        .filter((q) => q !== null)
        .sort((a, b) => a.date.localeCompare(b.date)),
    }
    return dm
  })
})

/** Other questions from the same MP to the same minister, newest first, from the index. */
async function samePair(c: AppContext, askerId: string, ministerId: string) {
  if (!askerId || !ministerId) return []
  try {
    const { results } = await c.env.SEARCH.prepare(
      "SELECT id FROM docs WHERE from_id = ? AND to_id = ? ORDER BY date DESC LIMIT ?"
    )
      .bind(askerId, ministerId, MAX_QUESTIONS)
      .all()
    return z
      .array(z.object({ id: z.string() }))
      .parse(results)
      .map((r) => r.id)
  } catch (e) {
    // Before the first nightly run there is no index: show the one question.
    console.warn("search index unavailable", e)
    return []
  }
}
