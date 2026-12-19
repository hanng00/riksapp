/**
 * Coalitions: who won a vote together, which parties decided it, and how
 * often each pair of parties votes the same way. Counts only, no judgement:
 * the app states these as facts, computed from each party's votes when read.
 */
import type { PartyVoteRow } from "./model.ts"
import type { VoteChoice } from "./choice.ts"
import { partyLine, type VoteTotals } from "./votes.ts"

/** The two sides a vote is decided between. Abstaining is on neither. */
export type Side = "Ja" | "Nej"

/** Members without a party ("-") have no line, so no coalition. */
const NO_PARTY = "-"

/** More Ja than Nej wins; a tie has no winner (the chamber draws lots). */
export function winningSide(t: VoteTotals): Side | null {
  const ja = t.Ja ?? 0
  const nej = t.Nej ?? 0
  return ja > nej ? "Ja" : nej > ja ? "Nej" : null
}

/** How one vote was won, by whom, and which parties decided it. */
export type VoteOutcomeRow = {
  votering_id: string
  winner: Side | null
  /** Parties whose line was the winning side, in the order given. */
  coalition: string[]
  /** Parties that would have flipped the result by voting the other way. */
  deciding: string[]
  /**
   * Parties whose abstentions decided it: had they joined the losing side,
   * that side would have won outright.
   */
  abstentionDeciding: string[]
}

/**
 * A vote's outcome from each party's votes. A party is deciding if swapping
 * its Ja and Nej flips the result; its abstention is deciding if adding its
 * Avstår to the losing side flips it. A tie after the change is no flip.
 */
export function voteOutcome(parties: PartyVoteRow[]): VoteOutcomeRow {
  const votering_id = parties[0]?.votering_id ?? ""
  let ja = 0
  let nej = 0
  for (const p of parties) {
    ja += p.Ja
    nej += p.Nej
  }
  const winner = winningSide({ Ja: ja, Nej: nej })
  const outcome: VoteOutcomeRow = {
    votering_id,
    winner,
    coalition: [],
    deciding: [],
    abstentionDeciding: [],
  }
  if (!winner) return outcome
  // The other side wins outright; a tie is no flip.
  const flips = (j: number, n: number) => {
    const w = winningSide({ Ja: j, Nej: n })
    return w !== null && w !== winner
  }
  for (const p of parties) {
    if (p.parti === NO_PARTY) continue
    if (partyLine(p) === winner) outcome.coalition.push(p.parti)
    if (flips(ja - p.Ja + p.Nej, nej - p.Nej + p.Ja))
      outcome.deciding.push(p.parti)
    const toLoser = (side: Side) => (side === winner ? 0 : p.Avstår)
    if (p.Avstår > 0 && flips(ja + toLoser("Ja"), nej + toLoser("Nej")))
      outcome.abstentionDeciding.push(p.parti)
  }
  return outcome
}

/** "FiU20" → "FiU": the committee a report (and its votes) belongs to. */
export function utskottOf(beteckning: string): string | null {
  return beteckning.match(/^(\p{Lu}\p{L}*?)\d/u)?.[1] ?? null
}

/** One party's line in one vote, with the report it was on. */
export type PartyLineRow = {
  votering_id: string
  beteckning: string
  parti: string
  line: VoteChoice | null
}

/** All votes, rather than one committee's. */
export const ALL_SCOPE = "alla"

/**
 * How often two parties had the same line, over the contested votes both
 * took a line in: overall (`scope` "alla") and per committee. A vote is
 * contested when the parties with a line did not all take the same one.
 * Each pair appears once, with `a` before `b`.
 */
export type AgreementRow = {
  scope: string
  a: string
  b: string
  votes: number
  same: number
}

/** Each vote's party lines, when the parties did not all take the same one. */
function contested(lines: PartyLineRow[]): PartyLineRow[][] {
  const byVote = Map.groupBy(
    lines.filter((l) => l.parti !== NO_PARTY && l.line !== null),
    (l) => l.votering_id
  )
  return [...byVote.values()].filter(
    (rows) => new Set(rows.map((r) => r.line)).size > 1
  )
}

/** How many contested votes there were, overall ("alla") and per committee. */
export function contestedVotes(lines: PartyLineRow[]): Record<string, number> {
  const out: Record<string, number> = { [ALL_SCOPE]: 0 }
  for (const rows of contested(lines)) {
    out[ALL_SCOPE]!++
    const utskott = utskottOf(rows[0]!.beteckning)
    if (utskott) out[utskott] = (out[utskott] ?? 0) + 1
  }
  return out
}

export function agreementRows(lines: PartyLineRow[]): AgreementRow[] {
  const out = new Map<string, AgreementRow>()
  const add = (scope: string, a: string, b: string, same: boolean) => {
    const key = `${scope}|${a}|${b}`
    const row = out.get(key) ?? { scope, a, b, votes: 0, same: 0 }
    row.votes++
    if (same) row.same++
    out.set(key, row)
  }
  for (const rows of contested(lines)) {
    const utskott = utskottOf(rows[0]!.beteckning)
    const sorted = rows.toSorted((x, y) => (x.parti < y.parti ? -1 : 1))
    for (let i = 0; i < sorted.length; i++)
      for (let j = i + 1; j < sorted.length; j++) {
        const [x, y] = [sorted[i]!, sorted[j]!]
        const same = x.line === y.line
        add(ALL_SCOPE, x.parti, y.parti, same)
        if (utskott) add(utskott, x.parti, y.parti, same)
      }
  }
  return [...out.values()]
}

/** One party's agreement with another, as a share of their contested votes. */
export type Partner = {
  party: string
  votes: number
  same: number
  share: number
}

/** The parties `party` agreed with in `scope`, most often first. */
export function partnersOf(
  rows: AgreementRow[],
  party: string,
  scope: string
): Partner[] {
  return rows
    .filter(
      (r) =>
        r.scope === scope && (r.a === party || r.b === party) && r.votes > 0
    )
    .map((r) => ({
      party: r.a === party ? r.b : r.a,
      votes: r.votes,
      same: r.same,
      share: r.same / r.votes,
    }))
    .sort((x, y) => y.share - x.share || x.party.localeCompare(y.party))
}

/** One contested vote two parties both took a line in. */
export type PairVote = {
  votering_id: string
  beteckning: string
  a: VoteChoice
  b: VoteChoice
  same: boolean
}

/**
 * The contested votes behind a pair's agreement, in the order given: the
 * same votes `agreementRows` counts, so the list proves the percentage.
 */
export function pairVotes(
  lines: PartyLineRow[],
  a: string,
  b: string
): PairVote[] {
  const out: PairVote[] = []
  for (const rows of contested(lines)) {
    const x = rows.find((r) => r.parti === a)
    const y = rows.find((r) => r.parti === b)
    if (!x?.line || !y?.line) continue
    out.push({
      votering_id: x.votering_id,
      beteckning: x.beteckning,
      a: x.line,
      b: y.line,
      same: x.line === y.line,
    })
  }
  return out
}
