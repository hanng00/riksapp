/**
 * What has not been decided yet: a bill or a report from the government
 * ("proposition", "skrivelse"), and where it is on its way to a decision.
 * Everything said about it is Riksdagen's dates or the document's own words.
 */
import { z } from "zod"
import { htmlParagraphs, type DocumentRows } from "@workspace/domain"
import { personOf, refsOf, uppgift } from "./cases.ts"
import { committeeName } from "./rules.ts"
import { Case, Person, Step } from "./schemas.ts"

/** A document the government sent to the Riksdag. */
export const GovernmentDoc = z.object({
  id: z.string(),
  /** A skrivelse reports; only a proposition proposes something. */
  kind: z.enum(["skr", "prop"]),
  /** "Skr. 2026/27:24" */
  ref: z.string(),
  title: z.string(),
  /** "Justitiedepartementet" */
  department: z.string(),
  /** "Justitieutskottet"; empty while no committee is named. */
  committee: z.string(),
  date: z.string(),
  /** Who signed, in order: the last is the minister responsible. */
  signers: z.array(Person),
})
export type GovernmentDoc = z.infer<typeof GovernmentDoc>

/** An ärende the chamber has not decided and no committee has proposed on. */
export const Ahead = z.object({
  kind: z.literal("ahead"),
  /** The report's dok_id once a committee has one, else the document's. */
  id: z.string(),
  title: z.string(),
  committee: z.string(),
  /** The planned report: "2026/27:JuU7". */
  report: z.object({ id: z.string(), nr: z.string() }).nullable(),
  /** What the government sent; null when the report is on motions alone. */
  doc: GovernmentDoc.nullable(),
  /** The document's own "huvudsakliga innehåll". */
  content: z.array(z.string()),
  motionCount: z.number(),
  /** The last day to table a motion. */
  motionsUntil: z.string().nullable(),
  steps: z.array(Step),
})
export type Ahead = z.infer<typeof Ahead>

/** What /arende/… shows: a decision to read, or one still ahead. */
export const Matter = z.union([Ahead, Case])
export type Matter = z.infer<typeof Matter>
export const isAhead = (m: Matter): m is Ahead => "kind" in m

/** What Hem shows besides the votes. */
export const V1Front = z.object({
  /** The government's latest documents, newest first. */
  government: z.array(GovernmentDoc),
  /** Every day with a planned decision, soonest first. */
  planned: z.array(
    z.object({
      date: z.string(),
      items: z.array(
        z.object({
          id: z.string(),
          title: z.string(),
          committee: z.string(),
          /** How many motions it answers. */
          motions: z.number(),
        })
      ),
    })
  ),
  /** The last day a motion got a yes: see lastGranted. */
  lastGranted: z.string().nullable(),
  /** What a motion's chances are: see motionOdds. */
  odds: z.object({ handled: z.number(), granted: z.number() }),
})
export type V1Front = z.infer<typeof V1Front>

export function governmentDoc(doc: DocumentRows): GovernmentDoc {
  const d = doc.dokument
  // Both are "prop" in Riksdagen's data; the status line tells them apart.
  const kind = /^Skrivelsen\b/.test(uppgift(doc, "statustext") ?? "")
    ? "skr"
    : "prop"
  return {
    id: d.dok_id,
    kind,
    ref: `${kind === "skr" ? "Skr." : "Prop."} ${d.rm}:${d.beteckning}`,
    title: d.titel,
    department: d.organ,
    committee: uppgift(doc, "tilldelat") ?? "",
    date: d.datum,
    signers: doc.intressent
      .filter((i) => i.roll.startsWith("Statsråd"))
      .map(personOf),
  }
}

/**
 * "Skrivelsens huvudsakliga innehåll" from a document's HTML: the
 * government's own summary on its first page, up to the table of contents.
 */
export function mainContent(html: string): string[] {
  const body = html.match(
    /(?:Propositionens|Skrivelsens) huvudsakliga innehåll<\/p>([\s\S]*?)(?:Innehållsförteckning|<div id="page_3"|$)/i
  )?.[1]
  // Page numbers and running heads stand as paragraphs of their own.
  return htmlParagraphs(body ?? "").filter((p) => p.length > 40)
}

/**
 * The way from proposal to decision, with the dates Riksdagen has set. The
 * step it is at is the last one whose day has come.
 */
