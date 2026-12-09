/**
 * A debate as a chat, seen from one MP's phone, with how the chamber then
 * voted on the report. The whole debate comes from R2 once the nightly job
 * has stored it; until then, the MP's speeches and the ones right before and
 * after each are fetched live (`complete: false`).
 */
import { Hono } from "hono"
import {
  beteckningOf,
  chamberVotes,
  chatHeader,
  chatId,
  Debate,
  debateKey,
  toMessages,
  type Chat,
  type RawSpeech,
} from "@workspace/shared"
import { riksmoteOf, type AppContext, type AppEnv } from "../env.ts"
import { riksdagen } from "../riksdagen.ts"

export const chats = new Hono<AppEnv>()

chats.get("/:iid/chats/:chatId", async (c) => {
  const { iid, chatId: id } = c.req.param()
  const rm = riksmoteOf(c)

  const debate =
    (await storedDebate(c, rm, id)) ?? (await liveDebate(c, rm, iid, id))
  if (!debate) return c.json({ error: "No such chat for this MP" }, 404)

  const votes =
    debate.kind === "group" && debate.bet
      ? (
          await riksdagen(c.executionCtx).reportVotes(
            rm,
            beteckningOf(debate.bet)
          )
        ).filter((v) => v.dok_id === debate.bet)
      : []
  const chat: Chat = { ...debate, votes: chamberVotes(votes) }
  return c.json(chat)
})

async function storedDebate(c: AppContext, rm: string, id: string) {
  const obj = await c.env.DATA.get(debateKey(rm, id))
  return obj && { ...Debate.parse(await obj.json()), complete: true }
}

/** The MP's speeches plus the one before and after each: who they answered, who answered them. */
async function liveDebate(c: AppContext, rm: string, iid: string, id: string) {
  const api = riksdagen(c.executionCtx)
  const own = (await api.speechesBy(rm, iid)).filter(
    (s) => chatId(s.dok_id, s.avsnittsrubrik) === id
  )
  const first = own[0]
  if (!first) return null

  const numbers = new Set(
    own.flatMap((s) => [
      s.anforande_nummer - 1,
      s.anforande_nummer,
      s.anforande_nummer + 1,
    ])
  )
  const fetched = await Promise.all(
    [...numbers].filter((n) => n > 0).map((n) => api.speech(first.dok_id, n))
  )
  const speeches = fetched.filter(
    (s): s is RawSpeech => s?.avsnittsrubrik === first.avsnittsrubrik
  )
  return {
    ...chatHeader(first),
    messages: toMessages(speeches),
    complete: false,
  }
}
