/**
 * What each tool answers: the app's own shapes, cut to what a model needs to
 * answer from and to link. Every document carries the `url` a person can
 * check it at: the page here, else Riksdagen's.
 */
import { partyLine } from "@workspace/domain"
import {
  outcomeSentence,
  type Case,
  type CasePoint,
  type Dm,
  type FeedItem,
  type Person,
  type V1Home,
  type WeekKey,
} from "@workspace/shared"

const cut = (s: string, n: number) =>
  s.length > n ? `${s.slice(0, n - 1)}…` : s
const personName = (p: Person) => (p.party ? `${p.name} (${p.party})` : p.name)

const atRiksdagen = (id: string) =>
  `https://www.riksdagen.se/sv/dokument-och-lagar/dokument/_${encodeURIComponent(id)}/`
const casePage = (origin: string, id: string) =>
  `${origin}/arende/${encodeURIComponent(id)}`

/** A search hit. Bills open the ärende that handled them, as in the app. */
export const hitView = (h: FeedItem, origin: string) => ({
  id: h.id,
  kind: h.kind,
  title: h.title,
  ...(h.preview && h.preview !== h.title
    ? { preview: cut(h.preview, 200) }
    : {}),
  date: h.date,
  // A report's day is set before the sitting, so it can lie ahead.
  ...(h.done
    ? { [h.kind === "bet" ? "decisionDay" : "answered"]: h.done }
    : {}),
  ...(h.from ? { from: h.from } : {}),
  ...(h.to ? { to: h.to } : {}),
  ...(h.snippet ? { match: h.snippet.replace(/[«»]/g, "") } : {}),
  url:
    h.kind === "bet" || h.kind === "prop"
      ? casePage(origin, h.id)
      : atRiksdagen(h.id),
})

/** A voted point: the result, and each party's votes with its line. */
function pointView(p: CasePoint, decided: boolean, url: string) {
  const base = {
    punkt: p.punkt,
    title: p.title,
    proposal: cut(p.proposal, 600),
    url: `${url}/punkt/${encodeURIComponent(p.punkt)}`,
    ...(p.against
      ? { reservation: { nr: p.against.nr, parties: p.against.parties } }
      : {}),
    ...(p.issue
      ? {
          about: {
            text: p.issue.text,
            askedBy: p.issue.by,
            grantedBy: p.issue.side,
          },
        }
      : {}),
  }
  if (!p.byParty.length)
    return {
      ...base,
      votes: decided ? "not loaded here yet" : "not held yet",
    }
  return {
    ...base,
    winner: p.winner,
    totals: p.totals,
    parties: Object.fromEntries(
      p.byParty.map(({ party, ...n }) => [
        party === "-" ? "utan parti" : party,
        { line: party === "-" ? null : partyLine(n), ...n },
      ])
    ),
    outcome: outcomeSentence(p.outcome),
    ...(p.notes.length ? { notes: p.notes } : {}),
  }
}

export function caseView(c: Case, origin: string) {
  const url = casePage(origin, c.id)
  const voted = c.points.filter((p) => p.voted)
  return {
    id: c.id,
    url,
    source: atRiksdagen(c.id),
    report: `${c.rm}:${c.bet}`,
    committee: c.committee,
    title: c.title,
    headline: c.headline,
    decided: c.decided,
    decision: c.decided ? c.decision : null,
    summary: c.summary.length ? c.summary : c.report.text,
    bills: c.propositions.map((p) => ({
      id: p.id,
      nr: p.nr,
      title: p.title,
      date: p.date,
      proposals: p.proposals.slice(0, 5).map((t) => cut(t, 300)),
      source: atRiksdagen(p.id),
    })),
    motions: {
      count: c.motionCount,
      parties: c.motionParties,
      firstOfEachParty: c.motions.map((m) => ({
        id: m.id,
        by: personName(m.by),
        text: m.text && cut(m.text, 300),
        source: atRiksdagen(m.id),
      })),
    },
    reservations: c.report.reservations,
    points: voted.map((p) => pointView(p, c.decided !== null, url)),
    /** Settled by acclamation: nobody asked for a count. */
    pointsWithoutVote: c.points
      .filter((p) => !p.voted)
      .map((p) => ({ punkt: p.punkt, title: p.title })),
    why: c.why.map((w) => w.text),
    timeline: c.timeline,
    debate: c.debate
      ? { date: c.debate.date, speeches: c.debate.messages.length }
      : null,
  }
}

export function debateView(
  c: Case,
  page: { party?: string; limit: number; offset: number },
  origin: string
) {
  const party = page.party?.trim().toUpperCase()
  const all = (c.debate?.messages ?? []).filter(
    (m) => !party || m.party.toUpperCase() === party
  )
  return {
    title: c.headline ?? c.title,
    url: casePage(origin, c.id),
    date: c.debate?.date ?? null,
    speeches: all.length,
    offset: page.offset,
    more: all.length > page.offset + page.limit,
    items: all.slice(page.offset, page.offset + page.limit).map((m) => ({
      nr: m.nr,
      speaker: m.party ? `${m.name} (${m.party})` : m.name,
      ...(m.replik ? { reply: true } : {}),
      text: m.paras.join("\n"),
      ...(m.url ? { source: m.url } : {}),
    })),
  }
}

export const questionsView = (dm: Dm) => ({
  asker: personName(dm.asker),
  minister: personName(dm.minister),
  questions: dm.questions.map((q) => ({
    id: q.id,
    kind: q.kind,
    nr: q.nr,
    title: q.title,
    date: q.date,
    url: atRiksdagen(q.id),
    text: q.text.join("\n"),
    answer: q.answer && {
      date: q.answer.date,
      by: personName(q.answer.by),
      text: q.answer.text.join("\n"),
      ...(q.answer.speeches ? { speechesInDebate: q.answer.speeches } : {}),
    },
  })),
})

export const weekView = (week: WeekKey, h: V1Home, origin: string) => ({
  week,
  from: h.from,
  to: h.to,
  url: `${origin}/vecka/${week}`,
  dataThrough: h.updated,
  counts: {
    decided: h.signal.decided,
    published: h.signal.published,
    votes: h.signal.votes,
    votesWonByFewerThanTen: h.signal.close,
  },
  nextDecisions: h.signal.next,
  items: h.items.map((i) => ({
    id: i.id,
    title: i.title,
    committee: i.committee,
    state: i.decided ? "decided" : i.scheduled ? "scheduled" : "published",
    date: i.scheduled ?? i.changed,
    result: i.line,
    url: casePage(origin, i.id),
  })),
})
