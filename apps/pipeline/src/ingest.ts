/**
 * The nightly ingest, as a Workflow so each layer is a retried, observable
 * step. Per riksmöte:
 *
 *   bronze  Riksdagen's speech zip, copied as-is        raw/anforande-202526.json.zip
 *   silver  one row per speech, gzipped NDJSON          silver/speeches/rm=202526/HD0910.ndjson.gz
 *   gold    one JSON file per debate, as the app reads  debates/202526/{chatId}.json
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
  debateKey,
  riksmoteFor,
  Riksmote,
  rawZipKey,
  silverSpeechesKey,
  SpeechFile,
  speechesZip,
  speakerName,
  speechParagraphs,
  toDebates,
  type RawSpeech,
} from "@workspace/shared"
import { unzipFiles } from "./unzip.ts"

export type IngestParams = {
  /** Riksmöten to ingest, e.g. ["2023/24", "2024/25"]. Default: the current one. */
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

export class Ingest extends WorkflowEntrypoint<Env, IngestParams> {
  async run(event: WorkflowEvent<IngestParams>, step: WorkflowStep) {
    const rms = (
      event.payload.rms?.length ? event.payload.rms : [riksmoteFor(new Date())]
    ).map((rm) => Riksmote.parse(rm))
    const results = []
    for (const rm of rms)
      results.push(await this.ingest(rm, !!event.payload.force, step))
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
    if (!bronze.changed && !force) return { rm, bronze }

    const built = await step.do(`${rm} silver + gold`, async () => {
      const zip = await this.env.DATA.get(bronze.key)
      if (!zip) throw new Error(`missing ${bronze.key}`)
      const text = new TextDecoder()
      const counts = { speeches: 0, protocols: 0, debates: 0 }
      let protocol = ""
      let speeches: RawSpeech[] = []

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
      return counts
    })
    return { rm, bronze, ...built }
  }
}
