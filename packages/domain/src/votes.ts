/**
 * Votes: how one vote went, each party's line, and who broke with it.
 * The pipeline stores these as facts; the app shows them.
 */
import { z } from "zod"
import type {
  DeviationRow,
  PartyVoteRow,
  RostRow,
  VoteFactRow,
} from "./model.ts"

export const VoteChoice = z.enum(["Ja", "Nej", "Avstår", "Frånvarande"])
export type VoteChoice = z.infer<typeof VoteChoice>

export const VoteTotals = z.partialRecord(VoteChoice, z.number())
export type VoteTotals = z.infer<typeof VoteTotals>

/** The party line: the most common choice among members who were present. */
export function partyLine(counts: VoteTotals): VoteChoice | null {
  let best: VoteChoice | null = null
  let n = 0
  for (const k of ["Ja", "Nej", "Avstår"] as const) {
    const c = counts[k] ?? 0
    if (c > n) {
      best = k
      n = c
    }
  }
  return best
}

/** "Broke with the party": voted, and not with the party line. */
export function isRebel(vote: VoteChoice, line: VoteChoice | null): boolean {
  return vote !== "Frånvarande" && line !== null && vote !== line
}

/**
 * A vote's id in one form. Reports write it in lower case, vote files in
 * upper case; joins use this. Empty: the point was not voted on.
 */
export function voteringId(raw: string): string | null {
  const id = raw.trim().toUpperCase()
  return id || null
}

/**
 * The vote with everyone in their seat: each absent member counted with
 * their party's line. Members of a party with no ja/nej line (or no party)
 * could go either way: `swing`. Riksdagen's parties pair off absences
 * ("kvittning"), so a vote's absentees usually cancel out.
 */
export function fullChamber(
  totals: VoteTotals,
  parties: Pick<
    PartyVoteRow,
    "parti" | "Ja" | "Nej" | "Avstår" | "Frånvarande"
  >[]
): { Ja: number; Nej: number; swing: number } {
  const out = { Ja: totals.Ja ?? 0, Nej: totals.Nej ?? 0, swing: 0 }
  for (const p of parties) {
    const line = p.parti === "-" ? null : partyLine(p)
    if (line === "Ja" || line === "Nej") out[line] += p.Frånvarande
    else out.swing += p.Frånvarande
  }
  return out
}

/**
 * How close a vote was: the gap between Ja and Nej, and whether the members
 * who were away could have changed the result. Abstentions count for
 * neither side. With the parties, an absent member is counted with their
 * party's line (paired absences cancel out); without, every absentee is
 * assumed to vote for the losing side.
 */
export function voteMargin(
  totals: VoteTotals,
  parties?: Pick<
    PartyVoteRow,
    "parti" | "Ja" | "Nej" | "Avstår" | "Frånvarande"
  >[]
): {
  margin: number
  absentCouldChange: boolean
} {
  const ja = totals.Ja ?? 0
  const nej = totals.Nej ?? 0
  const margin = Math.abs(ja - nej)
  if (!parties?.length || margin === 0)
    return { margin, absentCouldChange: (totals.Frånvarande ?? 0) >= margin }
  const full = fullChamber(totals, parties)
  const lead = ja > nej ? full.Ja - full.Nej : full.Nej - full.Ja
  return { margin, absentCouldChange: lead <= full.swing }
}

const tally = (rows: { rost: VoteChoice }[]): Required<VoteTotals> => {
  const t = { Ja: 0, Nej: 0, Avstår: 0, Frånvarande: 0 }
  for (const r of rows) t[r.rost]++
  return t
}

/**
 * Every fact one vote gives: its totals and margin, each party's votes and
 * line, and each member who voted against their party's line. Members
 * without a party ("-") have no line to break.
 */
export function voteFacts(rows: RostRow[]): {
  fact: VoteFactRow
  parties: PartyVoteRow[]
  deviations: DeviationRow[]
} {
  const voteringId = rows[0]?.votering_id ?? ""
  const totals = tally(rows)
  const parties: PartyVoteRow[] = []
  const deviations: DeviationRow[] = []
  for (const [parti, members] of Map.groupBy(rows, (r) => r.parti)) {
    const counts = tally(members)
    const line = parti === "-" ? null : partyLine(counts)
    parties.push({ votering_id: voteringId, parti, ...counts, line })
    for (const m of members)
      if (isRebel(m.rost, line))
        deviations.push({
          votering_id: voteringId,
          intressent_id: m.intressent_id,
          parti,
          rost: m.rost,
          line: line!,
        })
  }
  return {
    fact: {
      votering_id: voteringId,
      ...totals,
      ...voteMargin(totals, parties),
    },
    parties,
    deviations,
  }
}
