/**
 * The model: Riksdagen's bulk zips → raw copies in R2 → rows in D1.
 *
 * The nightly `Ingest` run asks Riksdagen's dataset catalog which zips
 * changed since we last loaded them, and starts one `LoadFile` Workflow per
 * zip, a few at a time. A backfill is just a night when many zips count as
 * changed: a zip D1 has never seen.
 */
import {
  WorkflowEntrypoint,
  type WorkflowEvent,
  type WorkflowStep,
} from "cloudflare:workers"
import { searchRow, voteFacts } from "@workspace/domain"
import {
  DATA_HOST,
  DocumentFile,
  documentRows,
  modelFiles,
  parseCatalog,
  PersonFile,
  personRow,
  VoteFile,
  voteRows,
  type CatalogEntry,
} from "@workspace/riksdagen"
import {
  batchPatiently,
  loadedFiles,
  writeDocument,
  writePerson,
  writeSourceFile,
  writeVote,
  type Statement,
  rawKey,
  rawPrefix,
  staleCopies,
} from "@workspace/store"
import { unzipFiles } from "./unzip.ts"

/** The first riksmöte the model holds: 2022/23. */
export const MODEL_FROM = 2022

/**
 * How many zips load at once. D1 runs one query at a time and answers
 * "overloaded" when writers pile up, so two: one writes while one downloads.
 */
const CONCURRENCY = 2

/**
 * Zip entries per step: a failed step retries only its own chunk. A vote
 * writes ~350 member rows, a document a handful, so votes go in small chunks.
 */
const CHUNK: Record<string, number> = { votering: 50 }
const DEFAULT_CHUNK = 250

/** Statements per D1 batch: one transaction, small enough not to hog D1. */
const BATCH = 200

/** D1 can answer "overloaded" under a big load; back off and try again. */
const D1_RETRIES = {
  retries: { limit: 8, delay: "10 seconds", backoff: "exponential" },
} as const

/** Which of the model's zips Riksdagen rebuilt since we last loaded them. */
export async function changedFiles(
  db: D1Database,
  force: boolean
): Promise<CatalogEntry[]> {
  const res = await fetch(`${DATA_HOST}/dataset/katalog/dataset.xml`)
  if (!res.ok) throw new Error(`dataset.xml: ${res.status}`)
  const wanted = modelFiles(parseCatalog(await res.text()), MODEL_FROM)
  const loaded = await loadedFiles(db)
  return wanted.filter((e) => force || loaded.get(e.file) !== e.updated)
}

type Finished = { file: string; status: string; error?: string }

const DONE = new Set(["complete", "errored", "terminated"])

/**
 * Load every changed zip, CONCURRENCY at a time, each in its own `LoadFile`
 * instance so a failure retries alone. Returns how each one ended.
 */
export async function loadChanged(
  ctx: ExecutionContext,
  runId: string,
  files: CatalogEntry[],
  step: WorkflowStep
): Promise<Finished[]> {
  const queue = [...files]
  const running = new Map<string, string>() // instance id → file
  const finished: Finished[] = []
  for (let round = 0; queue.length || running.size; round++) {
    while (running.size < CONCURRENCY && queue.length) {
      const file = queue.shift()!
      const id = `${runId}-${file.file}`.replace(/[^\w-]/g, "-").slice(0, 100)
      await step.do(`start ${file.file}`, async () => {
        try {
          await ctx.exports.LoadFile.create({ id, params: file })
        } catch (e) {
          // A retried step: the instance exists from the first attempt.
          if (!String(e).includes("already exists")) throw e
        }
      })
      running.set(id, file.file)
    }
    await step.sleep(`wait ${round}`, "30 seconds")
    const statuses = await step.do(`check ${round}`, async () =>
      Promise.all(
        [...running.keys()].map(async (id) => {
          const s = await (await ctx.exports.LoadFile.get(id)).status()
          return { id, status: s.status as string, error: s.error?.message }
        })
      )
    )
    for (const s of statuses)
      if (DONE.has(s.status)) {
        finished.push({ file: running.get(s.id)!, status: s.status, error: s.error })
        running.delete(s.id)
      }
  }
  return finished
}

