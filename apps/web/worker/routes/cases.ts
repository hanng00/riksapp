/**
 * An ärende as one chat, for anyone: the report and the propositions and
 * motions it handles, from the model in D1, plus the debate from R2. Only
 * the protocol (first-round votes, wrong-button notes) is still fetched.
 * Rules live in @workspace/shared (`toCase`); this only reads.
 */
import { Hono } from "hono"
import { caseSources, committeeName, handledIn, toCase } from "@workspace/shared"
import { readDocuments, voteFacts } from "@workspace/store"
import type { AppEnv } from "../env.ts"
import { debateAbout } from "../debates.ts"
import { riksdagen } from "../riksdagen.ts"
import { TTL } from "../upstream.ts"

export const cases = new Hono<AppEnv>()

/** A report's dok_id; a proposition or motion opens the report that handles it. */
cases.get("/:dokId", async (c) => {
  const db = c.env.DB
  const one = async (id: string) => (await readDocuments(db, [id])).get(id)
  let report = await one(c.req.param("dokId"))
  if (report && report.dokument.doktyp !== "bet") {
    const bet = handledIn(report)
    report = bet ? await one(bet) : undefined
  }
  if (!report)
    return c.json({ error: "Inget utskott har behandlat det här än." }, 404)

  const src = caseSources(report)
  const voteIds = report.utskottsforslag.flatMap((p) => p.votering_id ?? [])
  const decided = report.uppgift.some((u) => u.kod === "beslutdatumtid")
  const [docs, votes, debate, protocolText] = await Promise.all([
    readDocuments(db, [...src.propositions.slice(0, 3), ...src.motions]),
    voteFacts(db, voteIds),
    src.protocol
      ? debateAbout(c.env.DATA, src.protocol.rm, report.dokument.dok_id)
      : null,
    decided && src.protocol
      ? riksdagen(c.executionCtx).text(src.protocol.id).catch(() => null)
      : null,
  ])
  const present = (ids: string[]) => ids.flatMap((id) => docs.get(id) ?? [])

  // Short: a browser must not keep a case across a deploy or a night's load.
  c.header("Cache-Control", `public, max-age=${TTL.minutes}`)
  return c.json(
    toCase({
      report,
      propositions: present(src.propositions.slice(0, 3)),
      motions: present(src.motions),
      votes,
      debate,
      protocolText,
      committee: committeeName(report.dokument.organ),
    })
  )
})
