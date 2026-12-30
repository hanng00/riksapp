/**
 * Reads the pipeline and the app need, as domain rows.
 */
import type {
  DeviationRow,
  DocumentRows,
  PartyLineRow,
  PartyVoteRow,
  VoteChoice,
  VoteFactRow,
} from "@workspace/domain"
import type { Database } from "./db.ts"
import { CHILDREN } from "./write.ts"

/** Each source file the model holds, and when Riksdagen built it. */
export async function loadedFiles(db: Database): Promise<Map<string, string>> {
  try {
    const { results } = await db
      .prepare("SELECT file, updated FROM source_file")
      .all<{ file: string; updated: string }>()
    return new Map(results.map((r) => [r.file, r.updated]))
  } catch {
    return new Map() // before the first migration
  }
}

/** The riksmöten the search index holds. */
export async function indexedRiksmoten(db: Database): Promise<string[]> {
  try {
    const { results } = await db
      .prepare("SELECT DISTINCT rm FROM docs")
      .all<{ rm: string }>()
    return results.map((r) => r.rm)
  } catch {
    return []
  }
}

type Counts = { ja: number; nej: number; avstar: number; franvarande: number }
const totals = (r: Counts) => ({
  Ja: r.ja,
  Nej: r.nej,
  Avstår: r.avstar,
  Frånvarande: r.franvarande,
})

/** A member's vote, for "Se röster". */
export type MemberVote = {
  intressent_id: string
  namn: string
  parti: string
  rost: VoteChoice
}

/** One vote in full: its facts, each party, each member, and who deviated. */
export async function voteDetail(
  db: Database,
  voteringId: string
): Promise<{
  fact: VoteFactRow
  parties: PartyVoteRow[]
  members: MemberVote[]
  deviations: DeviationRow[]
} | null> {
  const [facts, parties, members, deviations] = (await db.batch([
    db
      .prepare("SELECT * FROM vote_fact WHERE votering_id = ?")
      .bind(voteringId),
    db
      .prepare("SELECT * FROM party_vote WHERE votering_id = ? ORDER BY parti")
      .bind(voteringId),
    db
      .prepare(
        "SELECT intressent_id, namn, parti, rost FROM rost WHERE votering_id = ? ORDER BY parti, namn"
      )
      .bind(voteringId),
    db
      .prepare("SELECT * FROM deviation WHERE votering_id = ? ORDER BY parti")
      .bind(voteringId),
  ])) as { results: Record<string, unknown>[] }[]
  const fact = facts!.results[0] as
    | (Counts & {
        votering_id: string
        margin: number
        absent_could_change: number
      })
    | undefined
  if (!fact) return null
  return {
    fact: {
      votering_id: fact.votering_id,
      ...totals(fact),
      margin: fact.margin,
      absentCouldChange: fact.absent_could_change === 1,
    },
    parties: (
      parties!.results as (Counts &
        Omit<PartyVoteRow, "Ja" | "Nej" | "Avstår" | "Frånvarande">)[]
    ).map((p) => ({
      votering_id: p.votering_id,
      parti: p.parti,
      line: p.line,
      ...totals(p),
    })),
    members: members!.results as MemberVote[],
    deviations: deviations!.results as DeviationRow[],
  }
}

/** Documents with all their children, by id; ids the model lacks are left out. */
export async function readDocuments(
  db: Database,
  ids: string[]
): Promise<Map<string, DocumentRows>> {
  const unique = [...new Set(ids)].slice(0, 90) // within D1's 100 parameters
  if (!unique.length) return new Map()
  const where = `WHERE dok_id IN (${unique.map(() => "?").join(", ")})`
  const [docs, ...children] = (await db.batch([
    db.prepare(`SELECT * FROM dokument ${where}`).bind(...unique),
    // rowid: the order the load wrote them, which is Riksdagen's.
    ...CHILDREN.map(([table]) =>
      db
        .prepare(`SELECT * FROM ${table} ${where} ORDER BY rowid`)
        .bind(...unique)
    ),
  ])) as { results: Record<string, unknown>[] }[]
  const out = new Map<string, DocumentRows>()
  for (const id of unique) {
    const dokument = docs!.results.find((d) => d.dok_id === id)
    if (!dokument) continue
    const doc = { dokument } as Record<string, unknown>
    CHILDREN.forEach(([, key], i) => {
      doc[key] = children[i]!.results.filter((r) => r.dok_id === id)
    })
    out.set(id, doc as DocumentRows)
  }
  return out
}