/** One zip, from Riksdagen to D1. */
export class LoadFile extends WorkflowEntrypoint<Env, CatalogEntry> {
  async run(event: WorkflowEvent<CatalogEntry>, step: WorkflowStep) {
    const file = event.payload
    const key = rawKey(file)

    await step.do("raw: copy zip to R2", async () => {
      if (await this.env.DATA.head(key)) return
      const res = await fetch(file.url)
      if (!res.ok || !res.body) throw new Error(`${file.file}: ${res.status}`)
      await this.env.DATA.put(key, res.body)
    })

    // One step per chunk of entries, so a retry resumes where it failed.
    const loaded = { rows: 0, rejected: [] as string[] }
    const chunk = CHUNK[file.dataset] ?? DEFAULT_CHUNK
    for (let from = 0, more = true; more; from += chunk) {
      const part = await step.do(
        `model: entries ${from}–${from + chunk - 1}`,
        D1_RETRIES,
        async () => {
          const zip = await this.env.DATA.get(key)
          if (!zip) throw new Error(`missing ${key}`)
          return this.load(file.dataset, zip.body, from, from + chunk)
        }
      )
      loaded.rows += part.rows
      loaded.rejected.push(...part.rejected)
      more = part.more
    }

    await step.do("record", () =>
      this.env.DB.batch(
        writeSourceFile(this.env.DB, {
          file: file.file,
          dataset: file.dataset,
          rm: file.rm,
          updated: file.updated,
          raw_key: key,
          rows: loaded.rows,
          rejected: loaded.rejected,
          loaded_at: new Date().toISOString(),
        }) as D1PreparedStatement[]
      ).then(() => true)
    )

    // Only after the load is recorded: a failed load keeps its older copies.
    await step.do("raw: drop old copies", async () => {
      const listed = await this.env.DATA.list({ prefix: rawPrefix(file) })
      const stale = staleCopies(listed.objects.map((o) => o.key))
      if (stale.length) await this.env.DATA.delete(stale)
      return stale.length
    })
    return { file: file.file, ...loaded }
  }

  /**
   * Entries `from` to `to` of the zip → rows → D1, a batch at a time. An
   * entry that isn't valid JSON, or doesn't match its schema, is skipped and
   * named in `rejected`: Riksdagen's zips hold a few broken files. Every
   * write replaces, so a retried chunk is safe.
   */
  private async load(
    dataset: string,
    body: ReadableStream<Uint8Array>,
    from: number,
    to: number
  ) {
    const db = this.env.DB
    const text = new TextDecoder()
    let pending: Statement[] = []
    let rows = 0
    const rejected: string[] = []
    const flush = async () => {
      if (pending.length) await batchPatiently(db, pending)
      pending = []
    }
    const entries = unzipFiles(body, from, to)
    let next
    while (!(next = await entries.next()).done) {
      const [name, bytes] = next.value
      if (!name.endsWith(".json")) continue
      const statements = this.statements(dataset, text.decode(bytes))
      if (!statements) {
        rejected.push(name)
        continue
      }
      pending.push(...statements)
      rows++
      if (pending.length >= BATCH) await flush()
    }
    await flush()
    return { rows, rejected, more: next.value }
  }

  /** One zip entry → its statements; null if it can't be read. */
  private statements(dataset: string, json: string): Statement[] | null {
    const db = this.env.DB
    let data: unknown
    try {
      data = JSON.parse(json.replace(/^﻿/, ""))
    } catch {
      return null
    }
    if (dataset === "dokument") {
      const file = DocumentFile.safeParse(data)
      if (!file.success) return null
      const doc = documentRows(file.data.dokumentstatus)
      return writeDocument(db, doc, searchRow(doc))
    }
    if (dataset === "votering") {
      const file = VoteFile.safeParse(data)
      const vote = file.success ? voteRows(file.data) : null
      return vote ? writeVote(db, { ...vote, ...voteFacts(vote.rost) }) : null
    }
    if (dataset === "person") {
      const file = PersonFile.safeParse(data)
      return file.success ? writePerson(db, personRow(file.data)) : null
    }
    return null
  }
}
