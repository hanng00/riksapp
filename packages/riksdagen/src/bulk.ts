/**
 * Riksdagen's bulk datasets: the catalog that lists them, and the files
 * inside each zip, mapped to model rows. One zip entry is one document,
 * one vote or one member.
 */
import { z } from "zod"
import {
  htmlParagraphs,
  VoteChoice,
  voteringId,
  type DocumentRows,
  type PersonRow,
  type RostRow,
  type VoteringRow,
} from "@workspace/domain"
import { many, RawDocStatus, str } from "./json.ts"

export const DATA_HOST = "https://data.riksdagen.se"

// ---- the catalog -------------------------------------------------------------

/** One file in Riksdagen's dataset catalog. */
export type CatalogEntry = {
  /** "votering", "dokument", "person", "anforande" */
  dataset: string
  /** "votering-202425.json.zip", "bet-2022-2025.json.zip" */
  file: string
  /** "2024/25" for yearly files, "2022-2025" or "2026-" for periods */
  rm: string
  /** When Riksdagen last rebuilt it: "2026-12-09 16:41:43" */
  updated: string
  url: string
  bytes: number
}

const tag = (block: string, name: string) =>
  block.match(new RegExp(`<${name}>([^<]*)</${name}>`))?.[1] ?? ""

/** `dataset.xml` → its JSON zips. Plain regex: Workers have no XML parser. */
export function parseCatalog(xml: string): CatalogEntry[] {
  const out: CatalogEntry[] = []
  for (const [block] of xml.matchAll(/<dataset>[\s\S]*?<\/dataset>/g)) {
    if (tag(block, "format") !== "json") continue
    out.push({
      dataset: tag(block, "namn"),
      file: tag(block, "filnamn"),
      rm: tag(block, "rm"),
      updated: tag(block, "uppdaterad"),
      url: DATA_HOST + tag(block, "url"),
      bytes: Number(tag(block, "storlek")) || 0,
    })
  }
  return out
}

/** The first riksmöte the model holds: 2022/23. */
export const MODEL_FROM = 2022

/** Document series the model holds, by their file names' prefix. */
export const DOCUMENT_SERIES = ["bet", "prop", "mot", "ip", "Skriftliga frågor"]

/** The first year of an entry: "2024/25" → 2024, "2022-2025" → 2022. */
const startYear = (rm: string) => Number(rm.slice(0, 4))

/**
 * The files the model is built from, for riksmöten starting in `from` or
 * later: the document series above, the votes, and the members.
 * A document file spans an election period, so it is kept when the period
 * reaches `from`.
 */
export function modelFiles(catalog: CatalogEntry[], from: number) {
  return catalog.filter((e) => {
    if (e.dataset === "person") return true
    if (e.dataset === "votering") return startYear(e.rm) >= from
    if (e.dataset !== "dokument") return false
    const series = e.file.slice(0, e.file.lastIndexOf(`-${e.rm}`))
    const last = Number(e.rm.split("-")[1]) // "2026-" → 0: still running
    return DOCUMENT_SERIES.includes(series) && (!last || last >= from)
  })
}

/** Whether Riksdagen rebuilt `e` since the build the model holds (or holds none). */
export const rebuilt = (e: CatalogEntry, loaded: Map<string, string>) =>
  loaded.get(e.file) !== e.updated

/** A file Riksdagen rebuilt that the model has not caught up with. */
export type Behind = { file: string; riksdagen: string; ours: string | null }

/**
 * The catalog's files that Riksdagen rebuilt more than `graceHours` ago and
 * that the model still holds an older build of (or none). The nightly load
 * should have picked them up, so any of them means it stalled.
 * Catalog times are Stockholm's; an hour or two off does not matter here.
 */
export function behind(
  catalog: CatalogEntry[],
  loaded: Map<string, string>,
  now: Date,
  graceHours: number
): Behind[] {
  const cutoff = now.getTime() - graceHours * 3600_000
  return catalog
    .filter(
      (e) =>
        rebuilt(e, loaded) &&
        Date.parse(e.updated.replace(" ", "T") + "Z") < cutoff
    )
    .map((e) => ({
      file: e.file,
      riksdagen: e.updated,
      ours: loaded.get(e.file) ?? null,
    }))
}

// ---- documents ---------------------------------------------------------------

