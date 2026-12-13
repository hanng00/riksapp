/**
 * What anyone sees first: the chat list (reports and DMs, from the D1
 * index), search over it, and "Idag i Riksdagen" (live, edge-cached).
 */
import { Hono } from "hono"
import {
  activity,
  ftsQuery,
  isReportId,
  latestPerPair,
  liveVote,
  riksmoteFor,
  toFeedItem,
  toStories,
  type IndexRow,
  type StoryInputs,
} from "@workspace/shared"
import type { AppContext, AppEnv } from "../env.ts"
import { riksdagen } from "../riksdagen.ts"
import { TTL, cachedJson } from "../upstream.ts"

export const feed = new Hono<AppEnv>()

/** YYYY-MM-DD in Stockholm, the Riksdag's clock. */
const stockholmDay = (d = new Date()) =>
  new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Stockholm" }).format(d)

/** Our own table, written by apps/pipeline: rows are IndexRows. */
async function rows(c: AppContext, sql: string, ...params: unknown[]) {
  try {
    const { results } = await c.env.DB.prepare(sql)
      .bind(...params)
      .all()
    return results as IndexRow[]
  } catch (e) {
    // No index before the first nightly run: an empty list, not an error.
    console.warn("search index unavailable", e)
    return []
  }
}

const LIST = 60

/** The chat list: `?kind=arenden|fragor`, or both, newest activity first. */
feed.get("/feed", async (c) => {
  const kind = c.req.query("kind")
  const today = stockholmDay()
  const byActivity = `ORDER BY CASE WHEN done <= ?1 THEN done ELSE date END DESC LIMIT ?2`
  const [reports, questions] = await Promise.all([
    kind === "fragor"
      ? []
      : rows(
          c,
          `SELECT * FROM docs WHERE kind = 'bet' ${byActivity}`,
          today,
          LIST
        ),
    kind === "arenden"
      ? []
      : rows(
          c,
          `SELECT * FROM docs WHERE kind IN ('fr', 'ip') ${byActivity}`,
          today,
          LIST * 4
        ),
  ])
  const list = [...reports, ...latestPerPair(questions)]
    .sort((a, b) => activity(b, today).localeCompare(activity(a, today)))
    .slice(0, LIST)
    .map(toFeedItem)
  c.header("Cache-Control", "public, max-age=600")
  return c.json(list)
})

/**
 * Full-text search, e.g. ?q=gårdsförsäljning. Words of three letters or more.
 * A page at a time: `&offset=40&limit=41` (asking one more than it shows
 * tells the reader whether there is more). `&beslut=forst` puts decisions
 * first, so the pages keep their order as more are fetched.
 */
feed.get("/search", async (c) => {
  const match = ftsQuery(c.req.query("q") ?? "")
  if (!match) return c.json([])
  const limit = Math.max(1, Math.min(100, Number(c.req.query("limit")) || 40))
  const offset = Math.max(0, Math.min(2000, Number(c.req.query("offset")) || 0))
  const decisionsFirst = c.req.query("beslut") === "forst"
  const hits = await rows(
    c,
    `SELECT d.*, snippet(docs_fts, -1, '«', '»', '…', 40) AS snippet
     FROM docs_fts JOIN docs d ON d.rowid = docs_fts.rowid
     WHERE docs_fts MATCH ?1
     ORDER BY ${decisionsFirst ? "(d.kind = 'bet') DESC, " : ""}bm25(docs_fts, 10, 5, 1, 2)
     LIMIT ?2 OFFSET ?3`,
    match,
    limit,
    offset
  )
  c.header("Cache-Control", "public, max-age=600")
  return c.json(hits.map(toFeedItem))
})

/**
 * "Idag i Riksdagen": the day's votes, its biggest debate and what was
 * filed. On a day without a sitting, the last day that had one.
 */
feed.get("/today", (c) =>
  cachedJson(c.req.url, TTL.minutes, c.executionCtx, async () => {
    const api = riksdagen(c.executionCtx)
    const rm = riksmoteFor(new Date())
    const [votes, speeches] = await Promise.all([
      api.latestVotes(rm),
      api.latestSpeeches(rm),
    ])
    const today = stockholmDay()
    const days = [
      ...votes.map((v) => v.systemdatum),
      ...speeches.map((s) => s.dok_datum),
    ]
      .map((d) => d.slice(0, 10))
      .filter((d) => d <= today)
      .sort()
    const date = days.includes(today) ? today : (days.at(-1) ?? today)

    const votedReports = Map.groupBy(
      votes.filter(
        (v) => v.systemdatum.startsWith(date) && isReportId(v.dok_id)
      ),
      (v) => v.dok_id
    )
    const voteStories = await Promise.all(
      [...votedReports].slice(0, 3).map(async ([dokId, rows]) => {
        const report = await api.status(dokId)
        const vote = report && liveVote(report)
        if (!report || !vote) return null
        return {
          dokId,
          time: rows.map((r) => r.systemdatum.slice(11, 16)).sort()[0]!,
          title: (
            report.dokuppgift.find((u) => u.kod === "notisrubrik")?.text ||
            report.dokument.titel
          ).replace(/\s*\([^)]*\)$/, ""),
          vote,
        }
      })
    )
    const [ip, fr, prop] = await Promise.all(
      (["ip", "fr", "prop"] as const).map((k) =>
        api.documentsBetween(k, date, date)
      )
    )
    const inputs: StoryInputs = {
      date,
      votes: voteStories.filter((v) => v !== null),
      speeches: speeches.filter((s) => s.dok_datum.startsWith(date)),
      filed: { ip: ip!, fr: fr!, prop: prop! },
    }
    return toStories(inputs)
  })
)