/** How each vote went: its facts and each party, by id. */
export async function voteFacts(
  db: Database,
  ids: string[]
): Promise<Map<string, { fact: VoteFactRow; parties: PartyVoteRow[] }>> {
  const unique = [...new Set(ids)].slice(0, 90)
  if (!unique.length) return new Map()
  const where = `WHERE votering_id IN (${unique.map(() => "?").join(", ")})`
  const [facts, parties] = (await db.batch([
    db.prepare(`SELECT * FROM vote_fact ${where}`).bind(...unique),
    db
      .prepare(`SELECT * FROM party_vote ${where} ORDER BY parti`)
      .bind(...unique),
  ])) as { results: Record<string, unknown>[] }[]
  type FactRow = Counts & {
    votering_id: string
    margin: number
    absent_could_change: number
  }
  type PartyRow = Counts & {
    votering_id: string
    parti: string
    line: VoteChoice | null
  }
  return new Map(
    (facts!.results as FactRow[]).map((f) => [
      f.votering_id,
      {
        fact: {
          votering_id: f.votering_id,
          ...totals(f),
          margin: f.margin,
          absentCouldChange: f.absent_could_change === 1,
        },
        parties: (parties!.results as PartyRow[])
          .filter((p) => p.votering_id === f.votering_id)
          .map((p) => ({
            votering_id: p.votering_id,
            parti: p.parti,
            ...totals(p),
            line: p.line,
          })),
      },
    ])
  )
}

/**
 * Every party's line in every vote, with the report it was on; with
 * `beteckningPrefix` ("JuU"), only that committee's reports.
 */
export async function partyLines(
  db: Database,
  beteckningPrefix?: string
): Promise<PartyLineRow[]> {
  const { results } = await db
    .prepare(
      `SELECT p.votering_id, v.beteckning, p.parti, p.line
       FROM party_vote p JOIN votering v USING (votering_id)
       WHERE p.parti != '-' AND p.line IS NOT NULL AND v.beteckning LIKE ?`
    )
    .bind(`${beteckningPrefix ?? ""}%`)
    .all<PartyLineRow>()
  return results
}

/**
 * A member's line in each vote they were in: their party's line that day,
 * and whether the pipeline recorded them as breaking it (`deviation`).
 */
export async function memberLines(
  db: Database,
  intressentId: string
): Promise<Map<string, { line: VoteChoice | null; deviated: boolean }>> {
  const { results } = await db
    .prepare(
      `SELECT r.votering_id, p.line, d.votering_id IS NOT NULL AS deviated
       FROM rost r
       LEFT JOIN party_vote p ON p.votering_id = r.votering_id AND p.parti = r.parti
       LEFT JOIN deviation d ON d.votering_id = r.votering_id AND d.intressent_id = r.intressent_id
       WHERE r.intressent_id = ?`
    )
    .bind(intressentId)
    .all<{ votering_id: string; line: VoteChoice | null; deviated: number }>()
  return new Map(
    results.map((r) => [
      r.votering_id,
      { line: r.line, deviated: r.deviated === 1 },
    ])
  )
}

/** A report in the search index, as the v1 home list needs it. */
export type ReportRow = {
  id: string
  rm: string
  title: string
  preview: string
  date: string
  done: string | null
}

/**
 * Reports whose state changed between `from` and `to` (YYYY-MM-DD): the
 * committee published them, or the chamber decided them.
 */
export async function changedReports(
  db: Database,
  from: string,
  to: string
): Promise<ReportRow[]> {
  const { results } = await db
    .prepare(
      `SELECT id, rm, title, preview, date, done FROM docs
       WHERE kind = 'bet' AND (date BETWEEN ?1 AND ?2 OR done BETWEEN ?1 AND ?2)`
    )
    .bind(from, to)
    .all<ReportRow>()
  return results
}

/**
 * Each day up to `today` the chamber decided reports: how many, how many of
 * them went to a vote on the substance, and how many such votes. Oldest
 * first. One pass over every report, for the calendar of weeks.
 */
export async function decidedDays(
  db: Database,
  today: string
): Promise<
  { day: string; decided: number; contested: number; votes: number }[]
