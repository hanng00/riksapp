/**
 * Rules for the v1 screens, tried out beside the current app: what changed
 * in an ärende (the home list), and the votes behind two parties' agreement
 * (a party in context). Plain functions over rows the store reads.
 */
import { z } from "zod"
import {
  pairVotes,
  type PartyLineRow,
  type VoteChoice,
  type VoteOutcomeRow,
} from "@workspace/domain"

/**
 * A report's dok_id from its riksmöte and beteckning: "2024/25", "SoU24" →
 * "HC01SoU24". The letter counts riksmöten from 2012/13 ("H0").
 */
export function reportId(rm: string, beteckning: string): string {
  const start = Number(rm.slice(0, 4))
  return `H${(start - 2012).toString(36).toUpperCase()}01${beteckning}`
}

const weekday = new Intl.DateTimeFormat("sv-SE", {
  weekday: "short",
  day: "numeric",
  month: "short",
  timeZone: "UTC",
})
/** "2026-12-15" → "tis 15 dec" */
export const shortDay = (iso: string) =>
  weekday.format(new Date(`${iso}T00:00:00Z`)).replace(/\.$/, "")

/** "SD" / "SD och V" / "S, M och L" */
export const listParties = (ps: string[]) =>
  ps.length < 2
    ? (ps[0] ?? "")
    : `${ps.slice(0, -1).join(", ")} och ${ps.at(-1)}`

/** One vote on a report, as the home list needs it. */
export type StateVote = {
  ja: number
  nej: number
  outcome: VoteOutcomeRow | null
}

/**
 * An ärende's latest change, as one line: "Klubbat 175–174 · SD avgjorde",
 * or "Utskottets förslag klart · röstas tis 15 dec". With several votes, the
 * closest one speaks for the ärende. Ja is the committee's proposal.
 */
export function stateLine(r: {
  date: string
  done: string | null
  today: string
  votes: StateVote[]
}): string {
  if (!r.done || r.done > r.today)
    return r.done
      ? `Utskottets förslag klart · röstas ${shortDay(r.done)}`
      : "Utskottets förslag klart"
  if (!r.votes.length) return "Klubbat utan omröstning"
  const closest = r.votes.reduce((a, b) =>
    Math.abs(b.ja - b.nej) < Math.abs(a.ja - a.nej) ? b : a
  )
  const score =
    closest.ja >= closest.nej
      ? `${closest.ja}–${closest.nej}`
      : `reservationen vann ${closest.nej}–${closest.ja}`
  const head =
    r.votes.length === 1
      ? `Klubbat ${score}`
      : `Klubbat · ${r.votes.length} omröstningar, jämnast ${score}`
  const o = closest.outcome
  const why = !o
    ? null
    : o.abstentionDeciding.length
      ? `${listParties(o.abstentionDeciding)} avgjorde genom att lägga ned`
      : o.deciding.length === 1 && o.coalition.length > 1
        ? `${o.deciding[0]} avgjorde`
        : null
  return why ? `${head} · ${why}` : head
}

/** The home list: what changed in the week, newest first. */
export const V1HomeItem = z.object({
  id: z.string(),
  /** Riksdagen's headline, else the title. */
  title: z.string(),
  beteckning: z.string(),
  /** When the change happened: decided, else the committee's report. */
  changed: z.string(),
  decided: z.boolean(),
  /** Not yet decided: the day the chamber is to vote, if set. */
  scheduled: z.string().nullable(),
  /** "Socialutskottet" */
  committee: z.string(),
  line: z.string(),
})
export type V1HomeItem = z.infer<typeof V1HomeItem>

export const V1Home = z.object({
  from: z.string(),
  to: z.string(),
  /** The week in one line's worth of counts. */
  signal: z.object({
    decided: z.number(),
    published: z.number(),
    votes: z.number(),
    /** Votes won by fewer than 10 votes. */
    close: z.number(),
    /** The next day the chamber votes on reports, and on how many. */
    next: z.object({ date: z.string(), reports: z.number() }).nullable(),
  }),
  items: z.array(V1HomeItem),
})
export type V1Home = z.infer<typeof V1Home>

/** A party line with where the vote sits, as the store reads it. */
export type DatedLine = PartyLineRow & {
  rm: string
  punkt: string
  datum: string | null
}

/** A party beside each other party, with the votes behind each share. */
export const V1PartyVote = z.object({
  dokId: z.string(),
  beteckning: z.string(),
  title: z.string().nullable(),
  punkt: z.string(),
  date: z.string().nullable(),
  a: z.string(),
  b: z.string(),
  same: z.boolean(),
})
export type V1PartyVote = z.infer<typeof V1PartyVote>

export const V1Party = z.object({
  party: z.string(),
  utskott: z.string().nullable(),
  partners: z.array(
    z.object({
      party: z.string(),
      votes: z.number(),
      same: z.number(),
      /** The latest votes they agreed in and the latest they did not, newest first. */
      recent: z.array(V1PartyVote),
    })
  ),
})
export type V1Party = z.infer<typeof V1Party>

/**
 * `party` beside every other party over the contested votes in `lines`,
 * each with its latest `recent` votes of each kind (same, different),
 * newest first. Titles come later.
 */
export function partyContext(
  lines: DatedLine[],
  party: string,
  utskott: string | null,
  recent = 4
): V1Party {
  const meta = new Map(lines.map((l) => [l.votering_id, l]))
  const others = [...new Set(lines.map((l) => l.parti))].filter(
    (p) => p !== party && p !== "-"
  )
  return {
    party,
    utskott,
    partners: others
      .map((other) => {
        const votes = pairVotes(lines, party, other)
        const dated = votes
          .map((v) => ({ v, m: meta.get(v.votering_id)! }))
          .sort((x, y) => (y.m.datum ?? "").localeCompare(x.m.datum ?? ""))
        return {
          party: other,
          votes: votes.length,
          same: votes.filter((v) => v.same).length,
          // The latest times they agreed and the latest they did not, so
          // either side of the share has its proof.
          recent: [
            ...dated.filter(({ v }) => v.same).slice(0, recent),
            ...dated.filter(({ v }) => !v.same).slice(0, recent),
          ]
            .sort((x, y) => (y.m.datum ?? "").localeCompare(x.m.datum ?? ""))
            .map(({ v, m }) => ({
              dokId: reportId(m.rm, m.beteckning),
              beteckning: m.beteckning,
              title: null,
              punkt: m.punkt,
              date: m.datum,
              a: v.a as VoteChoice,
              b: v.b as VoteChoice,
              same: v.same,
            })),
        }
      })
      .filter((p) => p.votes > 0),
  }
}
