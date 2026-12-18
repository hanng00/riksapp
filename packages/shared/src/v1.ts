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
 * Where a report stands on `today`, from its decision day (`done`) and the
 * day Riksdagen built the vote file we last loaded (`votesIn`). Riksdagen
 * sets the decision day before the sitting, so a day ahead is planned, not
 * decided. Votes reach the store a night or more after the sitting, so a
 * report decided on or after `votesIn` may have votes we do not hold yet:
 * it is awaiting them, never "utan omröstning".
 */
export type ReportState = "open" | "scheduled" | "awaiting" | "decided"
export function reportState(
  done: string | null,
  today: string,
  votesIn: string | null
): ReportState {
  if (!done) return "open"
  if (done > today) return "scheduled"
  if (!votesIn || done >= votesIn) return "awaiting"
  return "decided"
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
  /** The day the vote file we hold was built: see reportState. */
  votesIn: string | null
  votes: StateVote[]
}): string {
  const state = reportState(r.done, r.today, r.votesIn)
  if (state === "open") return "Utskottets förslag klart"
  if (state === "scheduled")
    return `Utskottets förslag klart · röstas ${shortDay(r.done!)}`
  if (!r.votes.length)
    return state === "awaiting"
      ? "Klubbat · röstsiffrorna är inte inne än"
      : "Klubbat utan omröstning"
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
  /** Decided, but the votes may not have reached us: see reportState. */
  pending: z.boolean().default(false),
  /** Not yet decided: the day the chamber is to vote, if set. */
  scheduled: z.string().nullable().default(null),
  /** "Socialutskottet" */
  committee: z.string().default(""),
  line: z.string(),
})
export type V1HomeItem = z.infer<typeof V1HomeItem>

export const V1Home = z.object({
  from: z.string(),
  to: z.string(),
  /** The week in one line's worth of counts. */
  signal: z.object({
    decided: z.number(),
    /** Of those, how many may still have votes on their way. */
    pending: z.number().default(0),
    published: z.number(),
    votes: z.number(),
    /** Votes won by fewer than 10 votes. */
    close: z.number(),
    /** The next day the chamber votes on reports, and on how many. */
    next: z.object({ date: z.string(), reports: z.number() }).nullable(),
  }),
  items: z.array(V1HomeItem),
  /** The latest vote the data has: "Uppdaterad tis 9 dec". */
  updated: z.string().nullable().default(null),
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

/** Every contested vote `party` and `other` both took part in, newest first. */
export function pairHistory(lines: DatedLine[], party: string, other: string) {
  const meta = new Map(lines.map((l) => [l.votering_id, l]))
  return pairVotes(lines, party, other)
    .map((v) => ({ v, m: meta.get(v.votering_id)! }))
    .sort((x, y) => (y.m.datum ?? "").localeCompare(x.m.datum ?? ""))
    .map(({ v, m }) => ({
      dokId: reportId(m.rm, m.beteckning),
      beteckning: m.beteckning,
      title: null as string | null,
      punkt: m.punkt,
      date: m.datum,
      a: v.a as VoteChoice,
      b: v.b as VoteChoice,
      same: v.same,
    }))
}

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
  const others = [...new Set(lines.map((l) => l.parti))].filter(
    (p) => p !== party && p !== "-"
  )
  return {
    party,
    utskott,
    partners: others
      .map((other) => {
        const all = pairHistory(lines, party, other)
        return {
          party: other,
          votes: all.length,
          same: all.filter((v) => v.same).length,
          // The latest times they agreed and the latest they did not, so
          // either side of the share has its proof.
          recent: [
            ...all.filter((v) => v.same).slice(0, recent),
            ...all.filter((v) => !v.same).slice(0, recent),
          ].sort((x, y) => (y.date ?? "").localeCompare(x.date ?? "")),
        }
      })
      .filter((p) => p.votes > 0),
  }
}

/** A report's riksmöte and beteckning from its dok_id; `reportId` reversed. */
export function reportKey(
  dokId: string
): { rm: string; beteckning: string } | null {
  const m = dokId.match(/^H([0-9A-Z])01(\p{Lu}\p{L}*\d+)$/u)
  if (!m) return null
  const start = 2012 + parseInt(m[1]!, 36)
  return {
    rm: `${start}/${String((start + 1) % 100).padStart(2, "0")}`,
    beteckning: m[2]!,
  }
}

/** Dina ledamöter: the members sitting for one constituency, and their breaks. */
export const V1Constituency = z.object({
  valkrets: z.string(),
  since: z.string(),
  members: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      party: z.string(),
      /** Votes they were present for since `since`. */
      present: z.number(),
      breaks: z.array(
        z.object({
          dokId: z.string(),
          title: z.string().nullable(),
          punkt: z.string(),
          date: z.string().nullable(),
          vote: z.string(),
          line: z.string(),
        })
      ),
    })
  ),
})
export type V1Constituency = z.infer<typeof V1Constituency>

/** Each party's line in the vote on one point, for comparing your answers. */
export const V1PointLines = z.array(
  z.object({
    dokId: z.string(),
    punkt: z.string(),
    title: z.string().nullable(),
    date: z.string().nullable(),
    lines: z.record(z.string(), z.string()),
  })
)
export type V1PointLines = z.infer<typeof V1PointLines>

/** One poll answer kept on the device. */
export type PollAnswer = { dokId: string; punkt: string; answer: VoteChoice }

/** You beside one party: the points you both answered, and where you matched. */
export type YouAndParty = {
  party: string
  votes: {
    dokId: string
    punkt: string
    title: string | null
    you: string
    party: string
    same: boolean
  }[]
  same: number
}

/**
 * How often your answer was the party's line, over the points where both
 * exist. Counts and the votes behind them only: no ranking, no advice.
 */
export function youAndParties(
  answers: PollAnswer[],
  points: V1PointLines
): YouAndParty[] {
  const at = new Map(points.map((p) => [`${p.dokId}|${p.punkt}`, p]))
  const byParty = new Map<string, YouAndParty>()
  for (const a of answers) {
    const p = at.get(`${a.dokId}|${a.punkt}`)
    if (!p) continue
    for (const [party, line] of Object.entries(p.lines)) {
      const row = byParty.get(party) ?? { party, votes: [], same: 0 }
      const same = line === a.answer
      row.votes.push({
        dokId: a.dokId,
        punkt: a.punkt,
        title: p.title,
        you: a.answer,
        party: line,
        same,
      })
      if (same) row.same++
      byParty.set(party, row)
    }
  }
  return [...byParty.values()]
}
