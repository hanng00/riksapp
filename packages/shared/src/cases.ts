/**
 * Rules that tell an ärende as a chat and a question as a DM. Pure functions
 * over Riksdagen's records: the Worker fetches, these decide.
 */
import { z } from "zod"
import type { RawDocStatus, RawPeople } from "./riksdagen.ts"
import { decodeEntities, replyDelayDays } from "./rules.ts"
import type {
  Case,
  CasePoint,
  Debate,
  DmQuestion,
  Message,
  Motion,
  PartyVote,
  Person,
  PreliminaryVote,
  TimelineStep,
  VoteTotals,
} from "./schemas.ts"

const TAG = /<[^>]+>/g
const BLOCK = /<\/?(p|div|li|ul|ol|br|h\d|tr|table|dl|dt|dd)\b[^>]*>/gi

/** Document HTML → its paragraphs and list items, as plain text. */
export function htmlParagraphs(html: string | null | undefined): string[] {
  return decodeEntities((html ?? "").replace(BLOCK, "\n").replace(TAG, ""))
    .replace(/ /g, " ")
    .split(/\n\s*/)
    .map((p) => p.replace(/\s+/g, " ").trim())
    .filter(Boolean)
}

/** Riksdagen's party lists: `"S","V","MP"` → ["S", "V", "MP"]. */
export const partyList = (s: string): string[] =>
  s
    .replace(/"/g, "")
    .split(",")
    .map((p) => p.trim())
    .filter(Boolean)

/** A `dokuppgift` value by its code, e.g. "notis" for "Beslut i korthet". */
export const uppgift = (doc: RawDocStatus, kod: string): string | null =>
  doc.dokuppgift.find((u) => u.kod === kod)?.text || null

const day = (datetime: string) => datetime.slice(0, 10)

/**
 * "Finansminister Elisabeth Svantesson" → role and name. Roles can be long
 * ("Minister för … och utrikeshandel"): the role ends at its last word that
 * is lowercase or a minister's title, and the name is what follows.
 */
export function splitRole(title: string): { name: string; role?: string } {
  const words = title.trim().split(/\s+/)
  const end = words.findLastIndex(
    (w) => /^\p{Ll}/u.test(w) || /(minister|ministern|Statsrådet)$/i.test(w)
  )
  return end < 0 || end === words.length - 1
    ? { name: title.trim() }
    : {
        role: words.slice(0, end + 1).join(" "),
        name: words.slice(end + 1).join(" "),
      }
}

const personOf = (p: RawPeople[number]): Person => {
  const { name, role } = splitRole(p.namn)
  return { id: p.intressent_id, name, party: p.partibet.toUpperCase(), role }
}

const byRole = (people: RawPeople, ...roles: string[]) =>
  people.filter((p) => roles.includes(p.roll))

// ---- the vote --------------------------------------------------------------

const VoteTable = z.object({
  table: z.object({
    tbody: z.object({
      tr: z.preprocess(
        (x) => (Array.isArray(x) ? x : [x]),
        z.array(z.object({ th: z.string(), td: z.array(z.coerce.number()) }))
      ),
    }),
  }),
})

/**
 * Riksdagen's vote table (Parti | Ja | Nej | Avstående | Frånvarande, as
 * JSON) → votes per party and in total. Empty for a point without a vote.
 */
export function partyTable(raw: unknown): {
  byParty: PartyVote[]
  totals: VoteTotals
} {
  const table = VoteTable.safeParse(raw)
  if (!table.success) return { byParty: [], totals: {} }
  const byParty = table.data.table.tbody.tr.map(({ th, td }) => ({
    party: th,
    Ja: td[0] ?? 0,
    Nej: td[1] ?? 0,
    Avstår: td[2] ?? 0,
    Frånvarande: td[3] ?? 0,
  }))
  const totals: VoteTotals = { Ja: 0, Nej: 0, Avstår: 0, Frånvarande: 0 }
  for (const p of byParty)
    for (const k of ["Ja", "Nej", "Avstår", "Frånvarande"] as const)
      totals[k] = totals[k]! + p[k]
  return { byParty, totals }
}

/** A protocol's text (`dokument/{id}.text`, escaped HTML) → plain lines. */
export function protocolLines(text: string): string[] {
  return decodeEntities(decodeEntities(text).replace(TAG, "\n"))
    .replace(/ /g, " ")
    .split("\n")
    .map((l) => l.replace(/\s+/g, " ").trim())
    .filter(Boolean)
}

/** "SoU24 Bättre förutsättningar …", the heading of a report in a protocol. */
const REPORT_HEADING = /^\p{Lu}[\p{L}]{0,5}\d+[a-z]? \S/u

export type ProtocolPoint = { preliminary: PreliminaryVote[]; notes: string[] }

/**
 * The chamber's decisions on one report, from the protocol: the first-round
 * votes between reservations (only recorded here) and members' notes that
 * they pressed the wrong button. Keyed by point number.
 */
export function protocolVotes(
  text: string,
  bet: string
): Map<string, ProtocolPoint> {
  const lines = protocolLines(text)
  const out = new Map<string, ProtocolPoint>()
  // The decision section: the report's heading, then its points or result.
  let start = -1
  for (let i = lines.length - 2; i >= 0; i--)
    if (
      lines[i]!.startsWith(`${bet} `) &&
      /^(Punkt \d|Kammaren |1\. utskottet)/.test(lines[i + 1]!)
    ) {
      start = i
      break
    }
  if (start < 0) return out

  let punkt = "1"
  let round: PreliminaryVote | null = null
  const point = () => {
    let p = out.get(punkt)
    if (!p) out.set(punkt, (p = { preliminary: [], notes: [] }))
    return p
  }
  for (const l of lines.slice(start + 1)) {
    if (/^§ ?\d/.test(l) || REPORT_HEADING.test(l)) break
    let m: RegExpMatchArray | null
    if ((m = l.match(/^Punkt (\d+)/))) {
      punkt = m[1]!
      round = null
    } else if (/^Förberedande votering/.test(l)) {
      round = { options: [], abstained: 0, absent: 0, winner: null }
      point().preliminary.push(round)
    } else if (/^(Huvudvotering|Votering)/.test(l)) {
      round = null
    } else if (/anmälde att/.test(l)) {
      point().notes.push(l)
    } else if (round) {
      if ((m = l.match(/^(\d+) för (.+)$/)))
        round.options.push({ label: m[2]!, votes: Number(m[1]) })
      else if ((m = l.match(/^(\d+) avstod$/))) round.abstained = Number(m[1])
      else if ((m = l.match(/^(\d+) frånvarande$/))) round.absent = Number(m[1])
      else if ((m = l.match(/^Kammaren biträdde (.+?)\.?$/)))
        round.winner = m[1]!
    }
  }
  return out
}

/** The committee's points with how the chamber decided each. */
export function casePoints(
  report: RawDocStatus,
  protocol: Map<string, ProtocolPoint>
): CasePoint[] {
  return report.dokutskottsforslag.map((p) => {
    const { byParty, totals } = partyTable(p.votering_sammanfattning_html)
    const fromProtocol = protocol.get(p.punkt)
    return {
      punkt: p.punkt,
      title: p.rubrik,
      proposal: htmlParagraphs(p.forslag).join(" "),
      voted: p.beslutstyp === "röstning",
      against: p.motforslag_nummer
        ? { nr: p.motforslag_nummer, parties: partyList(p.motforslag_partier) }
        : null,
      winner: p.vinnare || null,
      totals,
      byParty,
      preliminary: fromProtocol?.preliminary ?? [],
      notes: fromProtocol?.notes ?? [],
    }
  })
}

// ---- who gets shown --------------------------------------------------------

/**
 * Which speeches a case shows before "show all": each party's first main
 * speech, in speaking order. A fixed rule, so we never pick favourites.
 */
export function partyFirstSpeeches(messages: Message[]): number[] {
  const seen = new Set<string>()
  const out: number[] = []
  for (const m of messages) {
    if (m.replik || !m.party || seen.has(m.party)) continue
    seen.add(m.party)
    out.push(m.nr)
  }
  return out
}

/** "av Karin Rågsjö m.fl. (V)" → V; a joint motion counts for its first party. */
export function motionParty(subtitle: string): string {
  const m = subtitle.match(/\(([^)]+)\)\s*$/)
  return m ? m[1]!.split(",")[0]!.trim().toUpperCase() : ""
}

