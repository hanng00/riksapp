/**
 * Riksdagen's open data API (data.riksdagen.se): URL builders and zod schemas
 * for the raw responses. Schemas list only the fields RiksApp reads, and absorb
 * the API's quirks (one item comes as an object, several as an array).
 */
import { z } from "zod"
import { decodeEntities } from "./rules.ts"

export const RIKSDAGEN_API = "https://data.riksdagen.se"

const q = encodeURIComponent

/** Upstream URLs, one per endpoint the app uses. All return JSON. */
export const upstream = {
  /** Every current MP (6 s, 6 MB): cache for a day. `sz` is ignored. */
  people: () => `${RIKSDAGEN_API}/personlista/?utformat=json`,
  person: (iid: string) =>
    `${RIKSDAGEN_API}/personlista/?iid=${q(iid)}&utformat=json`,
  /** Speech metadata for one MP. Ignores date, protocol and report filters. */
  speeches: (rm: string, iid: string) =>
    `${RIKSDAGEN_API}/anforandelista/?rm=${q(rm)}&iid=${q(iid)}&sz=2000&utformat=json`,
  /** One speech with full text. Never changes once published. */
  speech: (protocolId: string, nr: number) =>
    `${RIKSDAGEN_API}/anforande/${q(protocolId)}-${nr}/json`,
  /** One row per vote for one MP. */
  votes: (rm: string, iid: string) =>
    `${RIKSDAGEN_API}/voteringlista/?rm=${q(rm)}&iid=${q(iid)}&sz=10000&utformat=json`,
  /** A party's totals per vote, used for "broke with the party". */
  partyVotes: (rm: string, party: string) =>
    `${RIKSDAGEN_API}/voteringlista/?rm=${q(rm)}&parti=${q(party)}&gruppering=votering_id&sz=10000&utformat=json`,
  /** Every MP's vote on every point of one report, e.g. "SoU40". */
  reportVotes: (rm: string, beteckning: string) =>
    `${RIKSDAGEN_API}/voteringlista/?rm=${q(rm)}&bet=${q(beteckning)}&sz=10000&utformat=json`,
  /** Motions an MP signed. */
  motions: (rm: string, iid: string) =>
    `${RIKSDAGEN_API}/dokumentlista/?doktyp=mot&rm=${q(rm)}&iid=${q(iid)}&sz=500&utformat=json`,
  /** One document with its links: proposals, votes, activities, references. */
  status: (dokId: string) => `${RIKSDAGEN_API}/dokumentstatus/${q(dokId)}.json`,
  /** A document's full text. For a protocol, about 1 MB of escaped HTML. */
  text: (dokId: string) => `${RIKSDAGEN_API}/dokument/${q(dokId)}.text`,
  /** One page (200, the API's maximum) of a document type in a riksmöte, newest first. */
  documents: (doktyp: string, rm: string, page: number) =>
    `${RIKSDAGEN_API}/dokumentlista/?doktyp=${q(doktyp)}&rm=${q(rm)}&sz=200&p=${page}&sort=datum&sortorder=desc&utformat=json`,
  /** Documents of a type dated between two days, e.g. today's interpellations. */
  documentsBetween: (doktyp: string, from: string, tom: string) =>
    `${RIKSDAGEN_API}/dokumentlista/?doktyp=${q(doktyp)}&from=${from}&tom=${tom}&sz=200&utformat=json`,
  /** The newest speeches in the chamber, newest first, without text. */
  latestSpeeches: (rm: string) =>
    `${RIKSDAGEN_API}/anforandelista/?rm=${q(rm)}&sz=500&utformat=json`,
  /**
   * Every vote of a riksmöte, with its time, cheaply: Gotland's two MPs' rows.
   * Grouped vote lists carry no dates, and all 349 rows per vote are megabytes.
   */
  latestVotes: (rm: string) =>
    `${RIKSDAGEN_API}/voteringlista/?rm=${q(rm)}&valkrets=${q("Gotlands län")}&sz=10000&utformat=json`,
}

/** The riksmöte a date falls in: it starts in September. */
export function riksmoteFor(date: Date): string {
  const y = date.getUTCFullYear()
  const start = date.getUTCMonth() >= 8 ? y : y - 1
  return `${start}/${String((start + 1) % 100).padStart(2, "0")}`
}

/** How many earlier riksmöten the nightly run fills in when they're missing. */
export const BACKFILL_RIKSMOTEN = 2

/**
 * What the nightly run ingests: the current riksmöte, which changes every
 * day, and the earlier ones that aren't indexed yet, so a new database
 * fills itself without a manual backfill.
 */