export function stepsAhead(
  doc: DocumentRows | null,
  report: DocumentRows | null,
  today: string
): Step[] {
  const on = (d: DocumentRows | null, kod: string) =>
    d?.aktivitet.find((a) => a.kod === kod)?.datum ?? null
  const work = on(report, "UBE")
  const working = !!work && work <= today
  const committee = report
    ? committeeName(report.dokument.organ)
    : (doc && uppgift(doc, "tilldelat")) || "utskott"
  const all = [
    ...(doc
      ? [{ label: "Inlämnad till riksdagen", date: doc.dokument.datum }]
      : []),
    working
      ? { label: "Utskottet arbetar", date: work, since: true }
      : { label: `Till ${committee}`, date: on(doc, "HÄN") ?? work },
    { label: "Utskottets förslag", date: on(report, "JUS") },
    { label: "Debatt", date: on(report, "BEH") },
    { label: "Beslut", date: on(report, "BES") },
  ]
  const now = all.findLastIndex((s) => s.date !== null && s.date <= today)
  return all.map((s, i) => ({
    since: false,
    ...s,
    state: i < now ? "done" : i === now ? "now" : "next",
  }))
}

/**
 * A document, a planned report, or both, that nobody has decided: null once
 * the committee has proposed something, since there is a case to tell then.
 */
export function toAhead(input: {
  doc: DocumentRows | null
  report: DocumentRows | null
  html: string | null
  today: string
}): Ahead | null {
  const { doc, report, html, today } = input
  const main = report ?? doc
  if (!main || report?.utskottsforslag.length) return null
  // The day is set before the sitting: see reportState.
  const decided = report && uppgift(report, "beslutdatumtid")?.slice(0, 10)
  if (decided && decided <= today) return null
  const government = doc && governmentDoc(doc)
  return {
    kind: "ahead",
    id: main.dokument.dok_id,
    title: doc?.dokument.titel ?? main.dokument.titel,
    committee: report
      ? committeeName(report.dokument.organ)
      : (government?.committee ?? ""),
    report: report && {
      id: report.dokument.dok_id,
      nr: `${report.dokument.rm}:${report.dokument.beteckning}`,
    },
    doc: government,
    content: html ? mainContent(html) : [],
    motionCount: report ? refsOf(report, "behandlar", "mot").length : 0,
    motionsUntil: doc?.aktivitet.find((a) => a.kod === "MOT")?.datum ?? null,
    steps: stepsAhead(doc, report, today),
  }
}

const dayMonth = (iso: string) =>
  new Intl.DateTimeFormat("sv-SE", {
    day: "numeric",
    month: "long",
    timeZone: "UTC",
  }).format(new Date(`${iso}T00:00:00Z`))

const KIND = { skr: "skrivelsen", prop: "propositionen" }

/** What happens next, in one or two sentences made of the dates alone. */
export function aheadLine(a: Ahead, today: string): string {
  const step = (label: string) => a.steps.find((s) => s.label === label)?.date
  const committee = a.committee || "Ett utskott"
  const proposal = step("Utskottets förslag")
  const decision = step("Beslut")
  const referred = a.steps.find((s) => s.label.startsWith("Till "))?.date
  const lines: string[] = []
  if (proposal && proposal > today)
    lines.push(`${committee} lämnar sitt förslag ${dayMonth(proposal)}.`)
  else if (a.doc && referred && referred > today)
    lines.push(`${committee} får ${KIND[a.doc.kind]} ${dayMonth(referred)}.`)
  if (decision)
    lines.push(
      decision > today
        ? `Riksdagen beslutar ${dayMonth(decision)}.`
        : `Beslutet var planerat till ${dayMonth(decision)}. Vi har inte fått det än.`
    )
  else if (a.motionsUntil && a.motionsUntil >= today)
    lines.push(
      `Ledamöterna kan lämna motioner till och med ${dayMonth(a.motionsUntil)}.`
    )
  if (!decision) lines.push("Dagen för beslut är inte satt.")
  return lines.join(" ")
}

const STATUS: Record<string, string> = {
  "Inlämnad till riksdagen": "Inlämnad",
  "Utskottet arbetar": "I utskottet",
  "Utskottets förslag": "Förslaget är klart",
  Debatt: "Debatterat",
  Beslut: "Väntar på beslutet",
}

/** Where it is, in a word or two: "I utskottet". */
export function aheadStatus(steps: Step[]): string {
  const now = steps.find((s) => s.state === "now")
  return now ? (STATUS[now.label] ?? "Hos utskottet") : "Planerat"
}
