/**
 * Trender, worked out on each read from the search index and the motions:
 * a sketch's data, to be precomputed nightly once the design settles.
 *
 * /trends        every curated term, by month
 * /trends/:id    one term's documents, newest first, with their parties
 */
import { Hono } from "hono"
import {
  partyOfName,
  summarise,
  TREND_TERMS,
  type TrendItem,
  type TrendTerm,
} from "@workspace/shared"
import type { AppContext, AppEnv } from "../env.ts"

export const trends = new Hono<AppEnv>()

const FROM = "2022-09"

async function itemsOf(c: AppContext, t: TrendTerm): Promise<TrendItem[]> {
  const db = c.env.DB
  const [docs, motions] = await Promise.all([
    db
      .prepare(
        `SELECT d.id, d.kind, d.date, d.title, d.from_name
         FROM docs_fts JOIN docs d ON d.rowid = docs_fts.rowid
         WHERE docs_fts MATCH ?1 AND d.kind IN ('fr', 'ip', 'prop', 'bet')`
      )
      .bind(t.fts)
      .all<{
        id: string
        kind: TrendItem["kind"]
        date: string
        title: string
        from_name: string | null
      }>(),
    db
      .prepare(
        `SELECT d.dok_id AS id, d.datum AS date, d.titel AS title,
                (SELECT group_concat(DISTINCT i.partibet) FROM dok_intressent i
                  WHERE i.dok_id = d.dok_id AND i.roll = 'undertecknare') AS parties
         FROM dokument d
         WHERE d.doktyp = 'mot' AND (${t.like.map((_, i) => `d.titel LIKE ?${i + 1}`).join(" OR ")})`
      )
      .bind(...t.like)
      .all<{
        id: string
        date: string
        title: string
        parties: string | null
      }>(),
  ])
  return [
    ...docs.results.map((d) => ({
      id: d.id,
      kind: d.kind,
      date: d.date,
      title: d.title,
      parties: d.kind === "prop" ? ["Regeringen"] : partyOfName(d.from_name),
    })),
    ...motions.results.map((m) => ({
      id: m.id,
      kind: "mot" as const,
      date: m.date,
      title: m.title,
      parties: (m.parties ?? "").split(",").filter((p) => p && p !== "-"),
    })),
  ].sort((a, b) => b.date.localeCompare(a.date))
}

const thisMonth = () => new Date().toISOString().slice(0, 7)

/**
 * How much each party writes at all: the opposition asks most of the
 * questions and S is the largest party, so a share of a party's own
 * documents says more about its priorities than a count.
 */
async function partyTotals(c: AppContext): Promise<Record<string, number>> {
  const { results } = await c.env.DB.prepare(
    `SELECT party, count(*) AS n FROM (
       SELECT DISTINCT i.dok_id, i.partibet AS party FROM dok_intressent i
       JOIN dokument d ON d.dok_id = i.dok_id
       WHERE d.doktyp = 'mot' AND i.roll = 'undertecknare'
       UNION ALL
       SELECT id, substr(from_name, instr(from_name, '(') + 1,
                  length(from_name) - instr(from_name, '(') - 1)
       FROM docs WHERE kind IN ('fr', 'ip') AND from_name LIKE '%(%)'
     ) GROUP BY party`
  ).all<{ party: string; n: number }>()
  return Object.fromEntries(
    results.filter((r) => r.party && r.party !== "-").map((r) => [r.party, r.n])
  )
}

trends.get("/", async (c) => {
  const to = thisMonth()
  const [terms, totals] = await Promise.all([
    Promise.all(
      TREND_TERMS.map(async (t) =>
        summarise(t, await itemsOf(c, t), { from: FROM, to })
      )
    ),
    partyTotals(c),
  ])
  c.header("Cache-Control", "public, max-age=3600")
  return c.json({ terms, partyTotals: totals })
})

trends.get("/:id", async (c) => {
  const t = TREND_TERMS.find((x) => x.id === c.req.param("id"))
  if (!t) return c.json({ error: "no such trend" }, 404)
  const items = await itemsOf(c, t)
  c.header("Cache-Control", "public, max-age=3600")
  return c.json({
    summary: summarise(t, items, { from: FROM, to: thisMonth() }),
    items,
  })
})