> {
  const { results } = await db
    .prepare(
      `WITH v AS (
         SELECT rm, beteckning, count(*) AS n FROM votering
         WHERE avser = 'sakfrågan' GROUP BY rm, beteckning
       )
       SELECT d.done AS day, count(*) AS decided,
              count(v.n) AS contested, coalesce(sum(v.n), 0) AS votes
       FROM docs d LEFT JOIN v ON v.rm = d.rm AND v.beteckning = substr(d.id, 5)
       WHERE d.kind = 'bet' AND d.done IS NOT NULL AND d.done <= ?1
       GROUP BY d.done ORDER BY d.done`
    )
    .bind(today)
    .all<{ day: string; decided: number; contested: number; votes: number }>()
  return results
}

/** The day of the latest vote in the store: how fresh the data is. */
export async function latestVoteDay(db: Database): Promise<string | null> {
  const { results } = await db
    .prepare(`SELECT max(datum) AS day FROM votering`)
    .all<{ day: string | null }>()
  return results[0]?.day ?? null
}

/**
 * The day Riksdagen built the newest vote file we have loaded: a sitting on
 * that day or later may have votes we do not hold yet (see reportState).
 */
export async function votesBuiltOn(db: Database): Promise<string | null> {
  const { results } = await db
    .prepare(
      `SELECT substr(max(updated), 1, 10) AS day FROM source_file WHERE dataset = 'votering'`
    )
    .all<{ day: string | null }>()
  return results[0]?.day ?? null
}

/** A report with a day set for its decision. */
export type PlannedReport = {
  id: string
  title: string
  organ: string
  date: string
  /** How many motions it answers. */
  motions: number
}

/**
 * Reports the chamber is to decide after `today`, soonest first. Riksdagen
 * plans the day as an activity ("BES") weeks before it writes the decision's
 * own date (`done`), so either counts, the latter first.
 */
export async function plannedReports(
  db: Database,
  today: string
): Promise<PlannedReport[]> {
  const { results } = await db
    .prepare(
      `SELECT * FROM (
         SELECT d.id, coalesce(nullif(d.preview, ''), d.title) AS title, k.organ,
           coalesce(d.done, (SELECT max(datum) FROM dok_aktivitet
             WHERE dok_id = d.id AND kod = 'BES')) AS date,
           (SELECT count(*) FROM dok_referens WHERE dok_id = d.id
             AND referenstyp = 'behandlar' AND ref_dok_typ = 'mot') AS motions
         FROM docs d JOIN dokument k ON k.dok_id = d.id
         WHERE d.kind = 'bet' AND (d.done IS NULL OR d.done > ?1))
       WHERE date > ?1 ORDER BY date, id`
    )
    .bind(today)
    .all<PlannedReport>()
  return results.map((r) => ({ ...r }))
}

/**
 * Every report decided up to `today`: its title, the motions it handled and
 * the proposals that say yes to one. Read whole, for the motions' odds.
 */
export async function decidedMotions(
  db: Database,
  today: string
): Promise<{ done: string; title: string; motions: string[]; proposals: string[] }[]> {
  const [reports, proposals] = (await db.batch([
    db
      .prepare(
        `SELECT k.dok_id AS id, d.done, k.titel AS title, group_concat(r.ref_dok_id) AS motions
         FROM docs d JOIN dokument k ON k.dok_id = d.id
         JOIN dok_referens r ON r.dok_id = d.id
           AND r.referenstyp = 'behandlar' AND r.ref_dok_typ = 'mot'
         WHERE d.kind = 'bet' AND d.done <= ?1 GROUP BY k.dok_id`
      )
      .bind(today),
    db.prepare(
      `SELECT dok_id AS id, forslag FROM utskottsforslag
       WHERE vinnare = 'utskottet' AND forslag LIKE '%bifaller%motion%'`
    ),
  ])) as { results: Record<string, string>[] }[]
  const byReport = Map.groupBy(proposals!.results, (p) => p.id)
  return reports!.results.map((r) => ({
    done: r.done!,
    title: r.title!,
    motions: r.motions!.split(","),
    proposals: (byReport.get(r.id) ?? []).map((p) => p.forslag!),
  }))
}

/** The next day after `today` the chamber decides reports, and how many. */
export async function nextDecisionDay(
  db: Database,
  today: string
): Promise<{ date: string; reports: number } | null> {
  const planned = await plannedReports(db, today)
  const date = planned[0]?.date
  return date
    ? { date, reports: planned.filter((r) => r.date === date).length }
    : null
}

/**
 * The government's latest documents, newest first, by dok_id. The budget's
 * loose parts are documents too, but no committee is given them on their own.
 */
