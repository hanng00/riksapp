/** The reads behind Trender: every title, for apps/pipeline to count nightly. */
import type { Database } from "./db.ts"
import { questionsSince } from "./find.ts"

export type TitleRow = { title: string; date: string }

/** Every motion's title but those that answer a bill, and withdrawn ones. */
async function motionTitles(db: Database): Promise<TitleRow[]> {
  const { results } = await db
    .prepare(
      `SELECT titel AS title, datum AS date FROM dokument
       WHERE doktyp = 'mot' AND titel NOT LIKE 'med anledning av%'
         AND titel NOT LIKE 'Motionen utgår%'`
    )
    .all<TitleRow>()
  return results
}

/** Every question's title before a day: what members usually ask about. */
async function questionTitles(
  db: Database,
  before: string
): Promise<string[]> {
  const { results } = await db
    .prepare(
      `SELECT title FROM docs WHERE kind IN ('fr', 'ip') AND date < ?`
    )
    .bind(before)
    .all<{ title: string }>()
  return results.map((r) => r.title)
}

/** Everything Trender is worked out from (buildTrends). */
export const trendReads = (db: Database) => ({
  motionTitles: () => motionTitles(db),
  questionsSince: (from: string) => questionsSince(db, from),
  questionTitles: (before: string) => questionTitles(db, before),
})
