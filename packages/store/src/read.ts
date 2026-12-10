/**
 * Reads the pipeline and the app need, as domain rows.
 */
import type { DeviationRow, PartyVoteRow, VoteChoice, VoteFactRow } from "@workspace/domain"
import type { Database } from "./db.ts"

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
    db.prepare("SELECT * FROM vote_fact WHERE votering_id = ?").bind(voteringId),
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
    | (Counts & { votering_id: string; margin: number; absent_could_change: number })
    | undefined
  if (!fact) return null
  return {
    fact: {
      votering_id: fact.votering_id,
      ...totals(fact),
      margin: fact.margin,
      absentCouldChange: fact.absent_could_change === 1,
    },
    parties: (parties!.results as (Counts & Omit<PartyVoteRow, "Ja" | "Nej" | "Avstår" | "Frånvarande">)[]).map(
      (p) => ({ votering_id: p.votering_id, parti: p.parti, line: p.line, ...totals(p) })
    ),
    members: members!.results as MemberVote[],
    deviations: deviations!.results as DeviationRow[],
  }
}
