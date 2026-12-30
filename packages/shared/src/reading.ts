/**
 * The reader's model of a case: someone wanted something; did they get it?
 * Every contested point becomes a demand with a yes or no. Pure functions
 * over a Case, for the screens and the share card.
 */
import { partyLine } from "@workspace/domain"
import type { Case, CasePoint } from "./schemas.ts"

/** The parties left to right, as the chamber seats them; "-" is the independents. */
export const PARTY_ORDER = ["V", "S", "MP", "C", "L", "KD", "M", "SD", "-"]

/* ---------- Legal prose, in parts ---------- */

export interface CitedMotion {
  nr: string
  who: string
  parties: string[]
  yrkande?: string
}

const MOTION =
  /(\d{4}\/\d{2}):(\d+) av ((?:(?!\d{4}\/\d{2}:).)+?) \(((?:båda |alla )?[A-ZÅÄÖ, -]+?)\)(?: yrkande(?:na)? (\d+(?:[-–]\d+)?(?![\d/])(?:(?:, | och )\d+(?:[-–]\d+)?(?![\d/]))*))?/g

/** Every "2025/26:3872 av NN m.fl. (S) yrkande 2" in a text. */
export function motionRefs(text: string): CitedMotion[] {
  return [...text.matchAll(MOTION)].map((m) => ({
    nr: m[2]!,
    who: m[3]!.replace(/ m\.fl\.$/, " m.fl."),
    parties: m[4]!
      .replace(/^(båda|alla) /, "")
      .split(/,\s*/)
      .filter(Boolean),
    yrkande: m[5]?.trim(),
  }))
}

/**
 * A committee proposal split into what it says yes to, what it says no to
 * and the rest, with the motion references pulled out of the prose.
 */
export function parseProposal(text: string) {
  const sentences = text.split(/(?<=\.)\s+(?=[A-ZÅÄÖ])/)
  const yes: CitedMotion[] = []
  const no: CitedMotion[] = []
  const prose: string[] = []
  let government = false
  for (const s of sentences) {
    const refs = motionRefs(s)
    if (!refs.length) {
      prose.push(s)
      continue
    }
    // "bifaller ... och avslår ..." can share one sentence: split on the verb.
    const parts = s.split(/(?=\b(?:bifaller|avslår)\b)/)
    let lead = ""
    for (const part of parts) {
      const r = motionRefs(part)
      if (/^bifaller/.test(part)) {
        yes.push(...r)
        if (/proposition/.test(part)) government = true
      } else if (/^avslår/.test(part)) no.push(...r)
      else lead += part
    }
    const clean = lead
      .replace(/Därmed\s*$/, "")
      .replace(/\s+och\s*$/, "")
      .trim()
    if (clean && clean !== "Riksdagen" && !motionRefs(clean).length)
      prose.push(clean.replace(/[,.]?$/, "."))
  }
  return { prose, yes, no, government }
}

/** First sentence, and the rest. */
export const lead = (text: string) => {
  const i = text.search(/(?<=[.!?])\s+(?=[A-ZÅÄÖ])/)
  return i < 0 ? [text, ""] : [text.slice(0, i), text.slice(i + 1).trim()]
}

/**
 * A quote's end: one full stop, no stray comma before it ("bostadsrätt,."),
 * and a closing quote mark kept only when the quote opened one.
 */
export const endQuote = (q: string) => {
  let t = q.replace(/[\s.,;:]+$/, "")
  if (/[”"]$/.test(t) && (t.match(/[”"]/g)?.length ?? 0) % 2 === 1)
    t = t.slice(0, -1).replace(/[\s.,;:]+$/, "")
  return `${t}.`
}

/** A reservation's argument without its "Vi anser att". */
export const trimQuote = (q: string) => {
  const t = endQuote(
    q.replace(
      /^(Vi|Jag) (anser|menar|vill|efterlyser|konstaterar)( därför| därmed)? att /,
      ""
    )
  )
  return t.charAt(0).toUpperCase() + t.slice(1)
}

/**
 * What the chamber decided on a government point, in the point's own words:
 * "Riksdagen godkänner vad regeringen föreslår om hur innehållsuppdraget
 * ska utformas." The section reference "(avsnitt 9 i propositionen)" out.
 */
export function decisionText(p: CasePoint): string {
  const first = parseProposal(p.proposal).prose[0]
  if (!first) return endQuote(p.title)
  const [sentence] = lead(
    first.replace(/^[a-z]\)\s+[^.]*?\s+(?=Riksdagen)/, "")
  )
  return endQuote(
    sentence!.replace(/\s*\((?:avsnitt|bilaga|punkt)[^)]*\)/g, "")
  )
}

