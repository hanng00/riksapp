/**
 * Riksdagen's JSON, as zod schemas. The bulk dataset files and the live API
 * share these shapes: a `dokumentstatus` is the same in both.
 */
import { z } from "zod"

/** Riksdagen returns a single item as an object and several as an array. */
export const many = <T extends z.ZodType>(item: T) =>
  z.preprocess(
    (x) => (x == null ? [] : Array.isArray(x) ? x : [x]),
    z.array(item)
  )


export const str = z
  .string()
  .nullish()
  .transform((s) => s ?? "")
export const people = z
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

/** `dokumentstatus`: one document and everything Riksdagen links to it. */
export const section = <T extends z.ZodType>(key: string, item: T) =>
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