export type MotionRef = { id: string; nr: string; subtitle: string }

/**
 * The motions a case quotes: each party's first, by number. Big reports
 * cover hundreds of motions; this keeps every party heard, once.
 */
export function firstMotionPerParty(refs: MotionRef[]): {
  picked: MotionRef[]
  parties: string[]
} {
  const sorted = [...refs].sort((a, b) => Number(a.nr) - Number(b.nr))
  const firsts = new Map<string, MotionRef>()
  for (const r of sorted) {
    const party = motionParty(r.subtitle)
    if (!firsts.has(party)) firsts.set(party, r)
  }
  return {
    picked: [...firsts.values()],
    parties: [...firsts.keys()].filter(Boolean),
  }
}

export function toMotion(doc: RawDocStatus): Motion {
  const signer = byRole(doc.dokintressent, "undertecknare")[0]
  const filed = doc.dokaktivitet.find((a) => a.kod === "INL")?.datum
  return {
    id: doc.dokument.dok_id,
    nr: doc.dokument.beteckning,
    date: day(filed ?? doc.dokument.datum),
    by: signer
      ? personOf(signer)
      : { id: "", name: doc.dokument.subtitel, party: "" },
    text: doc.dokforslag[0]?.lydelse || null,
  }
}

// ---- the case --------------------------------------------------------------

