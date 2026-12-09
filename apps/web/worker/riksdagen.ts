/**
 * Typed access to the Riksdagen endpoints the app uses. Routes call these and
 * never build URLs or pick cache lifetimes themselves.
 */
import {
  DocumentList,
  LatestVotes,
  ListedDocs,
  RawDocStatus,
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
import {
  TTL,
  UpstreamError,
  fetchJson,
  fetchText,
  type Background,
} from "./upstream.ts"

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

    /** A document with its links, or null if Riksdagen has no such document. */
    status: (dokId: string): Promise<RawDocStatus | null> =>
      fetchJson(upstream.status(dokId), RawDocStatus, TTL.hour, ctx)
        .then((d) => d.dokumentstatus)
        .catch((e) => {
          if (e instanceof UpstreamError && e.status !== 404) throw e
          return null
        }),

    /** A protocol's text. Final once the protocol is published. */
    text: (dokId: string) => fetchText(upstream.text(dokId), TTL.day, ctx),

    documentsBetween: async (doktyp: string, from: string, tom: string) =>
      (
        await fetchJson(
          upstream.documentsBetween(doktyp, from, tom),
          ListedDocs,
          TTL.minutes,
          ctx
        )
      ).dokumentlista.dokument,

    latestSpeeches: async (rm: string) =>
      (
        await fetchJson(
          upstream.latestSpeeches(rm),
          SpeechList,
          TTL.minutes,
          ctx
        )
      ).anforandelista.anforande,

    latestVotes: async (rm: string) =>
      (await fetchJson(upstream.latestVotes(rm), LatestVotes, TTL.minutes, ctx))
        .voteringlista.votering,
  }
}

export type Riksdagen = ReturnType<typeof riksdagen>
