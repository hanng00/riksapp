/**
 * Raw Riksdagen records → RiksApp domain objects. Pure functions, so the
 * Worker routes stay thin and the rules are testable without the network.
 */
import {
  agreementRows,
  voteMargin,
  ALL_SCOPE,
  contestedVotes,
  type DeviationRow,
  type PartyLineRow,
  type PartyVoteRow,
  type RostRow,
  type VoteFactRow,
} from "@workspace/domain"
import type { RawPerson, RawReportVote, RawSpeech } from "./riksdagen.ts"
import {
  chatId,
  speakerName,
  speechParagraphs,
  threadReplies,
} from "./rules.ts"
import type {
  Account,
  Chat,
  ChatKind,
  Debate,
  DebateSummary,
  DebateVote,
  Message,
  PartyAgreement,
  Speaker,
  VoteDetail,
} from "./schemas.ts"
import { committeeName } from "./rules.ts"

export const chatKind = (
  kammaraktivitet: string | null | undefined
): ChatKind => (kammaraktivitet === "interpellationsdebatt" ? "dm" : "group")

/** Speeches of one debate, in any order → threaded messages. */
export function toMessages(speeches: RawSpeech[]): Message[] {
  const sorted = [...speeches].sort(
    (a, b) => a.anforande_nummer - b.anforande_nummer
  )
  const threads = threadReplies(
    sorted.map((s) => ({
      nr: s.anforande_nummer,
      from: s.intressent_id,
      replik: s.replik === "Y",
    }))
  )
  return sorted.map((s) => ({
    nr: s.anforande_nummer,
    from: s.intressent_id,
    name: speakerName(s.talare),
    party: (s.parti ?? "").toUpperCase(),
    replik: s.replik === "Y",
    replyTo: threads.get(s.anforande_nummer) ?? null,
    ...speechParagraphs(s.anforandetext),
    url: s.protokoll_url_www ?? undefined,
  }))
}

/** The chat header fields, taken from any speech in the debate. */
export function chatHeader(
  s: RawSpeech
): Pick<Chat, "id" | "kind" | "sub" | "title" | "date" | "bet"> {
  return {
    id: chatId(s.dok_id, s.avsnittsrubrik),
    kind: chatKind(s.kammaraktivitet),
    sub: s.kammaraktivitet ?? "",
    title: s.avsnittsrubrik.trim(),
    date: s.dok_datum.slice(0, 10),
    bet: s.rel_dok_id?.split(",")[0]?.trim() || undefined,
  }
}

/** A person record → account. With `rm`, groups are the bodies they sat in that year. */
export function toAccount(p: RawPerson, rm?: string): Account {
  const from = rm ? `${rm.slice(0, 4)}-09-01` : undefined
  const to = rm ? `${Number(rm.slice(0, 4)) + 1}-09-01` : undefined
  const groups = from
    ? [
        ...new Set(
          (p.personuppdrag?.uppdrag ?? [])
            .filter(
              (u) =>
                u.typ === "uppdrag" &&
                u.organ_kod !== "kam" &&
                u.organ_kod !== p.parti &&
                u.from.slice(0, 10) < to! &&
                (u.tom ?? "9999").slice(0, 10) >= from
            )
            .map((u) => u.organ_kod)
        ),
      ].sort()
    : []
  return {
    id: p.intressent_id,
    name: `${p.tilltalsnamn} ${p.efternamn}`,
    party: p.parti,
    valkrets: p.valkrets,
    born: p.fodd_ar ?? undefined,
    photo: p.bild_url_192 ? `/api/photo/${p.intressent_id}/192` : undefined,
    groups,
  }
}

/** Every MP's vote on a report → totals per point, overall and per party. */
export function chamberVotes(rows: RawReportVote[]): DebateVote[] {
  const points = new Map<string, DebateVote>()
  for (const r of rows) {
    if (r.avser !== "sakfrågan") continue
    let point = points.get(r.punkt)
    if (!point)
      points.set(r.punkt, (point = { punkt: r.punkt, totals: {}, byParty: {} }))
    point.totals[r.rost] = (point.totals[r.rost] ?? 0) + 1
    const party = (point.byParty[r.parti] ??= {})
    party[r.rost] = (party[r.rost] ?? 0) + 1
  }
  return [...points.values()].sort((a, b) => Number(a.punkt) - Number(b.punkt))
}

/** All speeches of one riksmöte → whole debates, keyed by `chatId()`. */
export function toDebates(speeches: RawSpeech[]): Debate[] {
  const groups = Map.groupBy(
    speeches.filter((s) => s.kammaraktivitet),
    (s) => chatId(s.dok_id, s.avsnittsrubrik)
  )
  return [...groups.values()].map((group) => ({
    ...chatHeader(group[0]!),
    messages: toMessages(group),
  }))
}

const PREVIEW = 140

/** A debate → the bit a chat list shows: faces and the last words. */
export function summarize(d: Debate): DebateSummary {
  const speakers = new Map<string, Speaker>()
  for (const m of d.messages)
    if (!speakers.has(m.from))
      speakers.set(m.from, { id: m.from, name: m.name, party: m.party })
  const last = d.messages.at(-1)!
  const text = last.paras.join(" ")
  return {
    id: d.id,
    speakers: [...speakers.values()].slice(0, 6),
    messages: d.messages.length,
    last: {
      from: last.from,
      name: last.name,
      text: text.length > PREVIEW ? text.slice(0, PREVIEW) : text,
    },
  }
}

/** Debates → which debates each document was debated in (see `debatesByDocKey`). */
export function debatesByDoc(
  debates: Pick<Debate, "id" | "bet">[]
): Record<string, string[]> {
  const out: Record<string, string[]> = {}
  for (const d of debates) if (d.bet) (out[d.bet] ??= []).push(d.id)
  return out
}

/** One vote's facts and members, as the store reads them → "Se röster". */
export function toVoteDetail(v: {
  fact: VoteFactRow
  parties: PartyVoteRow[]
  members: Pick<RostRow, "intressent_id" | "namn" | "parti" | "rost">[]
  deviations: DeviationRow[]
}): VoteDetail {
  const deviated = new Set(v.deviations.map((d) => d.intressent_id))
  const broke = new Set(v.deviations.map((d) => d.parti))
  const { votering_id, margin, absentCouldChange, ...totals } = v.fact
  return {
    id: votering_id,
    totals,
    margin,
    absentCouldChange: v.parties.length
      ? voteMargin(totals, v.parties).absentCouldChange
      : absentCouldChange,
    parties: [...v.parties]
      .sort((a, b) => Number(broke.has(b.parti)) - Number(broke.has(a.parti)))
      .map((p) => ({
        party: p.parti,
        line: p.line,
        members: v.members
          .filter((m) => m.parti === p.parti)
          .map((m) => ({
            id: m.intressent_id,
            name: m.namn,
            vote: m.rost,
            deviated: deviated.has(m.intressent_id),
          }))
          .sort((a, b) => Number(b.deviated) - Number(a.deviated)),
      })),
  }
}

/** Every party's line in every vote → the agreement view's pairs and scopes. */
export function toPartyAgreement(lines: PartyLineRow[]): PartyAgreement {
  const votes = contestedVotes(lines)
  const scopes = Object.entries(votes)
    .map(([id, n]) => ({
      id,
      name: id === ALL_SCOPE ? "Alla utskott" : committeeName(id),
      votes: n,
    }))
    .sort((a, b) =>
      a.id === ALL_SCOPE ? -1 : b.id === ALL_SCOPE ? 1 : b.votes - a.votes
    )
  return { scopes, pairs: agreementRows(lines) }
}