/** Plain text of the short documents a DM shows: questions and answers. */
const TEXT_KINDS = new Set(["fr", "frs", "ip"])

const day = (datetime: string) => datetime.slice(0, 10)

/** A `dokumentstatus` → its rows. */
export function documentRows(raw: RawDocStatus): DocumentRows {
  const d = raw.dokument
  const dok_id = d.dok_id
  return {
    dokument: {
      dok_id,
      rm: d.rm,
      doktyp: d.doktyp,
      beteckning: d.beteckning,
      organ: d.organ,
      titel: d.titel,
      subtitel: d.subtitel,
      mottagare: d.mottagare,
      datum: day(d.datum),
      status: d.status,
      text: TEXT_KINDS.has(d.doktyp) ? htmlParagraphs(d.html).join("\n") : null,
    },
    aktivitet: raw.dokaktivitet.map((a, ordning) => ({
      dok_id,
      ordning,
      kod: a.kod,
      namn: a.namn,
      datum: day(a.datum),
    })),
    uppgift: raw.dokuppgift.map((u) => ({ dok_id, kod: u.kod, text: u.text })),
    intressent: raw.dokintressent.map((p, ordning) => ({
      dok_id,
      ordning,
      roll: p.roll,
      intressent_id: p.intressent_id,
      namn: p.namn,
      partibet: p.partibet.toUpperCase(),
    })),
    referens: raw.dokreferens.map((r, ordning) => ({ dok_id, ordning, ...r })),
    forslag: raw.dokforslag.map((f) => ({
      dok_id,
      nummer: f.nummer,
      lydelse: f.lydelse,
    })),
    utskottsforslag: raw.dokutskottsforslag.map((p) => ({
      dok_id,
      punkt: p.punkt,
      rubrik: p.rubrik,
      forslag: p.forslag,
      beslutstyp: p.beslutstyp,
      motforslag_nummer: p.motforslag_nummer,
      motforslag_partier: p.motforslag_partier,
      votering_id: voteringId(p.votering_id),
      vinnare: p.vinnare,
    })),
    motforslag: raw.dokmotforslag.map((m) => ({
      dok_id,
      nummer: m.nummer,
      typ: m.typ,
      partier: m.partier,
      punkt: m.utskottsforslag_punkt,
    })),
  }
}

/** A file in a document zip. */
export const DocumentFile = z.object({
  dokumentstatus: RawDocStatus.shape.dokumentstatus,
})

// ---- votes -------------------------------------------------------------------

/** A file in a votes zip: every member's vote in one vote. */
export const VoteFile = z.object({
  dokvotering: z.object({
    votering: many(
      z.object({
        votering_id: z.string(),
        rm: z.string(),
        beteckning: z.string(),
        punkt: z.string(),
        avser: str,
        datum: z.string().nullable(),
        intressent_id: z.string(),
        namn: str,
        parti: str,
        valkrets: str,
        rost: VoteChoice,
      })
    ),
  }),
})

/** A votes file → the vote, and every member's vote in it. */
export function voteRows(file: z.infer<typeof VoteFile>): {
  votering: VoteringRow
  rost: RostRow[]
} | null {
  const rows = file.dokvotering.votering
  const first = rows[0]
  if (!first) return null
  return {
    votering: {
      votering_id: voteringId(first.votering_id)!,
      rm: first.rm,
      beteckning: first.beteckning,
      punkt: first.punkt,
      avser: first.avser,
      datum: first.datum && day(first.datum),
    },
    rost: rows.map((r) => ({
      votering_id: voteringId(r.votering_id)!,
      intressent_id: r.intressent_id,
      namn: r.namn,
      parti: (r.parti || "-").toUpperCase(),
      valkrets: r.valkrets,
      rost: r.rost,
    })),
  }
}

// ---- members -----------------------------------------------------------------

/** A file in the members zip. */
export const PersonFile = z.object({
  person: z.object({
    intressent_id: z.string(),
    tilltalsnamn: str,
    efternamn: str,
    parti: str,
    valkrets: str,
    status: str,
    fodd_ar: str,
    kon: str,
  }),
})

export const personRow = (file: z.infer<typeof PersonFile>): PersonRow => ({
  ...file.person,
  parti: file.person.parti.toUpperCase(),
})