/**
 * "Vad ändras": the decision's effect, in Riksdagen's own plain words, with
 * the procedure taken out. "Riksdagen sa ja till regeringens förslag som
 * innebär att X" → "X"; a list the summary announces becomes points.
 */
export function whatChanges(c: Case): {
  lead: string
  points: string[]
  from: string | null
} | null {
  const paras = c.summary.flatMap((p) => p.split(/(?<=\.)\s+(?=[A-ZÅÄÖ])/))
  const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1)
  const rewrite = (t: string): string | null => {
    if (
      /^Riksdagen sa (?:också )?ja till (?:regeringens|utskottets) förslag\.$/.test(
        t
      )
    )
      return null
    let m = t.match(
      /^Riksdagen sa ja till regeringens förslag som innebär att (.+)$/
    )
    if (m) return cap(m[1]!)
    m = t.match(
      /^Riksdagen riktar (?:ett|flera) tillkännagivanden?, (?:en|flera) uppmaning(?:ar)?, till regeringen om att (.+)$/
    )
    if (m) return `Regeringen uppmanas att ${m[1]}`

    if (/^Riksdagen sa nej till/.test(t))
      return "Inget ändras: riksdagen sa nej till förslagen."
    return t
  }
  let lead: string | null = null
  let i = 0
  for (; i < paras.length && !lead; i++) lead = rewrite(paras[i]!)
  if (!lead) return null
  // "Riksdagen sa ja till regeringens förslag till ändringar i abortlagen."
  // names the law, not the change: the next sentence says what it does.
  if (lead.length < 90 && paras[i] && !/(?:\batt|:)$/.test(paras[i]!))
    lead = `${lead} ${paras[i++]}`
  // "Lagändringarna innebär bland annat att" / "…följande krav:" announce a list.
  const points: string[] = []
  const at = paras.findIndex((p, k) => k >= i && /(?:\batt|:)$/.test(p))
  if (at >= 0)
    for (const p of paras.slice(at + 1, at + 4))
      if (p.length < 220 && !/(?:\batt|:)$/.test(p))
        points.push(cap(p.replace(/[.;,]*$/, "")))
  const from =
    c.summary
      .join(" ")
      .match(
        /(?:träder i kraft|börja[r]? gälla) (?:den )?(\d{1,2} \w+ \d{4})/
      )?.[1] ?? null
  return { lead, points, from }
}

/* ---------- Parties and points ---------- */

/** Parties in seating order, independents out. */
export const seated = (ps: string[]) =>
  [...new Set(ps)]
    .filter((p) => p !== "-")
    .sort((a, b) => PARTY_ORDER.indexOf(a) - PARTY_ORDER.indexOf(b))

/** The parties whose line on a point was this choice. */
export const partiesVoting = (p: CasePoint, choice: "Ja" | "Nej" | "Avstår") =>
  seated(p.byParty.filter((b) => partyLine(b) === choice).map((b) => b.party))

/** Points the chamber voted on, with someone voting. */
export const votedPoints = (c: Case) =>
  c.points.filter(
    (p) => p.voted && (p.totals.Ja ?? 0) + (p.totals.Nej ?? 0) > 0
  )

/* ---------- Demands ---------- */

export interface Demand {
  point: CasePoint
  /** Who asked: "Regeringen" or the reservation's parties. */
  government: boolean
  askers: string[]
  /** Everyone who voted for it in the end. */
  backers: string[]
  text: string
  got: boolean
  votesFor: number
  votesAgainst: number
}

export function demands(c: Case): Demand[] {
  return votedPoints(c).map((p) => {
    const gov = parseProposal(p.proposal).government
    const ja = p.totals.Ja ?? 0
    const nej = p.totals.Nej ?? 0
    if (gov)
      return {
        point: p,
        government: true,
        askers: [],
        backers: partiesVoting(p, "Ja"),
        text: decisionText(p),
        got: p.winner === "utskottet",
        votesFor: ja,
        votesAgainst: nej,
      }
    const res = c.report.reservations.find(
      (r) => r.nr === p.against?.nr && r.punkt === p.punkt
    )
    return {
      point: p,
      government: false,
      askers: seated(res?.parties ?? p.against?.parties ?? []),
      backers: partiesVoting(p, "Nej"),
      text: res?.quote ? trimQuote(res.quote) : p.title,
      got: p.winner !== "utskottet",
      votesFor: nej,
      votesAgainst: ja,
    }
  })
}

