/**
 * An ärende as one chat, for anyone: the report and everything linked to
 * it, assembled from Riksdagen's document links plus the debate from R2.
 * Rules live in @workspace/shared (`toCase`); this only fetches.
 */
import { Hono } from "hono"
import {
  caseSources,
  committeeName,
  handledIn,
  toCase,
  type RawDocStatus,
} from "@workspace/shared"
import type { AppEnv } from "../env.ts"
import { debateAbout } from "../debates.ts"
import { riksdagen } from "../riksdagen.ts"
import { TTL, cachedJson } from "../upstream.ts"

export const cases = new Hono<AppEnv>()

/** A report's dok_id; a proposition or motion opens the report that handles it. */
cases.get("/:dokId", async (c) => {
  const api = riksdagen(c.executionCtx)
  let report = await api.status(c.req.param("dokId"))
  if (report && report.dokument.doktyp !== "bet") {
    const bet = handledIn(report)
    report = bet ? await api.status(bet) : null
  }
  if (!report)
    return c.json({ error: "Inget utskott har behandlat det här än." }, 404)
  const found: RawDocStatus = report

  const decided = !!found.dokuppgift.find((u) => u.kod === "beslutdatumtid")
  return cachedJson(
    c.req.url,
    decided ? TTL.day : TTL.hour,
    c.executionCtx,
    async () => {
      const src = caseSources(found)
      const present = (docs: (RawDocStatus | null)[]) =>
        docs.filter((d): d is RawDocStatus => d !== null)
      const [propositions, motions, debate, protocolText] = await Promise.all([
        Promise.all(src.propositions.slice(0, 3).map(api.status)).then(present),
        Promise.all(src.motions.map(api.status)).then(present),
        src.protocol
          ? debateAbout(c.env.DATA, src.protocol.rm, found.dokument.dok_id)
          : null,
        decided && src.protocol
          ? api.text(src.protocol.id).catch(() => null)
          : null,
      ])
      return toCase({
        report: found,
        propositions,
        motions,
        debate,
        protocolText,
        committee: committeeName(found.dokument.organ),
      })
    }
  )
})
