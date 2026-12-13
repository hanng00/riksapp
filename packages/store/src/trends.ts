/**
 * The reads behind Trender: one term's documents, and how much each party
 * writes at all. apps/pipeline runs them nightly and stores the result in
 * R2; apps/web runs them itself only until the first night has.
 */
import type { Database } from "./db.ts"

export type TrendRow = {
  id: string
  kind: "mot" | "fr" | "ip" | "prop" | "bet"
  date: string
  title: string
  /** Questions, bills and reports: who wrote it, "Name (C)". */
  fromName: string | null
  /** Motions: the signing parties. */
  parties: string[] | null
}

/** Documents for a term: `fts` over the search index, `like` over motion titles. */
export async function trendRows(
  db: Database,
  term: { fts: string; like: string[] }
): Promise<TrendRow[]> {
  const [docs, motions] = await Promise.all([
    db
      .prepare(
        `SELECT d.id, d.kind, d.date, d.title, d.from_name
         FROM docs_fts JOIN docs d ON d.rowid = docs_fts.rowid
         WHERE docs_fts MATCH ?1 AND d.kind IN ('fr', 'ip', 'prop', 'bet')`
      )
      .bind(term.fts)
      .all<{
        id: string
        kind: TrendRow["kind"]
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
         WHERE d.doktyp = 'mot' AND (${term.like.map((_, i) => `d.titel LIKE ?${i + 1}`).join(" OR ")})`
      )
      .bind(...term.like)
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
      fromName: d.from_name,
      parties: null,
    })),
    ...motions.results.map((m) => ({
      id: m.id,
      kind: "mot" as const,
      date: m.date,
      title: m.title,
      fromName: null,
      parties: (m.parties ?? "").split(",").filter((p) => p && p !== "-"),
    })),
  ]
}

/**
 * How many motions and questions each party wrote: the opposition asks most
 * of the questions and S is the largest party, so a share of a party's own
 * documents says more about its priorities than a count.
 */
export async function partyDocTotals(
  db: Database
): Promise<Record<string, number>> {
  const { results } = await db
    .prepare(
      `SELECT party, count(*) AS n FROM (
         SELECT DISTINCT i.dok_id, i.partibet AS party FROM dok_intressent i
         JOIN dokument d ON d.dok_id = i.dok_id
         WHERE d.doktyp = 'mot' AND i.roll = 'undertecknare'
         UNION ALL
         SELECT id, substr(from_name, instr(from_name, '(') + 1,
                    length(from_name) - instr(from_name, '(') - 1)
         FROM docs WHERE kind IN ('fr', 'ip') AND from_name LIKE '%(%)'
       ) GROUP BY party`
    )
    .all<{ party: string; n: number }>()
  return Object.fromEntries(
    results.filter((r) => r.party && r.party !== "-").map((r) => [r.party, r.n])
  )
}
