/** An MP's phone: who they are, their chat list, votes and motions. Live. */
import { Hono } from "hono"
import {
  chatHeader,
  DebateSummary,
  debateIndexKey,
  toAccount,
  voteringId,
  type InboxItem,
  type Post,
  type Reaction,
} from "@workspace/shared"
import { memberLines } from "@workspace/store"
import { z } from "zod"
import { riksmoteOf, type AppContext, type AppEnv } from "../env.ts"
import { riksdagen } from "../riksdagen.ts"

export const accounts = new Hono<AppEnv>()

const notFound = { error: "No MP with that id" } as const

accounts.get("/", async (c) => {
  const people = await riksdagen(c.executionCtx).people()
  const byName = new Intl.Collator("sv").compare
  const list = people
    .sort(
      (a, b) =>
        byName(a.efternamn, b.efternamn) ||
        byName(a.tilltalsnamn, b.tilltalsnamn)
    )
    .map((p) => toAccount(p))
  c.header("Cache-Control", "public, max-age=3600")
  return c.json(list)
})

accounts.get("/:iid", async (c) => {
  const p = await riksdagen(c.executionCtx).person(c.req.param("iid"))
  return p ? c.json(toAccount(p, riksmoteOf(c))) : c.json(notFound, 404)
})

/**
 * One row per debate the MP spoke in, newest first. The list is live; faces
 * and the last message come from the nightly summary where it has the debate.
 */
accounts.get("/:iid/inbox", async (c) => {
  const rm = riksmoteOf(c)
  const [speeches, summaries] = await Promise.all([
    riksdagen(c.executionCtx).speechesBy(rm, c.req.param("iid")),
    debateSummaries(c, rm),
  ])
  const chats = new Map<string, InboxItem>()
  for (const s of speeches) {
    const { id, kind, title, date, bet } = chatHeader(s)
    const row = chats.get(id)
    if (row) row.ownMessages++
    else
      chats.set(id, {
        id,
        kind,
        title,
        date,
        bet,
        ownMessages: 1,
        summary: summaries.get(id),
      })
  }
  const inbox = [...chats.values()].sort((a, b) => b.date.localeCompare(a.date))
  return c.json(inbox)
})

async function debateSummaries(c: AppContext, rm: string) {
  const obj = await c.env.DATA.get(debateIndexKey(rm))
  const list = obj ? z.array(DebateSummary).parse(await obj.json()) : []
  return new Map(list.map((d) => [d.id, d]))
}

/**
 * Every vote the MP cast, against the line of the party they sat for that
 * day. The line and who broke it are the pipeline's facts (party_vote and
 * deviation); a vote held today has none until tonight's load.
 */
accounts.get("/:iid/reactions", async (c) => {
  const iid = c.req.param("iid")
  const rm = riksmoteOf(c)
  const api = riksdagen(c.executionCtx)
  const person = await api.person(iid)
  if (!person) return c.json(notFound, 404)

  const [votes, lines] = await Promise.all([
    api.votesBy(rm, iid),
    memberLines(c.env.DB, iid),
  ])
  const reactions: Reaction[] = votes
    .map((v) => {
      const fact = lines.get(voteringId(v.votering_id) ?? "")
      return {
        dok: v.dok_id,
        bet: v.beteckning,
        punkt: v.punkt,
        date: v.systemdatum.slice(0, 10),
        vote: v.rost,
        partyLine: fact?.line ?? null,
        rebel: fact?.deviated ?? false,
      }
    })
    .sort((a, b) => b.date.localeCompare(a.date))
  return c.json(reactions)
})

/** Motions the MP signed, newest first. */
accounts.get("/:iid/posts", async (c) => {
  const iid = c.req.param("iid")
  const motions = await riksdagen(c.executionCtx).motionsBy(riksmoteOf(c), iid)
  const posts: Post[] = motions
    .map((m) => {
      const signers = (m.dokintressent?.intressent ?? []).filter(
        (i) => i.roll === "undertecknare"
      )
      return {
        id: m.dok_id,
        title: m.titel,
        date: m.datum.slice(0, 10),
        type: m.subtyp ?? "",
        firstSigner: signers[0]?.intressent_id === iid,
        signers: signers.length,
        url: `https://www.riksdagen.se/sv/dokument-och-lagar/dokument/motion/_${m.dok_id}/`,
      }
    })
    .sort((a, b) => b.date.localeCompare(a.date))
  return c.json(posts)
})
