/**
 * The nightly ingest, as a Workflow so each layer is a retried, observable
 * step. Per riksmöte:
 *
 *   bronze  Riksdagen's speech zip, copied as-is        raw/anforande-202526.json.zip
 *   silver  one row per speech, gzipped NDJSON          silver/speeches/rm=202526/HD0910.ndjson.gz
 *   gold    one JSON file per debate, as the app reads  debates/202526/{chatId}.json
 *           and a summary of them all for chat lists    debates/202526/index.json
 *           and which debates each document had        debates/202526/by-doc.json
 *   index   reports, propositions, interpellations and written questions,
 *           searchable, in D1 (see SEARCH_SCHEMA)
 *
 * Riksdagen rebuilds each year's zip as speeches arrive, so a run rewrites
 * the whole year. Writes are idempotent; a run takes about 10 s per year.
 */
import {
  WorkflowEntrypoint,
  type WorkflowEvent,
  type WorkflowStep,
} from "cloudflare:workers"
import {
  chatHeader,
  debateIndexKey,
  debatesByDoc,
  debatesByDocKey,
  INDEXED_KINDS,
  ListedDocs,
  SEARCH_SCHEMA,
  toIndexRow,
  UPSERT_SQL,
  upsertParams,
  upstream,
  debateKey,
  riksmotenToRun,
  Riksmote,
  rawZipKey,
  silverSpeechesKey,
  SpeechFile,
  speechesZip,
  speakerName,
  speechParagraphs,
  summarize,
  toDebates,
  type DebateSummary,
  type RawSpeech,
} from "@workspace/shared"
import { unzipFiles } from "./unzip.ts"

export type IngestParams = {
  /**
   * Riksmöten to ingest, e.g. ["2023/24", "2024/25"]. Default: the current
   * one and the earlier ones not yet indexed (see riksmotenToRun).
   */
  rms?: string[]
  /** Rebuild silver and gold even if the zip hasn't changed (after a code change). */
  force?: boolean
}

/** A row in the silver speeches table. */
export type SpeechRow = {
  protocol: string
  nr: number
  date: string
  debate_id: string
  debate: string
  activity: string
  speaker_id: string
  speaker: string
  party: string
  reply: boolean
  report: string
  text: string
}

function toRow(s: RawSpeech): SpeechRow {
  const header = chatHeader(s)
  return {
    protocol: s.dok_id,
    nr: s.anforande_nummer,
    date: header.date,
    debate_id: header.id,
    debate: header.title,
    activity: header.sub,
    speaker_id: s.intressent_id,
    speaker: speakerName(s.talare),
    party: (s.parti ?? "").toUpperCase(),
    reply: s.replik === "Y",
    report: header.bet ?? "",
    text: speechParagraphs(s.anforandetext).paras.join("\n\n"),
  }
}

const gzip = (text: string) =>
  new Response(
    new Blob([text]).stream().pipeThrough(new CompressionStream("gzip"))
  ).arrayBuffer()

const json = { httpMetadata: { contentType: "application/json" } }

/** The dashboard and the cf CLI send params as a JSON string; bindings send an object. */
const paramsOf = (payload: IngestParams | string | undefined): IngestParams =>
  typeof payload === "string" ? JSON.parse(payload) : (payload ?? {})

export class Ingest extends WorkflowEntrypoint<Env, IngestParams | string> {
  async run(event: WorkflowEvent<IngestParams | string>, step: WorkflowStep) {
    const params = paramsOf(event.payload)
    const rms = (
      params.rms?.length
        ? params.rms
        : await step.do("riksmöten to run", async () =>
            riksmotenToRun(new Date(), await this.indexed())
          )
    ).map((rm) => Riksmote.parse(rm))
    const results = []
    for (const rm of rms)
      results.push({
        ...(await this.ingest(rm, !!params.force, step)),
        indexed: await this.index(rm, step),
      })
    return results
  }

