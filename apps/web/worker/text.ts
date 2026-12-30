/**
 * Each page's text as plain HTML, for whoever reads it without the app: the
 * same facts and words, from the same rules (@workspace/shared), with real
 * links between the pages. Class names are the app's own.
 */
import {
  addWeeks,
  aheadLine,
  AI,
  andList,
  asked,
  caseAnswer,
  gotWord,
  longDay,
  MCP_URL,
  OM,
  voteResult,
  voteSides,
  weekNumber,
  type Ahead,
  type Case,
  type WeekKey,
} from "@workspace/shared"
import type { DecidedReport } from "@workspace/store"
import { escape } from "./page.ts"

const p = (s: string) => `<p>${escape(s)}</p>`
const h2 = (s: string) =>
  `<h2 class="mt-4 font-heading text-title3">${escape(s)}</h2>`
const a = (href: string, text: string) =>
  `<a class="link" href="${escape(href)}">${escape(text)}</a>`
const ul = (items: string[], tag: "ul" | "ol" = "ul") =>
  `<${tag} class="flex flex-col gap-1 pl-5 ${tag === "ol" ? "list-decimal" : "list-disc"}">${items.map((i) => `<li>${i}</li>`).join("")}</${tag}>`

const article = (title: string, ...parts: string[]) =>
  `<main class="mx-auto flex h-svh max-w-[720px] flex-col gap-2 overflow-y-auto p-5 text-callout">` +
  `<h1 class="font-heading text-title1 font-semibold">${escape(title)}</h1>` +
  parts.filter(Boolean).join("") +
  `<nav class="mt-4 flex flex-wrap gap-4">${[
    a("/", "Veckans beslut"),
    a("/trender", "Trender"),
    a("/sok", "Sök"),
    a("/om", "Om Politikerkollen"),
    a("/ai", "Använd i din AI-app"),
  ].join("")}</nav></main>`

const casePath = (id: string) => `/arende/${encodeURIComponent(id)}`
const reportList = (rs: DecidedReport[]) =>
  ul(rs.map((r) => `${a(casePath(r.id), r.title)}, ${escape(longDay(r.done))}`))

/** An ärende: the answer, what it means, each vote by party, the sources. */
export function caseHtml(c: Case, related: DecidedReport[]): string {
  const votes = asked(c)
  const document = (id: string) =>
    `https://www.riksdagen.se/sv/dokument-och-lagar/dokument/_${encodeURIComponent(id)}/`
  return article(
    c.headline ?? c.title,
    p(caseAnswer(c)),
    ...c.summary.map(p),
    votes.length ? h2("Hur röstade partierna?") : "",
    ...votes.map((d) => {
      const result = voteResult(d.point)
      const who = d.government ? "Regeringen" : andList(d.askers)
      return (
        `<h3 class="mt-2 font-semibold">${a(`${casePath(c.id)}/punkt/${encodeURIComponent(d.point.punkt)}`, d.point.title)}</h3>` +
        p(
          `${result.charAt(0).toUpperCase()}${result.slice(1)}. ${voteSides(d.point)}`
        ) +
        (who ? p(`${who} ${gotWord(d)} sitt förslag.`) : "")
      )
    }),
    votes.length
      ? p(
          "En ja-röst är en röst för utskottets förslag, inte för eller emot själva ämnet."
        )
      : "",
    h2("Källor"),
    ul([
      a(document(c.id), `Betänkande ${c.rm}:${c.bet}, ${c.committee}`),
      ...c.propositions.map((x) =>
        a(document(x.id), `Proposition ${x.nr}: ${x.title}`)
      ),
    ]),
    related.length ? h2("Fler beslut på samma område") : "",
    related.length ? reportList(related) : ""
  )
}

/** An ärende still ahead: what it is, the days to come, and the document. */
export function aheadHtml(x: Ahead, today: string): string {
  const document = (id: string) =>
    `https://www.riksdagen.se/sv/dokument-och-lagar/dokument/_${encodeURIComponent(id)}/`
  return article(
    x.title,
    p(aheadLine(x, today)),
    h2("Var är ärendet nu?"),
    ul(
      x.steps.map((s) =>
        escape(`${s.label}: ${s.date ? longDay(s.date) : "inte satt"}`)
      ),
      "ol"
    ),
    x.content.length ? h2("Regeringens egen sammanfattning") : "",
    ...x.content.map(p),
    h2("Källor"),
    ul([
      ...(x.doc
        ? [
            a(document(x.doc.id), x.doc.ref) +
              escape(
                `, ${x.doc.department}, undertecknad av ${andList(x.doc.signers.map((s) => `${s.name} (${s.party})`))}`
              ),
          ]
        : []),
      ...(x.report
        ? [a(document(x.report.id), `Betänkande ${x.report.nr}`)]
        : []),
    ])
  )
}

/** Hem or a week: what was decided, newest first, and the way to other weeks. */
export function decisionsHtml(
  title: string,
  intro: string,
  reports: DecidedReport[],
  week: WeekKey,
  thisWeek: WeekKey
): string {
  const to = (k: WeekKey) =>
    a(k === thisWeek ? "/" : `/vecka/${k}`, `Vecka ${weekNumber(k)}`)
  return article(
    title,
    p(intro),
    reports.length ? reportList(reports) : p("Inga beslut den här veckan."),
    `<p>${to(addWeeks(week, -1))}${week < thisWeek ? ` · ${to(addWeeks(week, 1))}` : ""}</p>`
  )
}

export const omHtml = () =>
  article(
    OM.title,
    p(OM.lead),
    p(OM.note),
    h2(OM.why.title),
    ...OM.why.paragraphs.map(p),
    h2(OM.what.title),
    ul(OM.what.points.map(escape)),
    p(OM.source)
  )

export const aiHtml = () =>
  article(
    AI.title,
    p(AI.lead),
    `<p><code>${escape(MCP_URL)}</code></p>`,
    ...AI.apps.flatMap((app) => [
      h2(app.name),
      `<p>${a(app.open.href, app.open.label)}</p>`,
      ul(app.steps.map(escape), "ol"),
      p(app.note),
    ]),
    p(AI.other),
    h2("Prova att fråga"),
    ul(AI.questions.map(escape)),
    p(AI.safe)
  )

/** A page that is only a tool in the app: its name and what it does. */
export const plainHtml = (title: string, text: string) =>
  article(title, p(text))
