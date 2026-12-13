/**
 * The nightly ingest, as a Workflow so each layer is a retried, observable
 * step. Per riksmöte:
 *
 *   bronze  Riksdagen's speech zip, copied as-is        raw/anforande-202526.json.zip
 *   silver  one row per speech, gzipped NDJSON          silver/speeches/rm=202526/HD0910.ndjson.gz
 *   gold    one JSON file per debate, as the app reads  debates/202526/{chatId}.json
 *           and a summary of them all for chat lists    debates/202526/index.json
 *           and which debates each document had        debates/202526/by-doc.json
 *
 * Before the speeches, the run loads the model: Riksdagen's bulk zips of
 * documents, votes and members into D1 (see model.ts).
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
  buildTrends,
  trendKey,
  trendsIndexKey,
  type DebateSummary,
  type RawSpeech,
} from "@workspace/shared"
import { migrate, partyDocTotals, trendRows } from "@workspace/store"
import { changedFiles, loadChanged } from "./model.ts"
import { unzipFiles } from "./unzip.ts"

export type IngestParams = {
  /**
   * Riksmöten to ingest, e.g. ["2023/24", "2024/25"]. Default: the current
   * one and the earlier ones whose debates aren't built yet (see riksmotenToRun).
   */
  rms?: string[]
  /** Rebuild silver and gold, and reload the model, even if nothing changed. */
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
    const force = !!params.force

    await step.do("model: migrate D1", () => migrate(this.env.DB))
    const files = await step.do("model: which zips changed", () =>
      changedFiles(this.env.DB, force)
    )
    const model = await loadChanged(this.ctx, event.instanceId, files, step)

    const rms = (
      params.rms?.length
        ? params.rms
        : await step.do("riksmöten to run", async () =>
            riksmotenToRun(new Date(), await this.built())
          )
    ).map((rm) => Riksmote.parse(rm))
    const debates = []
    for (const rm of rms) debates.push(await this.ingest(rm, force, step))
    // Last, on what the night loaded: Trender, so the app reads it whole.
    const trends = await step.do("gold: trends", () => this.trends())
    return { model, debates, trends }
  }

  /** Every trend, worked out once and stored for the app to serve. */
  private async trends() {
    const db = this.env.DB
    const { overview, details } = await buildTrends(
      (t) => trendRows(db, t),
      await partyDocTotals(db),
      new Date().toISOString().slice(0, 7)
    )
    const json = { httpMetadata: { contentType: "application/json" } }
    await Promise.all([
      this.env.DATA.put(trendsIndexKey, JSON.stringify(overview), json),
      ...[...details].map(([id, d]) =>
        this.env.DATA.put(trendKey(id), JSON.stringify(d), json)
      ),
    ])
    return { terms: details.size, built: overview.built }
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

  /** The riksmöten whose debates are built: those with a by-doc.json. */
  private async built(): Promise<string[]> {
    const candidates = riksmotenToRun(new Date(), [])
    const built = await Promise.all(
      candidates.map(async (rm) =>
        (await this.env.DATA.head(debatesByDocKey(rm))) ? rm : null
      )
    )
    return built.filter((rm) => rm !== null)
  }
}