const refsOf = (doc: RawDocStatus, typ: string, dokTyp?: string) =>
  doc.dokreferens.filter(
    (r) => r.referenstyp === typ && (!dokTyp || r.ref_dok_typ === dokTyp)
  )

/** What a case route needs to fetch, read from the report. */
export function caseSources(report: RawDocStatus) {
  const motions = firstMotionPerParty(
    refsOf(report, "behandlar", "mot").map((r) => ({
      id: r.ref_dok_id,
      nr: r.ref_dok_bet,
      subtitle: r.ref_dok_subtitel,
    }))
  )
  const protocol =
    refsOf(report, "protokollbeslut")[0] ?? refsOf(report, "protokolldebatt")[0]
  return {
    propositions: refsOf(report, "behandlar", "prop").map((r) => r.ref_dok_id),
    motions: motions.picked.map((m) => m.id),
    motionCount: refsOf(report, "behandlar", "mot").length,
    motionParties: motions.parties,
    /** The protocol with the decision, and the riksmöte of its debate. */
    protocol: protocol
      ? { id: protocol.ref_dok_id, rm: protocol.ref_dok_rm }
      : null,
  }
}

const headingOf = (s: string | null) =>
  s?.replace(/\s*\([^)]*\)\s*$/, "") ?? null

export type CaseInput = {
  report: RawDocStatus
  propositions: RawDocStatus[]
  motions: RawDocStatus[]
  debate: Debate | null
  protocolText: string | null
  committee: string
}