export function riksmotenToRun(now: Date, indexed: string[]): string[] {
  const current = riksmoteFor(now)
  const start = Number(current.slice(0, 4))
  const earlier = Array.from({ length: BACKFILL_RIKSMOTEN }, (_, i) =>
    riksmoteFor(new Date(Date.UTC(start - 1 - i, 9, 1)))
  )
  return [current, ...earlier.filter((rm) => !indexed.includes(rm))]
}

// ---- raw response schemas ---------------------------------------------------

/** Riksdagen returns a single item as an object and several as an array. */
const many = <T extends z.ZodType>(item: T) =>
  z.preprocess(
    (x) => (x == null ? [] : Array.isArray(x) ? x : [x]),
    z.array(item)
  )

const RawVoteChoice = z.enum(["Ja", "Nej", "Avstår", "Frånvarande"])

export const RawPerson = z.object({
  intressent_id: z.string(),
  tilltalsnamn: z.string(),
  efternamn: z.string(),
  parti: z.string(),
  valkrets: z.string(),
  fodd_ar: z.string().nullish(),
  bild_url_80: z.string().nullish(),
  bild_url_192: z.string().nullish(),
  bild_url_max: z.string().nullish(),
  personuppdrag: z
    .object({
      uppdrag: many(
        z.object({
          organ_kod: z.string(),
          from: z.string(),
          tom: z.string().nullish(),
          typ: z.string(),
        })
      ),
    })
    .nullish(),
})
export type RawPerson = z.infer<typeof RawPerson>
export const PersonList = z.object({
  personlista: z.object({ person: many(RawPerson) }),
})

/** A speech, as in `anforande/{id}` and `anforandelista`. */
export const RawSpeech = z.object({
  dok_id: z.string(),
  dok_datum: z.string(),
  avsnittsrubrik: z.string(),
  kammaraktivitet: z.string().nullish(),
  anforande_nummer: z.coerce.number(),
  talare: z.string(),
  parti: z.string().nullish(),
  /** Missing for the chair (e.g. the ålderspresident) and the King. */
  intressent_id: z
    .string()
    .nullish()
    .transform((id) => id ?? ""),
  rel_dok_id: z.string().nullish(),
  replik: z.enum(["Y", "N"]),
  /** Missing in `anforandelista`, present for a single speech. */
  anforandetext: z.string().nullish(),
  protokoll_url_www: z.string().nullish(),
})
export type RawSpeech = z.infer<typeof RawSpeech>
export const SpeechList = z.object({
  anforandelista: z.object({ anforande: many(RawSpeech) }),
})
export const SpeechDoc = z.object({ anforande: RawSpeech })

export const RawMpVote = z.object({
  beteckning: z.string(),
  dok_id: z.string(),
  punkt: z.string(),
  votering_id: z.string(),
  rost: RawVoteChoice,
  systemdatum: z.string(),
})
export const MpVotes = z.object({
  voteringlista: z.object({ votering: many(RawMpVote) }),
})

const count = z.coerce.number().default(0)
export const PartyVotes = z.object({
  voteringlista: z.object({
    votering: many(
      z.object({
        votering_id: z.string(),
        Ja: count,
        Nej: count,
        Avstår: count,
        Frånvarande: count,
      })
    ),
  }),
})

export const RawReportVote = z.object({
  dok_id: z.string(),
  punkt: z.string(),
  parti: z.string(),
  rost: RawVoteChoice,
  /** "sakfrågan" (the matter itself) or "motivreservation"; only the first counts. */
  avser: z.string(),
})
export type RawReportVote = z.infer<typeof RawReportVote>
export const ReportVotes = z.object({
  voteringlista: z.object({ votering: many(RawReportVote) }),
})

/** Every speech of a riksmöte with text, one JSON file each. Rebuilt nightly. */
export const speechesZip = (rm: string) =>
  `${RIKSDAGEN_API}/dataset/anforande/anforande-${rm.replace("/", "")}.json.zip`

/** A file in `speechesZip`. */
export const SpeechFile = z.object({ anforande: RawSpeech })

/** "HD01SoU40" → "SoU40": a report's dok_id is a 4-character prefix + its designation. */
export const beteckningOf = (dokId: string) => dokId.slice(4)

export const RawMotion = z.object({
  dok_id: z.string(),
  titel: z.string(),
  datum: z.string(),
  subtyp: z.string().nullish(),
  dokintressent: z
    .object({
      intressent: many(
        z.object({ roll: z.string(), intressent_id: z.string() })
      ),
    })
    .nullish(),
})
export const DocumentList = z.object({
  dokumentlista: z.object({ dokument: many(RawMotion) }),
})

