/**
 * What a contested vote was about, in the words of whoever asked for it.
 *
 * A reader thinks "someone wanted something; did they get it?". The honest
 * answer is not a reservation's argument ("Vi anser att det är av stor vikt
 * att …") but the demand itself, which Riksdagen writes down twice: in the
 * motion ("Riksdagen ställer sig bakom det som anförs i motionen om att …")
 * and in what the committee or a reservation proposes to do with it
 * ("Därmed bifaller riksdagen motion 2025/26:3590 … yrkande 12").
 *
 * So: find which side wanted to say yes to something, find the motions that
 * side would grant, and quote the first of their demands.
 */
import {
  fullChamber,
  voteMargin,
  type DocumentRows,
  type VoteChoice,
} from "@workspace/domain"

import { readCorrections } from "./corrections.ts"
import { reportParagraphs } from "./insights.ts"
import type { Person } from "./schemas.ts"

/** A motion a proposal grants or rejects: "2025/26:3590 … yrkande 12". */
export type MotionCite = { rm: string; nr: string; yrkanden: string[] }

/** "1 och 3–5" → ["1", "3", "4", "5"] */
function numbers(s: string): string[] {
  const out: string[] = []
  for (const [, a, b] of s.matchAll(/(\d+)\s*(?:[–-]\s*(\d+))?/g))
    for (let i = Number(a); i <= Number(b ?? a); i++) out.push(String(i))
  return out
}

/** Every motion a passage cites, in order, with its yrkanden (none = all). */
export function citedMotions(text: string): MotionCite[] {
  return [
    ...text.matchAll(
      /(\d{4}\/\d{2}):(\d+)\s+av\s+[^,]*?\)(?:\s+yrkande(?:na)?\s+(\d+(?:\s*(?:[–-]|och|,)\s*\d+)*))?(?=[\s,.]|$)/g
    ),
  ].map(([, rm, nr, ys]) => ({
    rm: rm!,
    nr: nr!,
    yrkanden: ys ? numbers(ys) : [],
  }))
}

/** The part of a proposal that grants motions: "bifaller (delvis) … motion(er)…". */
export function grantedMotions(proposal: string): MotionCite[] {
  const m = proposal.match(
    /bifaller\s+(?:riksdagen\s+)?(?:delvis\s+)?motion(?:erna)?\s+([\s\S]*?)(?=\s+(?:och\s+)?(?:avslår|bifaller|lägger)\b|$)/
  )
  return m ? citedMotions(m[1]!) : []
}

/** Does the proposal pass a government bill (in whole or part)? */
export const grantsProposition = (proposal: string) =>
  /^Riksdagen (?:antar|godkänner|bifaller) (?:regeringens förslag|proposition)/.test(
    proposal
  ) || /Därmed bifaller riksdagen (?:delvis )?proposition/.test(proposal)

/**
 * Each reservation's own proposal, as it would have read: what follows "…
 * borde ha följande lydelse:" up to "Ställningstagande".
 */
export function reservationProposals(html: string): Map<string, string> {
  const out = new Map<string, string[]>()
  const ps = reportParagraphs(html)
  const start = ps.lastIndexOf("Reservationer")
  if (start < 0) return new Map()
  let nr: string | null = null
  let inProposal = false
  for (const p of ps.slice(start + 1)) {
    const heading = p.match(/^(\d+)\.$/)
    if (heading) {
      nr = heading[1]!
      inProposal = false
    } else if (/^Särskilda yttranden$|^Bilaga\b/.test(p)) break
    else if (/borde ha följande lydelse:$/.test(p)) inProposal = true
    else if (p === "Ställningstagande") inProposal = false
    else if (inProposal && nr) out.set(nr, [...(out.get(nr) ?? []), p])
  }
  return new Map([...out].map(([n, ps]) => [n, ps.join(" ")]))
}

/**
 * A motion's yrkande as a demand: "Riksdagen ställer sig bakom det som
 * anförs i motionen om att X och tillkännager detta för regeringen." → "X",
 * capitalised. Null when it is not a demand of that shape.
 */