export async function latestGovernmentDocs(
  db: Database,
  limit: number
): Promise<string[]> {
  const { results } = await db
    .prepare(
      `SELECT d.id FROM docs d
       JOIN dok_uppgift u ON u.dok_id = d.id AND u.kod = 'tilldelat'
       JOIN dokument k ON k.dok_id = d.id
       WHERE d.kind = 'prop'
       ORDER BY d.date DESC, CAST(k.beteckning AS INTEGER) LIMIT ?`
    )
    .bind(limit)
    .all<{ id: string }>()
  return results.map((r) => r.id)
}

/** Each report's votes on the substance ("sakfrågan"), by `${rm}|${beteckning}`. */
export async function reportVotes(
  db: Database,
  reports: { rm: string; beteckning: string }[]
): Promise<Map<string, string[]>> {
  const out = new Map<string, string[]>()
  // Two parameters a report, under D1's 100.
  for (let i = 0; i < reports.length; i += 45) {
    const chunk = reports.slice(i, i + 45)
    const { results } = await db
      .prepare(
        `SELECT votering_id, rm, beteckning FROM votering
         WHERE avser = 'sakfrågan' AND (${chunk.map(() => "(rm = ? AND beteckning = ?)").join(" OR ")})
         ORDER BY punkt`
      )
      .bind(...chunk.flatMap((r) => [r.rm, r.beteckning]))
      .all<{ votering_id: string; rm: string; beteckning: string }>()
    for (const r of results) {
      const key = `${r.rm}|${r.beteckning}`
      out.set(key, [...(out.get(key) ?? []), r.votering_id])
    }
  }
  return out
}

/** Every party's line with where and when the vote was; as `partyLines`. */
export async function datedPartyLines(
  db: Database,
  beteckningPrefix?: string
): Promise<
  (PartyLineRow & { rm: string; punkt: string; datum: string | null })[]
> {
  const { results } = await db
    .prepare(
      `SELECT p.votering_id, v.beteckning, v.rm, v.punkt, v.datum, p.parti, p.line
       FROM party_vote p JOIN votering v USING (votering_id)
       WHERE p.parti != '-' AND p.line IS NOT NULL AND v.beteckning LIKE ?`
    )
    .bind(`${beteckningPrefix ?? ""}%`)
    .all<PartyLineRow & { rm: string; punkt: string; datum: string | null }>()
  return results
}

/** Reports' headlines from the search index, by dok_id. */
export async function reportTitles(
  db: Database,
  ids: string[]
): Promise<Map<string, string>> {
  const unique = [...new Set(ids)].slice(0, 99)
  if (!unique.length) return new Map()
  const { results } = await db
    .prepare(
      `SELECT id, preview FROM docs WHERE id IN (${unique.map(() => "?").join(", ")})`
    )
    .bind(...unique)
    .all<{ id: string; preview: string }>()
  return new Map(results.map((r) => [r.id, r.preview]))
}

/** The latest questions one MP asked one minister, by dok_id, newest first. */
export async function samePair(
  db: Database,
  askerId: string,
  ministerId: string,
  limit: number
): Promise<string[]> {
  const { results } = await db
    .prepare(
      "SELECT id FROM docs WHERE from_id = ? AND to_id = ? ORDER BY date DESC LIMIT ?"
    )
    .bind(askerId, ministerId, limit)
    .all<{ id: string }>()
  return results.map((r) => r.id)
}

/** The votes the current members sat in: the latest ten, by date. */
const LATEST = `SELECT votering_id FROM votering WHERE datum IS NOT NULL ORDER BY datum DESC LIMIT 10`

/** The constituencies of the members sitting now, by name. */
export async function constituencies(db: Database): Promise<string[]> {
  const { results } = await db
    .prepare(
      `SELECT DISTINCT valkrets FROM rost
       WHERE votering_id IN (${LATEST}) AND valkrets != '' ORDER BY valkrets`
    )
    .all<{ valkrets: string }>()
  return results.map((r) => r.valkrets)
}

/** A member sitting now, with the votes they took part in since a date. */
export type SeatRow = {
  intressent_id: string
  namn: string
  parti: string
  present: number
}

/** A vote a member broke their party's line in, with where it sits. */
export type BreakRow = DeviationRow & {
  rm: string
  beteckning: string
  punkt: string
  datum: string | null
}

/**
 * The members sitting now for `valkrets`, how many votes each was present
 * for since `since`, and the votes they broke their party's line in.
 */
