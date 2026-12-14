/**
 * The reader's model of a case: someone wanted something; did they get it?
 * Every contested point becomes a demand with a yes or no. Pure functions
 * over a Case, shared by the v2 screens and the sketches that preceded them.
 */
import { partyLine, type Case, type CasePoint } from "@workspace/shared"

import { PARTY_ORDER } from "@/lib/riksdag"

/* ---------- Legal prose, in parts ---------- */

export interface MotionRef {
  nr: string
  who: string
  parties: string[]
  yrkande?: string
}

const MOTION =
  /(\d{4}\/\d{2}):(\d+) av ((?:(?!\d{4}\/\d{2}:).)+?) \(((?:båda |alla )?[A-ZÅÄÖ, -]+?)\)(?: yrkande(?:na)? (\d+(?:[-–]\d+)?(?![\d/])(?:(?:, | och )\d+(?:[-–]\d+)?(?![\d/]))*))?/g

/** Every "2025/26:3872 av NN m.fl. (S) yrkande 2" in a text. */
export function motionRefs(text: string): MotionRef[] {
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
  const yes: MotionRef[] = []
  const no: MotionRef[] = []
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
