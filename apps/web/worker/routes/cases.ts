/**
 * An ärende as one chat, for anyone: the report and the propositions and
 * motions it handles, from the model in D1, plus the debate from R2. Only
 * the protocol (first-round votes, wrong-button notes) is still fetched.
 * Rules live in @workspace/shared (`toCase`); this only reads.
 */
import { Hono } from "hono"
import {
  type Case,
  type Matter,
  agreementRows,
  caseSources,
  committeeName,
  committeeOfId,
  handledIn,
  issueMotionIds,
  relatedQueries,
  stepsAhead,
  toAhead,
  toCase,
  utskottOf,
} from "@workspace/shared"
import {
  indexedText,
  partyLines,
  readDocuments,
  relatedReports,
  voteFacts,
  type DecidedReport,
} from "@workspace/store"
import { stockholmDay } from "../clock.ts"
import type { AppContext, AppEnv } from "../env.ts"
import { debateAbout } from "../debates.ts"
import { riksdagen } from "../riksdagen.ts"
import { TTL } from "../upstream.ts"

export const cases = new Hono<AppEnv>()

/**
 * A report's dok_id; a proposition or motion opens the report that handles
 * it. Before there is something decided or proposed: what is known so far.
 */
cases.get("/:dokId", async (c) => {
  const found = await loadMatter(c, c.req.param("dokId"))
  if (!found)
    return c.json({ error: "Inget utskott har behandlat det här än." }, 404)
  // Short: a browser must not keep a case across a deploy or a night's load.
  c.header("Cache-Control", `public, max-age=${TTL.minutes}`)
  return c.json(found)
})

/** Other decisions by the same committee on the same subject, best match first. */
cases.get("/:dokId/related", async (c) => {
  c.header("Cache-Control", `public, max-age=${TTL.hour}`)
  return c.json(await loadRelated(c, c.req.param("dokId")))
})

export async function loadRelated(
  c: AppContext,
  id: string
): Promise<DecidedReport[]> {
  const utskott = committeeOfId(id)
  if (!utskott) return []
  const text = await indexedText(c.env.DB, id)
  for (const fts of relatedQueries(text ?? "")) {
    const report = { id, fts, utskott }
    const found = await relatedReports(c.env.DB, report, stockholmDay(), 4)
    if (found.length) return found
  }
  return []
}

/** The report that handles a document, and the bill it is about. */
async function reportOf(c: AppContext, dokId: string) {
  const one = async (id: string) =>
    (await readDocuments(c.env.DB, [id])).get(id) ?? null
  const asked = await one(dokId)
  if (!asked) return { doc: null, report: null }
  if (asked.dokument.doktyp === "bet") {
    const bill = caseSources(asked).propositions[0]
    return { doc: bill ? await one(bill) : null, report: asked }
  }
  const bet = handledIn(asked)
  return {
    doc: asked.dokument.doktyp === "prop" ? asked : null,
    report: bet ? await one(bet) : null,
  }
}

/**
 * What /arende/… shows for a dok_id: the case, with the days ahead while it
 * is undecided, or an Ahead while there is no proposal to tell of.
 */
export async function loadMatter(
  c: AppContext,
  dokId: string
): Promise<Matter | null> {
  const today = stockholmDay()
  const { doc, report } = await reportOf(c, dokId)
  const ahead = toAhead({ doc, report, html: null, today })
  if (ahead) {
    if (!doc) return ahead
    // The document's own summary; the page works without it.
    const html = await riksdagen(c.executionCtx)
      .html(doc.dokument.dok_id)
      .catch(() => null)
    return html ? toAhead({ doc, report, html, today }) : ahead
  }
  const found = await loadCase(c, dokId)
  return found && !found.decided
    ? { ...found, steps: stepsAhead(doc, report, today) }
    : found
}

/** The case for a dok_id, or null when no committee has handled it yet. */
export async function loadCase(
  c: AppContext,
  dokId: string
): Promise<Case | null> {
  const db = c.env.DB
  const one = async (id: string) => (await readDocuments(db, [id])).get(id)
  let report = await one(dokId)
  if (report && report.dokument.doktyp !== "bet") {
    const bet = handledIn(report)
    report = bet ? await one(bet) : undefined
  }
  if (!report) return null

  const src = caseSources(report)
  const voteIds = report.utskottsforslag.flatMap((p) => p.votering_id ?? [])
  const decided = report.uppgift.some((u) => u.kod === "beslutdatumtid")
  const utskott = utskottOf(report.dokument.beteckning)
  const api = riksdagen(c.executionCtx)
  const [docs, votes, debate, protocolText, reportHtml, lines] =
    await Promise.all([
      readDocuments(db, [...src.propositions.slice(0, 3), ...src.motions]),
      voteFacts(db, voteIds),
      src.protocol
        ? debateAbout(c.env.DATA, src.protocol.rm, report.dokument.dok_id)
        : null,
      decided && src.protocol
        ? api.text(src.protocol.id).catch(() => null)
        : null,
      // Each reservation's own argument; the case works without it.
      api.html(report.dokument.dok_id).catch(() => null),
      // How the parties usually vote in this committee, for "Varför blev det så?".
      utskott ? partyLines(db, utskott) : [],
    ])
  const present = (ids: string[]) => ids.flatMap((id) => docs.get(id) ?? [])
  // The motions behind each contested point, for what the vote was about.
  const issueIds = issueMotionIds(report, reportHtml)
  const issueDocs = issueIds.length
    ? await readDocuments(db, issueIds)
    : new Map()

  return toCase({
    report,
    propositions: present(src.propositions.slice(0, 3)),
    motions: present(src.motions),
    votes,
    debate,
    protocolText,
    committee: committeeName(report.dokument.organ),
    reportHtml,
    issueMotions: issueIds.flatMap((id) => issueDocs.get(id) ?? []),
    today: stockholmDay(),
    baseline: agreementRows(
      lines.filter((l) => utskottOf(l.beteckning) === utskott)
    ),
  })
}
