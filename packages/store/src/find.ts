/** The reads behind Sök: what the store has on some words, by where it stands. */
import type { Database } from "./db.ts"

/** Rows of each kind a search lists at most. */
const LIMIT = 100

/**
 * Every word in the column. LIKE folds case for a–z only, so "Ä" is tried
 * too; a word of two letters ("AI") has to stand on its own.
 */
function likeAll(column: string, words: string[]) {
  const alone = `(' ' || replace(replace(${column}, '-', ' '), ',', ' ') || ' ')`
  const each = words.map((w) => {
    const low = w.toLowerCase()
    return [...w].length < 3
      ? { sql: `${alone} LIKE ?`, params: [`% ${low} %`] }
      : {
          sql: `(${column} LIKE ? OR ${column} LIKE ?)`,
          params: [
            `%${low}%`,
            `%${low.charAt(0).toUpperCase()}${low.slice(1)}%`,
          ],
        }
  })
  return {
    sql: each.map((e) => e.sql).join(" AND "),
    params: each.flatMap((e) => e.params),
  }
}

/** What the reader typed: its words, and the index's query when it has one. */
export type Words = { words: string[]; fts: string | null }

/** Indexed documents with the words: by the index, else by their titles. */
function matching({ words, fts }: Words) {
  if (fts)
    return {
      from: "docs_fts JOIN docs d ON d.rowid = docs_fts.rowid",
      where: "docs_fts MATCH ?",
      params: [fts],
      best: "bm25(docs_fts, 10, 5, 1, 2)",
    }
  const like = likeAll("d.title", few(words))
  return {
    from: "docs d",
    where: like.sql,
    params: like.params,
    best: "d.date DESC",
  }
}

/** Longer searches than this add nothing, and D1 has a limit on parameters. */
const few = (words: string[]) => words.slice(0, 8)

export type FoundReport = {
  id: string
  rm: string
  title: string
  preview: string
  date: string
  done: string | null
}

/** Reports that mention the words, best match first. */
export async function findReports(
  db: Database,
  words: Words
): Promise<FoundReport[]> {
  const m = matching(words)
  const { results } = await db
    .prepare(
      `SELECT d.id, d.rm, d.title, d.preview, d.date,
         coalesce(d.done, (SELECT max(datum) FROM dok_aktivitet
           WHERE dok_id = d.id AND kod = 'BES')) AS done
       FROM ${m.from} WHERE ${m.where} AND d.kind = 'bet'
       ORDER BY ${m.best} LIMIT ${LIMIT}`
    )
    .bind(...m.params)
    .all<FoundReport>()
  return results
}

export type FoundPoint = {
  id: string
  punkt: string
  title: string
  done: string
  votering_id: string
}

/** Voted points with the words in their heading, in decided reports. */
export async function findPoints(
  db: Database,
  words: string[],
  today: string
): Promise<FoundPoint[]> {
  const like = likeAll("u.rubrik", few(words))
  const { results } = await db
    .prepare(
      `SELECT u.dok_id AS id, u.punkt, u.rubrik AS title, d.done, u.votering_id
       FROM utskottsforslag u JOIN docs d ON d.id = u.dok_id
       WHERE ${like.sql} AND u.votering_id IS NOT NULL AND d.done <= ?
       ORDER BY d.done DESC LIMIT ${LIMIT}`
    )
    .bind(...like.params, today)
    .all<FoundPoint>()
  return results
}

/** The government's bills that no decided report has handled. */
export async function findBills(
  db: Database,
  words: Words,
  today: string
): Promise<{ id: string; title: string; report: string | null }[]> {
  const m = matching(words)
  const { results } = await db
    .prepare(
      `SELECT * FROM (
         SELECT d.id, d.title, d.date, r.dok_id AS report, b.done
         FROM ${m.from}
         LEFT JOIN dok_referens r ON r.ref_dok_id = d.id AND r.referenstyp = 'behandlar'
         LEFT JOIN docs b ON b.id = r.dok_id
         WHERE ${m.where} AND d.kind = 'prop')
       GROUP BY id HAVING coalesce(min(done), '9999') > ?
       ORDER BY date DESC LIMIT ${LIMIT}`
    )
    .bind(...m.params, today)
    .all<{ id: string; title: string; report: string | null }>()
  return results
}