  private async ingest(rm: string, force: boolean, step: WorkflowStep) {
    const bronze = await step.do(`${rm} bronze: copy zip to R2`, async () => {
      const key = rawZipKey(rm)
      const res = await fetch(speechesZip(rm))
      if (!res.ok || !res.body) throw new Error(`zip ${rm}: ${res.status}`)
      const size = Number(res.headers.get("content-length"))
      if ((await this.env.DATA.head(key))?.size === size) {
        await res.body.cancel()
        return { key, size, changed: false }
      }
      await this.env.DATA.put(key, res.body)
      return { key, size, changed: true }
    })
    // by-doc.json is the newest gold file: a year built before it existed
    // is rebuilt once, even if its zip hasn't changed.
    const hasByDoc = await step.do(`${rm} gold: has by-doc.json`, async () =>
      Boolean(await this.env.DATA.head(debatesByDocKey(rm)))
    )
    if (!bronze.changed && !force && hasByDoc) return { rm, bronze }

    const built = await step.do(`${rm} silver + gold`, async () => {
      const zip = await this.env.DATA.get(bronze.key)
      if (!zip) throw new Error(`missing ${bronze.key}`)
      const text = new TextDecoder()
      const counts = { speeches: 0, protocols: 0, debates: 0 }
      let protocol = ""
      let speeches: RawSpeech[] = []
      const index: DebateSummary[] = []
      const byDoc: { id: string; bet?: string }[] = []

      // Files are sorted by name, so one protocol's speeches come together:
      // only one protocol (a day in the chamber) is held in memory.
      const flush = async () => {
        if (!speeches.length) return
        const rows = speeches.map((s) => JSON.stringify(toRow(s))).join("\n")
        await this.env.DATA.put(
          silverSpeechesKey(rm, protocol),
          await gzip(rows)
        )
        for (const d of toDebates(speeches)) {
          await this.env.DATA.put(debateKey(rm, d.id), JSON.stringify(d), json)
          index.push(summarize(d))
          byDoc.push({ id: d.id, bet: d.bet })
          counts.debates++
        }
        counts.protocols++
        speeches = []
      }

      for await (const [name, bytes] of unzipFiles(zip.body)) {
        if (!name.endsWith(".json")) continue
        const file = JSON.parse(text.decode(bytes).replace(/^﻿/, ""))
        const next = name.split("-")[0]!
        if (next !== protocol) {
          await flush()
          protocol = next
        }
        speeches.push(SpeechFile.parse(file).anforande)
        counts.speeches++
      }
      await flush()
      await this.env.DATA.put(debateIndexKey(rm), JSON.stringify(index), json)
      await this.env.DATA.put(
        debatesByDocKey(rm),
        JSON.stringify(debatesByDoc(byDoc)),
        json
      )
      return counts
    })
    return { rm, bronze, ...built }
  }

  /** The riksmöten in the search index; none before the first run. */
  private async indexed(): Promise<string[]> {
    try {
      const { results } = await this.env.SEARCH.prepare(
        "SELECT DISTINCT rm FROM docs"
      ).all<{ rm: string }>()
      return results.map((r) => r.rm)
    } catch {
      return []
    }
  }

  /**
   * Every report, proposition, interpellation and written question of the
   * year into the search index, one step per document type. Riksdagen's
   * lists give 200 rows a page; a year is about 15 pages. Rows are upserted,
   * so a document that changes (gets answered, gets decided) is updated.
   */
  private async index(rm: string, step: WorkflowStep) {
    await step.do(`${rm} index: schema`, () =>
      this.env.SEARCH.batch(
        SEARCH_SCHEMA.map((sql) => this.env.SEARCH.prepare(sql))
      ).then(() => true)
    )
    const counts: Record<string, number> = {}
    for (const kind of INDEXED_KINDS)
      counts[kind] = await step.do(`${rm} index: ${kind}`, async () => {
        const upsert = this.env.SEARCH.prepare(UPSERT_SQL)
        let rows = 0
        for (let page = 1, pages = 1; page <= pages; page++) {
          const res = await fetch(upstream.documents(kind, rm, page))
          if (!res.ok) throw new Error(`${kind} ${rm} p${page}: ${res.status}`)
          const list = ListedDocs.parse(
            JSON.parse((await res.text()).replace(/^\uFEFF/, ""))
          ).dokumentlista
          pages = list["@sidor"]
          const docs = list.dokument.filter((d) => d.doktyp === kind)
          if (docs.length)
            await this.env.SEARCH.batch(
              docs.map((d) => upsert.bind(...upsertParams(toIndexRow(d))))
            )
          rows += docs.length
        }
        return rows
      })
    return counts
  }
}