const str = z
  .string()
  .nullish()
  .transform((s) => s ?? "")
const people = z
  .object({
    intressent: many(
      z.object({
        intressent_id: str,
        namn: z.string(),
        partibet: str,
        roll: z.string(),
      })
    ),
  })
  .nullish()
  .transform((p) => p?.intressent ?? [])
export type RawPeople = z.output<typeof people>

/** A row of `dokumentlista`, as the search index reads it. */
export const RawListedDoc = z.object({
  dok_id: z.string(),
  rm: z.string(),
  doktyp: z.string(),
  titel: z.string(),
  undertitel: str,
  datum: z.string(),
  organ: str,
  beteckning: str,
  status: str,
  notisrubrik: str,
  summary: str,
  sokdata: z.object({ statusrad: str }).nullish(),
  dokintressent: people,
})
export type RawListedDoc = z.infer<typeof RawListedDoc>
export const ListedDocs = z.object({
  dokumentlista: z.object({
    "@sidor": z.coerce.number().default(1),
    dokument: many(RawListedDoc),
  }),
})

/** `dokumentstatus`: one document and everything Riksdagen links to it. */
const section = <T extends z.ZodType>(key: string, item: T) =>
  z
    .object({ [key]: many(item) })
    .nullish()
    .transform((x) => (x?.[key] ?? []) as z.output<T>[])

export const RawDocStatus = z.object({
  dokumentstatus: z.object({
    dokument: z.object({
      dok_id: z.string(),
      rm: z.string(),
      doktyp: z.string(),
      beteckning: z.string(),
      titel: z.string(),
      subtitel: str,
      datum: z.string(),
      organ: str,
      mottagare: str,
      status: str,
      html: str,
    }),
    dokutskottsforslag: section(
      "utskottsforslag",
      z.object({
        punkt: z.string(),
        rubrik: str,
        forslag: str,
        beslutstyp: str,
        motforslag_nummer: str,
        motforslag_partier: str,
        vinnare: str,
        votering_id: str,
        /** Riksdagen's HTML vote table, as JSON. Read by `partyTable()`. */
        votering_sammanfattning_html: z.unknown(),
      })
    ),
    dokmotforslag: section(
      "motforslag",
      z.object({
        nummer: z.string(),
        partier: str,
        typ: str,
        utskottsforslag_punkt: str,
      })
    ),
    dokaktivitet: section(
      "aktivitet",
      z.object({ kod: z.string(), namn: str, datum: z.string() })
    ),
    dokintressent: people,
    dokuppgift: section("uppgift", z.object({ kod: z.string(), text: str })),
    dokforslag: section(
      "forslag",
      z.object({ nummer: str, lydelse: str, kammaren: str })
    ),
    dokreferens: section(
      "referens",
      z.object({
        referenstyp: z.string(),
        ref_dok_id: str,
        ref_dok_typ: str,
        ref_dok_rm: str,
        ref_dok_bet: str,
        ref_dok_titel: str,
        ref_dok_subtitel: str,
      })
    ),
  }),
})
export type RawDocStatus = z.infer<typeof RawDocStatus>["dokumentstatus"]

/** A row of `latestVotes`. */
export const LatestVotes = z.object({
  voteringlista: z.object({
    votering: many(
      z.object({
        beteckning: z.string(),
        dok_id: z.string(),
        punkt: z.string(),
        votering_id: z.string(),
        systemdatum: z.string(),
      })
    ),
  }),
})

/**
 * `anforande/{id}/json` answers with XML for recent speeches despite the
 * path. The document is flat, so the first occurrence of each tag is enough.
 * Returns the same shape as the JSON variant for `SpeechDoc` to validate.
 */
export function speechDocFromXml(xml: string): unknown {
  const fields = Object.keys(RawSpeech.shape)
  const anforande: Record<string, string | null> = {}
  for (const f of fields) {
    const m = xml.match(new RegExp(`<${f}>([\\s\\S]*?)</${f}>`))
    anforande[f] = m?.[1] ? decodeEntities(m[1]) : null
  }
  return { anforande }
}

/** Parse a single-speech response, whichever format Riksdagen chose. */
export function parseSpeechDoc(body: string): z.infer<typeof SpeechDoc> {
  const text = body.replace(/^\uFEFF/, "").trimStart()
  return SpeechDoc.parse(
    text.startsWith("<") ? speechDocFromXml(text) : JSON.parse(text)
  )
}