export function toCase({
  report,
  propositions,
  motions,
  debate,
  protocolText,
  committee,
}: CaseInput): Case {
  const d = report.dokument
  const sources = caseSources(report)
  const points = casePoints(
    report,
    protocolText ? protocolVotes(protocolText, d.beteckning) : new Map()
  )
  const decided = uppgift(report, "beslutdatumtid")
  const notis = uppgift(report, "notis") ?? uppgift(report, "utsknotis")
  const props = propositions.map((p) => ({
    id: p.dokument.dok_id,
    nr: `${p.dokument.rm}:${p.dokument.beteckning}`,
    title: p.dokument.titel,
    date: day(p.dokument.datum),
    ministers: p.dokintressent
      .filter((i) => i.roll.startsWith("Statsråd"))
      .map(personOf),
    proposals: [...new Set(p.dokforslag.map((f) => f.lydelse).filter(Boolean))],
  }))
  const shownMotions = motions.map(toMotion)
  const reservations = report.dokmotforslag
    .filter((r) => r.typ === "reservation")
    .map((r) => ({
      nr: r.nummer,
      parties: partyList(r.partier),
      punkt: r.utskottsforslag_punkt,
    }))
  const reportDate = day(d.datum)

  return {
    id: d.dok_id,
    rm: d.rm,
    bet: d.beteckning,
    committee,
    title: d.titel,
    headline: headingOf(
      uppgift(report, "notisrubrik") ?? uppgift(report, "utsknotisrubrik")
    ),
    summary: htmlParagraphs(notis),
    decided: decided ? day(decided) : null,
    decision: uppgift(report, "rdbeslut"),
    propositions: props,
    motions: shownMotions,
    motionCount: sources.motionCount,
    motionParties: sources.motionParties,
    report: {
      date: reportDate,
      text: htmlParagraphs(uppgift(report, "utsknotis")).length
        ? htmlParagraphs(uppgift(report, "utsknotis"))
        : [uppgift(report, "beslutssammanfattningusk") ?? ""].filter(Boolean),
      reservations,
    },
    debate:
      debate && debate.messages.length
        ? {
            date: debate.date,
            messages: debate.messages,
            highlights: partyFirstSpeeches(debate.messages),
          }
        : null,
    points,
    timeline: caseTimeline({
      report,
      committee,
      propositions: props,
      motions: shownMotions,
      motionCount: sources.motionCount,
      motionParties: sources.motionParties,
      speeches: debate?.messages.length ?? 0,
      points,
      decided: decided ? day(decided) : null,
    }),
  }
}

/** "Ärendets gång": the steps a case went through, with dates. */
export function caseTimeline(c: {
  report: RawDocStatus
  committee: string
  propositions: { date: string }[]
  motions: Motion[]
  motionCount: number
  motionParties: string[]
  speeches: number
  points: CasePoint[]
  decided: string | null
}): TimelineStep[] {
  const steps: TimelineStep[] = []
  const prop = c.propositions[0]
  if (prop)
    steps.push({
      date: prop.date,
      label: "Proposition",
      detail: "Regeringen lämnar förslaget",
    })
  const motionDates = c.motions
    .map((m) => m.date)
    .filter((x): x is string => !!x)
    .sort()
  if (c.motionCount && motionDates.length)
    steps.push({
      date: motionDates[0]!,
      until: motionDates.at(-1)!,
      label: prop ? "Följdmotioner" : "Motioner",
      detail: `${c.motionCount} st, från ${c.motionParties.join(", ")}`,
    })
  const work = c.report.dokaktivitet.filter((a) =>
    ["UBE", "JUS"].includes(a.kod)
  )
  if (work.length)
    steps.push({
      date: day(work[0]!.datum),
      until: day(work.at(-1)!.datum),
      label: "Utskottet bereder",
      detail: `${c.committee}, betänkande ${c.report.dokument.beteckning}`,
    })
  const debated = uppgift(c.report, "debattdatumtid")
  if (debated && c.speeches)
    steps.push({
      date: day(debated),
      label: "Debatt",
      detail: `${c.speeches} anföranden i kammaren`,
    })
  if (c.decided) {
    const voted = c.points.filter((p) => p.voted)
    const lost = voted.filter((p) => p.winner && p.winner !== "utskottet")
    steps.push({
      date: c.decided,
      label: voted.length ? "Omröstning" : "Beslut",
      detail: !voted.length
        ? "Utan omröstning"
        : lost.length
          ? `${voted.length} omröstningar, utskottet förlorade punkt ${lost.map((p) => p.punkt).join(", ")}`
          : `${voted.length} ${voted.length === 1 ? "omröstning" : "omröstningar"}, utskottet vann ${voted.length === 1 ? "" : "alla"}`.trim(),
    })
  }
  return steps
}