export function demandOf(lydelse: string): string | null {
  const t = lydelse.replace(/\s+/g, " ").trim()
  const m =
    t.match(
      /anförs i motionen om (.+?) och tillkännager detta för regeringen\.?$/
    ) ?? t.match(/anförs i motionen om (.+?)\.?$/)
  if (m) {
    const d = m[1]!
      .replace(/^att /, "")
      .replace(
        /,? och (?:detta )?tillkännager (?:riksdagen )?(?:detta )?för regeringen$/,
        ""
      )
    // A bare topic ("gårdsförsäljning", "hur X ska utformas") says what,
    // not what they wanted.
    if (d.split(" ").length < 4 || /^hur\b/i.test(d)) return null
    // "…bostadsrätt,." in the source: one full stop, no stray comma.
    return d.charAt(0).toUpperCase() + d.slice(1).replace(/[\s.,;:]*$/, ".")
  }
  if (/^Riksdagen avslår (?:regeringens )?proposition/.test(t))
    return "Avslå regeringens förslag."
  return null
}

/** What one contested point was about, and which button was for it. */
export type Issue = {
  /** The demand, in the asker's words, capitalised: "Säkerställa att …". */
  text: string
  /** Who asked: the motions' parties, or ["Regeringen"]. */
  by: string[]
  /** The vote that meant yes to it: "Ja" is the committee's side. */
  side: "Ja" | "Nej"
  /** The party whose motion the text is quoted from. */
  from: string
  /**
   * How many demands the side would grant in all. A reservation often
   * bundles a dozen; the text is the first, and a reader should know that.
   */
  of: number
  /**
   * The chamber granted it only in part ("bifaller delvis"): it backed the
   * committee's own wording, not the motion's. The quote is still theirs.
   */
  partial: boolean
  /** The motion the text is quoted from, and everyone who signed it. */
  motion?: SignedMotion
}

export type SignedMotion = { id: string; signers: Person[] }

/** "Därmed bifaller riksdagen delvis motionerna …": a grant of less than asked. */
const grantsInPart = (text: string) =>
  /bifaller\s+(?:riksdagen\s+)?delvis\b/.test(text)

export type IssueInput = {
  proposal: string
  /** The reservation that challenged it, as it would have read. */
  reservation: string | null
  reservationParties: string[]
  /** Motions by "rm:nr", with their yrkanden and party. */
  motions: Map<
    string,
    { yrkanden: Map<string, string>; party: string; signed?: SignedMotion }
  >
  /** How each party voted, when known: an issue's askers must have voted for it. */
  lines?: Map<string, string | null>
}

function firstDemand(cites: MotionCite[], motions: IssueInput["motions"]) {
  for (const c of cites) {
    const m = motions.get(`${c.rm}:${c.nr}`)
    if (!m) continue
    for (const y of c.yrkanden.length ? c.yrkanden : ["1"]) {
      const text = demandOf(m.yrkanden.get(y) ?? "")
      if (text) return { text, party: m.party, signed: m.signed }
    }
  }
  return null
}

/** Every demand a grant covers: its yrkanden, or one per motion that names none. */
const demandCount = (cites: MotionCite[]) =>
  cites.reduce((n, c) => n + Math.max(1, c.yrkanden.length), 0)

const partiesOf = (cites: MotionCite[], motions: IssueInput["motions"]) => [
  ...new Set(cites.flatMap((c) => motions.get(`${c.rm}:${c.nr}`)?.party || [])),
]

/**
 * The issue of a contested point. A bill the committee passes is the
 * government's; a motion the committee grants is its authors' (side Ja);
 * a motion only the reservation would grant is the reservation's (side Nej).
 */
