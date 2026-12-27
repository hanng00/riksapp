/**
 * What an MP asked a minister: written questions with their written answers,
 * interpellations with the minister's speech. From the model in D1, and the
 * debates in R2.
 */
import {
  answerRef,
  dmPair,
  interpellationDebateRef,
  toDmQuestion,
  type Dm,
} from "@workspace/shared"
import { readDocuments, samePair } from "@workspace/store"
import type { Bindings } from "./env.ts"
import { debateAbout } from "./debates.ts"

/**
 * The question, and the same MP's latest others to the same minister, at
 * most `limit` in all: the one asked for, then the newest; null when `dokId` is not a question.
 */
export async function loadQuestions(
  env: Pick<Bindings, "DB" | "DATA">,
  dokId: string,
  limit: number
): Promise<Dm | null> {
  const db = env.DB
  const first = (await readDocuments(db, [dokId])).get(dokId)
  if (!first || !["fr", "ip"].includes(first.dokument.doktyp)) return null

  const { asker, minister } = dmPair(first)
  const others =
    asker.id && minister.id && limit > 1
      ? await samePair(db, asker.id, minister.id, limit)
      : []
  const ids = [...new Set([dokId, ...others])].slice(0, limit)
  const questions = await readDocuments(db, ids)
  const answers = await readDocuments(
    db,
    [...questions.values()].flatMap((q) => answerRef(q) ?? [])
  )
  const read = await Promise.all(
    // readDocuments keeps the order of `ids`.
    [...questions.values()].map(async (q) => {
      const answer = answerRef(q)
      const debate = interpellationDebateRef(q)
      return toDmQuestion(
        q,
        (answer ? answers.get(answer) : undefined) ?? null,
        debate
          ? await debateAbout(env.DATA, debate.rm, q.dokument.dok_id)
          : null
      )
    })
  )
  return { asker, minister, questions: read }
}