// ---- DMs -------------------------------------------------------------------

/** Who asked whom: the pair a DM is about. */
export function dmPair(q: RawDocStatus): { asker: Person; minister: Person } {
  const asker = byRole(q.dokintressent, "undertecknare", "fragestallare")[0]
  const minister = byRole(q.dokintressent, "besvaradav", "stalldtill")[0]
  return {
    asker: asker
      ? personOf(asker)
      : { id: "", name: q.dokument.subtitel, party: "" },
    minister: minister
      ? personOf(minister)
      : {
          id: "",
          ...splitRole(q.dokument.mottagare.replace(/\s*\([^)]*\)$/, "")),
          party: "",
        },
  }
}

/** The question's own words: what follows its "till <minister>" line. */
function questionText(html: string) {
  const paras = htmlParagraphs(html)
  const to = paras.findIndex((p) => /^till /.test(p))
  return to < 0 ? paras : paras.slice(to + 1)
}

/** The answer's own words: after its headings, before "Stockholm den …". */
function answerText(html: string, title: string) {
  const paras = htmlParagraphs(html)
  const end = paras.findIndex((p) => /^Stockholm den/.test(p))
  const body = paras.slice(0, end < 0 ? undefined : end)
  const start = body.findLastIndex(
    (p, i) => i < 4 && (/^(Svar på |till )/.test(p) || p === title)
  )
  return body.slice(start + 1)
}

/**
 * A written question or an interpellation, with its answer: a written answer
 * document, or, for an interpellation, the minister's speech in the debate.
 */
export function toDmQuestion(
  q: RawDocStatus,
  answer: RawDocStatus | null,
  debate: Debate | null
): DmQuestion {
  const d = q.dokument
  const kind = d.doktyp === "ip" ? "ip" : "fr"
  const date = day(d.datum)
  const { asker, minister } = dmPair(q)
  let reply: DmQuestion["answer"] = null
  if (answer) {
    const a = answer.dokument
    const by = byRole(answer.dokintressent, "besvaradav")[0]
    reply = {
      date: day(a.datum),
      by: by ? personOf(by) : minister,
      text: answerText(a.html, a.titel),
      days: replyDelayDays(date, day(a.datum)),
    }
  } else if (debate) {
    // The minister asked, or whoever answered for them: the first main
    // speech by someone other than the asker.
    const first =
      debate.messages.find((m) => m.from === minister.id) ??
      debate.messages.find((m) => !m.replik && m.party && m.from !== asker.id)
    if (first) {
      const joined = new Map<string, Person>()
      for (const m of debate.messages)
        if (m.from !== asker.id && m.from !== first.from)
          joined.set(m.from, { id: m.from, name: m.name, party: m.party })
      reply = {
        date: debate.date,
        by:
          first.from === minister.id
            ? minister
            : { id: first.from, name: first.name, party: first.party },
        text: first.paras,
        days: replyDelayDays(date, debate.date),
        speeches: debate.messages.length,
        joined: [...joined.values()],
      }
    }
  }
  return {
    id: d.dok_id,
    kind,
    nr: `${d.rm}:${d.beteckning}`,
    title: d.titel,
    date,
    text: questionText(d.html),
    answer: reply,
  }
}

/** The written answer to a question, if Riksdagen links one. */
export const answerRef = (q: RawDocStatus) =>
  refsOf(q, "frågesvar")[0]?.ref_dok_id ?? null

/** The protocol of an interpellation's debate, and its riksmöte. */
export const interpellationDebateRef = (q: RawDocStatus) => {
  const r = refsOf(q, "ipsvarid")[0]
  return r ? { id: r.ref_dok_id, rm: r.ref_dok_rm } : null
}

/** For a proposition or motion: the report that handles it, if any. */
export const handledIn = (doc: RawDocStatus) =>
  refsOf(doc, "behandlas_i", "bet")[0]?.ref_dok_id ?? null