/* ---------- Who asked, and did they get it ---------- */

/** "V, MP och C". */
export const andList = (xs: string[]) =>
  xs.length < 2
    ? (xs[0] ?? "")
    : `${xs.slice(0, -1).join(", ")} och ${xs.at(-1)}`

/** "fick igenom", "fick delvis igenom" or "fick inte igenom". */
export const gotWord = (d: Asked) =>
  !d.got ? "fick inte igenom" : d.partial ? "fick delvis igenom" : "fick igenom"

/**
 * Who wanted what. A motion's own demand when we found it (point.issue,
 * from the yrkande the vote granted or refused); else the government's
 * bill, or the reservation's argument as before.
 */
export type Asked = Demand & {
  side: "Ja" | "Nej"
  fromMotion: boolean
  /** The party whose motion the text quotes, and how many demands it was one of. */
  from: string
  of: number
  /** Granted only in part: the chamber backed the committee's words, not theirs. */
  partial: boolean
}
export function asked(c: Case): Asked[] {
  return demands(c).map((d) => {
    const i = d.point.issue
    const ja = d.point.totals.Ja ?? 0
    const nej = d.point.totals.Nej ?? 0
    if (!i)
      return {
        ...d,
        side: d.government ? "Ja" : "Nej",
        fromMotion: false,
        from: "",
        of: 1,
        partial: false,
      }
    const committeeWon = d.point.winner === "utskottet"
    return {
      ...d,
      government: false,
      askers: i.by,
      text: i.text,
      side: i.side,
      fromMotion: true,
      from: i.from,
      of: i.of,
      partial: i.partial,
      got: i.side === "Ja" ? committeeWon : !committeeWon,
      votesFor: i.side === "Ja" ? ja : nej,
      votesAgainst: i.side === "Ja" ? nej : ja,
    }
  })
}

/** The demands, closest vote first. */
export const byMargin = (c: Case) =>
  asked(c).sort(
    (a, b) =>
      Math.abs(a.votesFor - a.votesAgainst) -
      Math.abs(b.votesFor - b.votesAgainst)
  )

/**
 * What a shared link says: the headline, and one line on the closest vote
 * (or the point asked for): "V, MP och C fick inte igenom sitt förslag om …, 155–156."
 */
export function shareLine(
  c: Case,
  punkt?: string
): { title: string; text: string } {
  const title = c.headline ?? c.title
  const d = byMargin(c).find(
    (x) => punkt === undefined || x.point.punkt === punkt
  )
  if (!d) return { title, text: title }
  const who = andList(d.government ? ["Regeringen"] : d.askers)
  const about = d.point.title.charAt(0).toLowerCase() + d.point.title.slice(1)
  return {
    title,
    text: `${who} ${gotWord(d)} sitt förslag om ${about}, ${d.votesFor}–${d.votesAgainst}.`,
  }
}

/** One side of a vote on the card: its total, and each party's votes on it. */
export type CardSide = {
  votes: number
  parties: { party: string; votes: number }[]
}

/**
 * The share card for a vote: the score, winners first; a plain line on what
 * it was about (Riksdagen's own headline); and each party on the side most
 * of it voted for. The closest vote, or the point asked for; null when
 * nothing was voted on.
 */
export type VoteCard = {
  punkt: string
  line: string
  ref: string
  decided: string | null
  won: CardSide
  lost: CardSide
}

export function voteCard(c: Case, punkt?: string): VoteCard | null {
  const d = byMargin(c).find(
    (x) => punkt === undefined || x.point.punkt === punkt
  )
  if (!d) return null
  const p = d.point
  const ja = p.totals.Ja ?? 0
  const nej = p.totals.Nej ?? 0
  const side = (choice: "Ja" | "Nej"): CardSide => ({
    votes: choice === "Ja" ? ja : nej,
    parties: partiesVoting(p, choice).map((party) => ({
      party,
      votes: p.byParty.find((b) => b.party === party)![choice],
    })),
  })
  const [won, lost] =
    ja >= nej ? [side("Ja"), side("Nej")] : [side("Nej"), side("Ja")]
  return {
    punkt: p.punkt,
    line: c.headline ?? decisionText(p),
    ref: `${c.bet} punkt ${p.punkt}`,
    decided: c.decided,
    won,
    lost,
  }
}
