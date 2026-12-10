/**
 * Everything one MP asked one minister, as a DM: written questions with
 * their written answers, interpellations with the minister's speech. All
 * from the model in D1, and the debates in R2.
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
import { readDocuments } from "@workspace/store"
import type { AppContext, AppEnv } from "../env.ts"
import { debateAbout } from "../debates.ts"
import { TTL } from "../upstream.ts"

export const dms = new Hono<AppEnv>()

/** The most questions a DM shows. */
const MAX_QUESTIONS = 8

dms.get("/:dokId", async (c) => {
  const db = c.env.DB
  const dokId = c.req.param("dokId")
  const first = (await readDocuments(db, [dokId])).get(dokId)
  if (!first || !["fr", "ip"].includes(first.dokument.doktyp))
    return c.json(
      { error: "Ingen fråga eller interpellation med det id:t" },
      404
    )

  const { asker, minister } = dmPair(first)
  const ids = [
    ...new Set([dokId, ...(await samePair(c, asker.id, minister.id))]),
  ].slice(0, MAX_QUESTIONS)
  const questions = await readDocuments(db, ids)
  const answers = await readDocuments(
    db,
    [...questions.values()].flatMap((q) => answerRef(q) ?? [])
  )
  const dm: Dm = {
    asker,
    minister,
    questions: (
      await Promise.all(
        ids.flatMap((id) => questions.get(id) ?? []).map(async (q) => {
          const answer = answerRef(q)
          const ip = interpellationDebateRef(q)
          return toDmQuestion(
            q,
            (answer ? answers.get(answer) : undefined) ?? null,
            ip ? await debateAbout(c.env.DATA, ip.rm, q.dokument.dok_id) : null
          )
        })
      )
    ).sort((a, b) => a.date.localeCompare(b.date)),
  }
  c.header("Cache-Control", `public, max-age=${TTL.minutes}`)
  return c.json(dm)
})

/** Other questions from the same MP to the same minister, newest first, from the index. */
async function samePair(c: AppContext, askerId: string, ministerId: string) {
  if (!askerId || !ministerId) return []
  try {
    const { results } = await c.env.DB.prepare(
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