export function issueOf(i: IssueInput): Issue | null {
  if (grantsProposition(i.proposal)) return null // the bill: its summary says it better
  // Askers who voted against their own demand mean we read the wrong side:
  // a committee that grants a motion "delvis" can be granting less than asked.
  const votedFor = (by: string[], side: "Ja" | "Nej") => {
    if (!i.lines) return true
    const known = by.filter((p) => i.lines!.get(p))
    return (
      !known.length ||
      known.filter((p) => i.lines!.get(p) === side).length * 2 > known.length
    )
  }
  const granted = grantedMotions(i.proposal)
  if (granted.length) {
    const d = firstDemand(granted, i.motions)
    const by = partiesOf(granted, i.motions)
    if (d && votedFor(by, "Ja"))
      return {
        text: d.text,
        by,
        side: "Ja",
        from: d.party,
        of: demandCount(granted),
        partial: grantsInPart(i.proposal),
        ...(d.signed && { motion: d.signed }),
      }
  }
  const theirs = i.reservation ? grantedMotions(i.reservation) : []
  if (theirs.length) {
    const d = firstDemand(theirs, i.motions)
    const by = i.reservationParties.length
      ? i.reservationParties
      : partiesOf(theirs, i.motions)
    if (d && votedFor(by, "Nej"))
      return {
        text: d.text,
        by,
        side: "Nej",
        from: d.party,
        of: demandCount(theirs),
        partial: grantsInPart(i.reservation ?? ""),
        ...(d.signed && { motion: d.signed }),
      }
  }
  return null
}

/** The motion documents the issues need, by "rm:nr", from a report's references. */
export function issueMotionIds(
  report: DocumentRows,
  reportHtml: string | null
): string[] {
  const byKey = new Map(
    report.referens
      .filter((r) => r.ref_dok_typ === "mot")
      .map((r) => [`${r.ref_dok_rm}:${r.ref_dok_bet}`, r.ref_dok_id])
  )
  const res = reportHtml
    ? reservationProposals(reportHtml)
    : new Map<string, string>()
  const cites = report.utskottsforslag
    .filter((p) => p.beslutstyp === "röstning")
    .flatMap((p) => [
      ...grantedMotions(p.forslag.replace(/<[^>]+>/g, " ")).slice(0, 3),
      ...grantedMotions(res.get(p.motforslag_nummer ?? "") ?? "").slice(0, 3),
    ])
  return [
    ...new Set(cites.flatMap((c) => byKey.get(`${c.rm}:${c.nr}`) ?? [])),
  ].slice(0, 40)
}

/* ---------- How close it really was ---------- */

/**
 * The facts that make a close vote a story: the totals had everyone been
 * counted as they meant, what that would have changed, and whether those
 * away were more than the margin.
 */
export function closeCall(p: {
  totals: Partial<Record<VoteChoice, number>>
  notes: string[]
  winner: string | null
  byParty?: {
    party: string
    Ja: number
    Nej: number
    Avstår: number
    Frånvarande: number
  }[]
}) {
  const ja = p.totals.Ja ?? 0
  const nej = p.totals.Nej ?? 0
  const { corrections: wrong, complete } = readCorrections(p.notes)
  const meant = { Ja: ja, Nej: nej }
  for (const w of wrong) {
    if (w.counted === "Ja" || w.counted === "Nej") meant[w.counted]--
    if (w.meant === "Ja" || w.meant === "Nej") meant[w.meant]++
  }
  const side = (a: number, b: number) => (a > b ? "Ja" : b > a ? "Nej" : "lika")
  const was = side(ja, nej)
  const would = side(meant.Ja, meant.Nej)
  const away = p.totals.Frånvarande ?? 0
  const parties = (p.byParty ?? []).map((b) => ({ parti: b.party, ...b }))
  // With everyone in their seat, absentees voting with their party: the
  // parties pair off absences (kvittning), so these usually cancel out.
  const full = parties.length ? fullChamber(p.totals, parties) : null
  return {
    margin: Math.abs(ja - nej),
    away,
    awayCouldChange: voteMargin(p.totals, parties).absentCouldChange,
    full,
    /** The absentees were paired: as many from each side, near enough. */
    paired:
      !!full && away > 0 && Math.abs(full.Ja - full.Nej - (ja - nej)) <= 1,
    wrong,
    /** The totals as meant; null when a correction couldn't be read. */
    meant: complete ? meant : null,
    /**
     * What the meant totals would have given. A tie is nobody's win: the
     * chamber votes again at its next decision time (riksdagsordningen
     * 11 kap. 12 §). Null: no correction to count, one that couldn't be
     * read, or a vote that was itself a tie.
     */
    asMeant:
      !wrong.length || !complete || was === "lika"
        ? null
        : would === "lika"
          ? ("tie" as const)
          : would === was
            ? ("same" as const)
            : ("other" as const),
  }
}