export async function constituencyMembers(
  db: Database,
  valkrets: string,
  since: string
): Promise<{ members: SeatRow[]; breaks: BreakRow[] }> {
  const { results: members } = await db
    .prepare(
      `SELECT r.intressent_id, r.namn, r.parti,
         sum(r.rost != 'Frånvarande') AS present
       FROM rost r JOIN votering v USING (votering_id)
       WHERE r.valkrets = ?1 AND v.datum >= ?2 AND r.intressent_id IN (
         SELECT intressent_id FROM rost WHERE valkrets = ?1 AND votering_id IN (${LATEST}))
       GROUP BY r.intressent_id ORDER BY r.namn`
    )
    .bind(valkrets, since)
    .all<SeatRow>()
  if (!members.length) return { members: [], breaks: [] }
  const ids = members.map((m) => m.intressent_id)
  const { results: breaks } = await db
    .prepare(
      `SELECT d.*, v.rm, v.beteckning, v.punkt, v.datum
       FROM deviation d JOIN votering v USING (votering_id)
       WHERE d.intressent_id IN (${ids.map(() => "?").join(", ")}) AND v.datum >= ?
       ORDER BY v.datum DESC, v.punkt`
    )
    .bind(...ids, since)
    .all<BreakRow>()
  return {
    members: members.map((m) => ({ ...m, present: Number(m.present) })),
    breaks: breaks.map((b) => ({ ...b })),
  }
}

/** Each party's line in the vote on a report's point, as answered in a poll. */
export type PointLineRow = {
  rm: string
  beteckning: string
  punkt: string
  datum: string | null
  parti: string
  line: VoteChoice | null
}

/** Party lines in the votes on the substance of these points. */
export async function pointLines(
  db: Database,
  points: { rm: string; beteckning: string; punkt: string }[]
): Promise<PointLineRow[]> {
  const out: PointLineRow[] = []
  // Three parameters a point, under D1's 100.
  for (let i = 0; i < points.length; i += 30) {
    const chunk = points.slice(i, i + 30)
    const { results } = await db
      .prepare(
        `SELECT v.rm, v.beteckning, v.punkt, v.datum, p.parti, p.line
         FROM votering v JOIN party_vote p USING (votering_id)
         WHERE v.avser = 'sakfrågan' AND p.parti != '-' AND (${chunk
           .map(() => "(v.rm = ? AND v.beteckning = ? AND v.punkt = ?)")
           .join(" OR ")})`
      )
      .bind(...chunk.flatMap((p) => [p.rm, p.beteckning, p.punkt]))
      .all<PointLineRow>()
    out.push(...results.map((r) => ({ ...r })))
  }
  return out
}

/** A decided report, as a list of links needs it. */
export type DecidedReport = { id: string; title: string; done: string }

/** Reports the chamber decided between two days, newest first. */
export async function decidedReports(
  db: Database,
  from: string,
  to: string,
  limit = 45_000
): Promise<DecidedReport[]> {
  const { results } = await db
    .prepare(
      `SELECT id, coalesce(nullif(preview, ''), title) AS title, done FROM docs
       WHERE kind = 'bet' AND done BETWEEN ? AND ?
       ORDER BY done DESC, id LIMIT ?`
    )
    .bind(from, to, limit)
    .all<DecidedReport>()
  return results
}

/** A document's title and headline in the search index, for relatedQueries. */
export async function indexedText(
  db: Database,
  id: string
): Promise<string | null> {
  const { results } = await db
    .prepare(`SELECT title || ' ' || preview AS text FROM docs WHERE id = ?`)
    .bind(id)
    .all<{ text: string }>()
  return results[0]?.text ?? null
}

/**
 * Decided reports by one committee that match a search query, best first:
 * `fts` as relatedQueries writes it, from the report's own title and headline.
 */
export async function relatedReports(
  db: Database,
  report: { id: string; fts: string; utskott: string },
  today: string,
  limit: number
): Promise<DecidedReport[]> {
  const { results } = await db
    .prepare(
      `SELECT d.id, coalesce(nullif(d.preview, ''), d.title) AS title, d.done
       FROM docs_fts JOIN docs d ON d.rowid = docs_fts.rowid
       WHERE docs_fts MATCH ?1 AND d.kind = 'bet' AND d.id != ?2
         AND d.id GLOB ?3 AND d.done <= ?4
       ORDER BY bm25(docs_fts, 10, 5, 0, 0) LIMIT ?5`
    )
    .bind(
      report.fts,
      report.id,
      // Riksmöte and type, the committee, then its number: not "SoUxx".
      `????${report.utskott}[0-9]*`,
      today,
      limit
    )
    .all<DecidedReport>()
  return results
}