export type FoundMotionRow = {
  id: string
  title: string
  subtitle: string
  date: string
  report: string | null
}

/** Motions with the words in their title, newest first; withdrawn ones out. */
export async function findMotions(
  db: Database,
  words: string[],
  today: string
): Promise<FoundMotionRow[]> {
  const like = likeAll("k.titel", few(words))
  const { results } = await db
    .prepare(
      `SELECT k.dok_id AS id, k.titel AS title, k.subtitel AS subtitle, k.datum AS date,
         (SELECT r.dok_id FROM dok_referens r JOIN docs d ON d.id = r.dok_id
          WHERE r.ref_dok_id = k.dok_id AND r.referenstyp = 'behandlar'
            AND d.kind = 'bet' AND d.done <= ? LIMIT 1) AS report
       FROM dokument k WHERE k.doktyp = 'mot' AND ${like.sql}
         AND NOT EXISTS (SELECT 1 FROM dok_aktivitet a
           WHERE a.dok_id = k.dok_id AND a.kod IN ('UTG', 'ÅTE', 'FF'))
       ORDER BY k.datum DESC LIMIT ${LIMIT}`
    )
    .bind(today, ...like.params)
    .all<FoundMotionRow>()
  return results
}

export type QuestionRow = {
  id: string
  kind: "fr" | "ip"
  title: string
  date: string
  from: string
  to: string
  answered: string | null
  due: string | null
}

const QUESTION = `d.id, d.kind, d.title, d.date, coalesce(d.from_name, '') AS "from",
  coalesce(d.to_name, '') AS "to", d.done AS answered,
  (SELECT max(datum) FROM dok_aktivitet WHERE dok_id = d.id AND kod = 'BESV') AS due`

/** Withdrawn, or never answered: nothing to wait for. */
const LIVE = `NOT EXISTS (SELECT 1 FROM dok_aktivitet a
  WHERE a.dok_id = d.id AND a.kod IN ('ÅTE', 'Inte besvarad'))`

/** Questions to ministers that mention the words, newest first. */
export async function findQuestions(
  db: Database,
  words: Words
): Promise<QuestionRow[]> {
  const m = matching(words)
  const { results } = await db
    .prepare(
      `SELECT ${QUESTION} FROM ${m.from}
       WHERE ${m.where} AND d.kind IN ('fr', 'ip') AND ${LIVE}
       ORDER BY d.date DESC LIMIT ${LIMIT}`
    )
    .bind(...m.params)
    .all<QuestionRow>()
  return results
}

/** Every question to a minister from a day on. */
export async function questionsSince(
  db: Database,
  from: string
): Promise<QuestionRow[]> {
  const { results } = await db
    .prepare(
      `SELECT ${QUESTION} FROM docs d
       WHERE d.kind IN ('fr', 'ip') AND d.date >= ?1 AND ${LIVE} ORDER BY d.date`
    )
    .bind(from)
    .all<QuestionRow>()
  return results
}

/** The votes won by the fewest, newest first. */
export async function closestVotes(
  db: Database,
  atMost: number
): Promise<(FoundPoint & { report: string; ja: number; nej: number })[]> {
  const { results } = await db
    .prepare(
      `SELECT u.dok_id AS id, u.punkt, u.rubrik AS title, d.title AS report,
         d.done, u.votering_id, f.ja, f.nej
       FROM vote_fact f JOIN utskottsforslag u ON u.votering_id = f.votering_id
       JOIN docs d ON d.id = u.dok_id
       WHERE f.margin <= ?1 AND d.done IS NOT NULL
       ORDER BY d.done DESC LIMIT 40`
    )
    .bind(atMost)
    .all<FoundPoint & { report: string; ja: number; nej: number }>()
  return results
}
