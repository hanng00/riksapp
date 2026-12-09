/**
 * Typed access to the Riksdagen endpoints the app uses. Routes call these and
 * never build URLs or pick cache lifetimes themselves.
 */
import {
  DocumentList,
  MpVotes,
  PartyVotes,
  parseSpeechDoc,
  PersonList,
  ReportVotes,
  SpeechList,
  upstream,
  type RawPerson,
  type RawSpeech,
} from "@workspace/shared"
import { TTL, fetchJson, fetchText, type Background } from "./upstream.ts"

export function riksdagen(ctx: Background) {
  return {
    people: async () =>
      (await fetchJson(upstream.people(), PersonList, TTL.day, ctx)).personlista
        .person,

    person: async (iid: string): Promise<RawPerson | undefined> =>
      (await fetchJson(upstream.person(iid), PersonList, TTL.day, ctx))
        .personlista.person[0],

    /** Speech metadata only: no text. The list repeats some rows; dedupe. */
    speechesBy: async (rm: string, iid: string) => {
      const list = (
        await fetchJson(upstream.speeches(rm, iid), SpeechList, TTL.hour, ctx)
      ).anforandelista.anforande
      return [
        ...new Map(
          list.map((s) => [`${s.dok_id}-${s.anforande_nummer}`, s])
        ).values(),
      ]
    },

    /** One speech with text, or null if it doesn't exist. */
    speech: (protocolId: string, nr: number): Promise<RawSpeech | null> =>
      fetchText(upstream.speech(protocolId, nr), TTL.forever, ctx)
        .then((body) => parseSpeechDoc(body).anforande)
        .catch(() => null),

    votesBy: async (rm: string, iid: string) =>
      (await fetchJson(upstream.votes(rm, iid), MpVotes, TTL.hour, ctx))
        .voteringlista.votering,

    partyVotes: async (rm: string, party: string) =>
      (
        await fetchJson(
          upstream.partyVotes(rm, party),
          PartyVotes,
          TTL.hour,
          ctx
        )
      ).voteringlista.votering,

    /** Every MP's vote on one report. Final once the votes are held. */
    reportVotes: async (rm: string, beteckning: string) =>
      (
        await fetchJson(
          upstream.reportVotes(rm, beteckning),
          ReportVotes,
          TTL.day,
          ctx
        )
      ).voteringlista.votering,

    motionsBy: async (rm: string, iid: string) =>
      (await fetchJson(upstream.motions(rm, iid), DocumentList, TTL.hour, ctx))
        .dokumentlista.dokument,
  }
}

export type Riksdagen = ReturnType<typeof riksdagen>
