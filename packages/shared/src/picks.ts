/**
 * What Hem leads a week with. Not the newest, but what made a difference
 * against the odds: a motion the chamber said yes to, the closest vote, and
 * the bill that changes a law. Sök shows the same three kinds of card for
 * whatever the reader asked for, so the rules behind them live here.
 */
import { partyLine } from "@workspace/domain"
import { grantedMotions, grantsProposition } from "./issues.ts"
import { andList, asked, seated, whatChanges, type Asked } from "./reading.ts"
import { PARTY_NAMES } from "./pages.ts"
import type { Case } from "./schemas.ts"
import { isAbout } from "./search.ts"

/** One vote in one case. */
export type Picked = { c: Case; d: Asked }

export type Picks = {
  motion: Picked | null
  vote: Picked | null
  law: Case | null
}

/**
 * The budget is passed as a whole each December, whoever's motion it was: a
 * yes there says who has the majority, not that somebody was heard.
 */
export const isBudget = (title: string) =>
  /^(?:Utgiftsområde \d|Statens budget)/.test(title)

export const margin = (d: Asked) => Math.abs(d.votesFor - d.votesAgainst)

/** A motion that got its way, outside the budget. */
export const motionWon = ({ c, d }: Picked) =>
  d.fromMotion && d.got && !isBudget(c.title)

/** The demands Riksdagen sends the government with this decision. */
export const demandsSent = (c: Case) =>
  c.points.filter(
    (p) =>
      p.winner === "utskottet" &&
      !grantsProposition(p.proposal) &&
      /tillkännager detta för regeringen/.test(p.proposal)
  ).length

/** A bill the chamber passed that writes or rewrites a law. */
export const changesLaw = (c: Case) =>
  !isBudget(c.title) &&
  c.propositions.length > 0 &&
  c.points.some(
    (p) =>
      p.winner === "utskottet" &&
      /^Riksdagen antar regeringens förslag till\s+(?:\S+\s+)?lag/.test(
        p.proposal.replace(/^[a-z]\)\s+[^.]*?\s+(?=Riksdagen)/, "")
      )
  ) &&
  whatChanges(c) !== null

/** What a search asks for: the same three, of the cases and votes about it. */
export function searchPicks(cases: Case[], q: string): Picks {
  const whole = (c: Case) => isAbout(q, c.title, c.headline)
  return picksOf(
    cases.filter(whole),
    votesIn(cases).filter(
      ({ c, d }) => whole(c) || isAbout(q, d.point.title, d.text)
    )
  )
}

export const weekPicks = (cases: Case[]): Picks =>
  picksOf(cases, votesIn(cases))

const votesIn = (cases: Case[]): Picked[] =>
  cases.flatMap((c) => asked(c).map((d) => ({ c, d })))

function picksOf(cases: Case[], votes: Picked[]): Picks {
  const closest = [...votes].sort((a, b) => margin(a.d) - margin(b.d))
  const won = closest.filter(motionWon)
  const motion = won.find((v) => !v.d.partial) ?? won[0] ?? null
  const argued = (c: Case) => c.motionParties.length + demandsSent(c)
  return {
    motion,
    vote: closest.find((v) => v !== motion) ?? null,
    law:
      cases.filter(changesLaw).sort((a, b) => argued(b) - argued(a))[0] ?? null,
  }
}

/* ---------- In words ---------- */

const NUMBERS = "noll en två tre fyra fem sex sju åtta nio tio elva tolv".split(
  " "
)
/** "två", and digits past twelve. */
export const countWord = (n: number) => NUMBERS[n] ?? String(n)

const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

/** One member of a party, and several. */
const MEMBER: Record<string, [string, string]> = {
  V: ["vänsterpartist", "vänsterpartister"],
  S: ["socialdemokrat", "socialdemokrater"],
  MP: ["miljöpartist", "miljöpartister"],
  C: ["centerpartist", "centerpartister"],
  L: ["liberal", "liberaler"],
  KD: ["kristdemokrat", "kristdemokrater"],
  M: ["moderat", "moderater"],
  SD: ["sverigedemokrat", "sverigedemokrater"],
}

/** Up to this many signers are people who had an idea; more is the party. */
const FEW = 3

/** Who asked, as a headline starts: "Två centerpartister", "Centerpartiet". */
export function whoAsked(d: Asked): string {
  if (d.government) return "Regeringen"
  if (d.askers.length > 1) return andList(d.askers)
  const signers = d.point.issue?.motion?.signers ?? []
  const parties = seated(signers.map((s) => s.party))
  const n = signers.length
  if (n > 0 && n <= FEW) {
    if (parties.length > 1)
      return `${capital(countWord(n))} ledamöter från ${andList(parties)}`
    const word = MEMBER[parties[0] ?? ""]
    if (word) return `${capital(countWord(n))} ${word[n === 1 ? 0 : 1]}`
  }
  const party = d.askers[0] ?? ""
  return PARTY_NAMES[party] ?? party
}

/** How near a vote has to be for its margin to be the story. */
const CLOSE = 10

/** "En röst avgjorde"; null when the margin is not the story. */
export const marginLine = (n: number): string | null =>
  n > CLOSE
    ? null
    : n === 0
      ? "Lika många röster"
      : `${capital(countWord(n))} ${n === 1 ? "röst" : "röster"} avgjorde`

/* ---------- What if ---------- */

/** The score had this party's members voted the other way. */
export function ifSwitched(d: Asked, party: string) {
  const b = d.point.byParty.find((x) => x.party === party)
  const [own, other] = d.side === "Ja" ? [b?.Ja, b?.Nej] : [b?.Nej, b?.Ja]
  const moved = (other ?? 0) - (own ?? 0)
  return {
    votesFor: d.votesFor + moved,
    votesAgainst: d.votesAgainst - moved,
  }
}

/** The parties whose line was yes or no: those with another way to vote. */
export const canSwitch = (d: Asked) =>
  seated(
    d.point.byParty
      .filter((b) => ["Ja", "Nej"].includes(partyLine(b) ?? ""))
      .map((b) => b.party)
  )

/* ---------- The odds ---------- */

/** Of the motions the chamber has decided, how many got a yes to anything. */
export type MotionOdds = { handled: number; granted: number }

/** A decided report: its title, the motions it handles, and its proposals (HTML). */
export type DecidedMotions = {
  /** The day the chamber decided. */
  done: string
  title: string
  motions: string[]
  proposals: string[]
}

const grants = (r: DecidedMotions) =>
  isBudget(r.title)
    ? []
    : r.proposals.flatMap((p) => grantedMotions(p.replace(/<[^>]+>/g, " ")))

/** The last day a motion got a yes, outside the budget. */
export const lastGranted = (reports: DecidedMotions[]): string | null =>
  reports
    .filter((r) => grants(r).length > 0)
    .map((r) => r.done)
    .sort()
    .at(-1) ?? null

export function motionOdds(reports: DecidedMotions[]): MotionOdds {
  const counted = reports.filter((r) => !isBudget(r.title))
  return {
    handled: new Set(counted.flatMap((r) => r.motions)).size,
    granted: new Set(reports.flatMap(grants).map((m) => `${m.rm}:${m.nr}`))
      .size,
  }
}
