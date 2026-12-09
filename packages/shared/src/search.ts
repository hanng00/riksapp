/**
 * The search index: one D1 table of documents (reports, propositions,
 * interpellations, written questions) with an FTS5 trigram index over it.
 * apps/pipeline fills it nightly; apps/web reads lists and searches from it.
 *
 * Trigram, not words: Swedish glues words together, and a search for
 * "försäljning" has to find "gårdsförsäljning".
 */
import type { RawListedDoc, RawSpeech } from "./riksdagen.ts"
import { htmlParagraphs, splitRole } from "./cases.ts"
import type { DocKind, FeedItem, Story, Today } from "./schemas.ts"

/** The D1 database's name: both Workers bind it as SEARCH. */
export const SEARCH_DB = "riksapp-search"

/** Document types the index holds, and the pipeline fetches nightly. */
export const INDEXED_KINDS: DocKind[] = ["bet", "prop", "ip", "fr"]

/** Idempotent: the pipeline runs it before each index run. */
export const SEARCH_SCHEMA = [
  `CREATE TABLE IF NOT EXISTS docs (
    id TEXT PRIMARY KEY, rm TEXT NOT NULL, kind TEXT NOT NULL,
    title TEXT NOT NULL, preview TEXT NOT NULL, summary TEXT NOT NULL,
    people TEXT NOT NULL, date TEXT NOT NULL, done TEXT,
    from_id TEXT, from_name TEXT, to_id TEXT, to_name TEXT)`,
  `CREATE INDEX IF NOT EXISTS docs_kind_date ON docs (kind, date)`,
  `CREATE INDEX IF NOT EXISTS docs_pair ON docs (from_id, to_id)`,
  `CREATE VIRTUAL TABLE IF NOT EXISTS docs_fts USING fts5(
    title, preview, summary, people, content='docs', tokenize='trigram')`,
  `CREATE TRIGGER IF NOT EXISTS docs_ai AFTER INSERT ON docs BEGIN
    INSERT INTO docs_fts (rowid, title, preview, summary, people)
    VALUES (new.rowid, new.title, new.preview, new.summary, new.people); END`,
  `CREATE TRIGGER IF NOT EXISTS docs_ad AFTER DELETE ON docs BEGIN
    INSERT INTO docs_fts (docs_fts, rowid, title, preview, summary, people)
    VALUES ('delete', old.rowid, old.title, old.preview, old.summary, old.people); END`,
  `CREATE TRIGGER IF NOT EXISTS docs_au AFTER UPDATE ON docs BEGIN
    INSERT INTO docs_fts (docs_fts, rowid, title, preview, summary, people)
    VALUES ('delete', old.rowid, old.title, old.preview, old.summary, old.people);
    INSERT INTO docs_fts (rowid, title, preview, summary, people)
    VALUES (new.rowid, new.title, new.preview, new.summary, new.people); END`,
]

/** A row of `docs`. */
export type IndexRow = {
  id: string
  rm: string
  kind: DocKind
  title: string
  preview: string
  summary: string
  people: string
  date: string
  done: string | null
  from_id: string | null
  from_name: string | null
  to_id: string | null
  to_name: string | null
}

const COLUMNS = [
  "id",
  "rm",
  "kind",
  "title",
  "preview",
  "summary",
  "people",
  "date",
  "done",
  "from_id",
  "from_name",
  "to_id",
  "to_name",
] as const satisfies readonly (keyof IndexRow)[]

/** Insert or update one row; the triggers keep the FTS index in step. */
export const UPSERT_SQL = `INSERT INTO docs (${COLUMNS.join(", ")})
  VALUES (${COLUMNS.map(() => "?").join(", ")})
  ON CONFLICT (id) DO UPDATE SET ${COLUMNS.slice(1)
    .map((c) => `${c} = excluded.${c}`)
    .join(", ")}`

export const upsertParams = (r: IndexRow) => COLUMNS.map((c) => r[c])

/** `<dt>Beslut</dt> <dd>2025-04-23</dd>` → { Beslut: "2025-04-23" } */
export function statusFields(statusrad: string): Record<string, string> {
  const out: Record<string, string> = {}
  for (const m of statusrad.matchAll(/<dt>([^<]+)<\/dt>\s*<dd>([^<]*)<\/dd>/g))
    out[m[1]!.trim()] = m[2]!.trim()
  return out
}

const PREVIEW = 200
const cut = (s: string, n = PREVIEW) =>
  s.length > n ? `${s.slice(0, n - 1)}…` : s
const named = (name: string, party: string) =>
  party ? `${name} (${party})` : name

/** A `dokumentlista` row → a row of the index. */
export function toIndexRow(d: RawListedDoc): IndexRow {
  const kind = d.doktyp as DocKind
  const status = statusFields(d.sokdata?.statusrad ?? "")
  const base = {
    id: d.dok_id,
    rm: d.rm,
    kind,
    title: d.titel,
    date: d.datum.slice(0, 10),
    from_id: null,
    from_name: null,
    to_id: null,
    to_name: null,
  }
  if (kind === "bet") {
    const summary = htmlParagraphs(d.summary).join(" ")
    return {
      ...base,
      preview: d.notisrubrik.replace(/\s*\([^)]*\)\s*$/, "") || d.titel,
      summary,
      people: "",
      done: status["Beslut"] ?? null,
    }
  }
  if (kind === "prop")
    return {
      ...base,
      preview: d.titel,
      summary: "",
      people: "Regeringen",
      done: null,
      from_name: "Regeringen",
    }

  // A question or interpellation: who asked whom, and the question's words.
  const asker = d.dokintressent.find((p) => p.roll === "undertecknare")
  const minister =
    d.dokintressent.find((p) => p.roll === "besvaradav") ??
    d.dokintressent.find((p) => p.roll === "stalldtill")
  const text = d.summary
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l && !/^(Fråga|Interpellation) \d|^(av|till) /.test(l))
    .join(" ")
  const askerName = asker ? named(asker.namn, asker.partibet) : d.undertitel
  const ministerName = minister
    ? named(splitRole(minister.namn).name, minister.partibet)
    : null
  return {
    ...base,
    preview: cut(text) || d.titel,
    summary: text,
    people: [askerName, ministerName].filter(Boolean).join(" "),
    done: d.status === "Besvarad" ? (status["Svarsdatum"] ?? null) : null,
    from_id: asker?.intressent_id || null,
    from_name: askerName,
    to_id: minister?.intressent_id || null,
    to_name: ministerName,
  }
}

/** A row of the index → a row of the home list. */
export const toFeedItem = (r: IndexRow & { snippet?: string }): FeedItem => ({
  id: r.id,
  kind: r.kind,
  title: r.title,
  preview: r.preview,
  date: r.date,
  done: r.done,
  from: r.from_name,
  to: r.to_name,
  ...(r.snippet ? { snippet: r.snippet } : {}),
})

/**
 * What the user typed → an FTS5 query: every word must match, as a literal.
 * Trigrams need three characters, so shorter words are dropped; null if
 * nothing is left to search for.
 */
export function ftsQuery(input: string): string | null {
  const words = input
    .normalize("NFC")
    .split(/[^\p{L}\p{N}]+/u)
    .filter((w) => [...w].length >= 3)
  return words.length ? words.map((w) => `"${w}"`).join(" ") : null
}

/** Questions to the same minister from the same MP are one DM: keep the newest of each. */
export function latestPerPair(rows: IndexRow[]): IndexRow[] {
  const seen = new Set<string>()
  return rows.filter((r) => {
    const key = `${r.from_id ?? r.id}→${r.to_id ?? ""}`
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
}

/** When something last happened: decided or answered, else filed. */
export const activity = (
  r: { date: string; done: string | null },
  today: string
) => (r.done && r.done <= today ? r.done : r.date)

// ---- "Idag i Riksdagen" ----------------------------------------------------

/** A report's dok_id: 4 characters, then the committee and number, e.g. HC01SoU24. */
export const isReportId = (dokId: string) =>
  /^[A-Z0-9]{4}\p{Lu}\p{L}*\d+$/u.test(dokId)

export type StoryInputs = {
  /** The day the stories are about, YYYY-MM-DD. */
  date: string
  /** Votes held that day, one per report, with the report's result. */
  votes: {
    dokId: string
    time: string
    title: string
    vote: NonNullable<Story["vote"]>
  }[]
  /** That day's speeches, without text. */
  speeches: Pick<
    RawSpeech,
    "avsnittsrubrik" | "rel_dok_id" | "kammaraktivitet"
  >[]
  /** Documents filed that day, by type. */
  filed: Record<
    "ip" | "fr" | "prop",
    { dok_id: string; titel: string; undertitel: string }[]
  >
}

/** The day in the chamber as story bubbles: votes, the biggest debate, what was filed. */
export function toStories({
  date,
  votes,
  speeches,
  filed,
}: StoryInputs): Today {
  const stories: Story[] = votes.map((v) => ({
    kind: "vote",
    label: "Omröstning",
    title: v.title,
    detail: v.time,
    count: 1,
    link: { to: "case", id: v.dokId },
    vote: v.vote,
  }))

  const debates = Map.groupBy(speeches, (s) => s.avsnittsrubrik)
  const biggest = [...debates.values()].sort((a, b) => b.length - a.length)[0]
  if (biggest) {
    const s = biggest[0]!
    const rel = s.rel_dok_id?.split(",")[0]?.trim() ?? ""
    const dm = s.kammaraktivitet === "interpellationsdebatt"
    stories.push({
      kind: "debate",
      label: "Debatt",
      title: s.avsnittsrubrik,
      detail: `${biggest.length} anföranden`,
      count: biggest.length,
      link:
        rel && (dm || isReportId(rel))
          ? { to: dm ? "dm" : "case", id: rel }
          : null,
      vote: null,
    })
  }

  const filedStory = (
    kind: "ip" | "fr" | "prop",
    one: string,
    many: string
  ) => {
    const docs = filed[kind]
    if (!docs.length) return
    const first = docs[0]!
    stories.push({
      kind,
      label: docs.length === 1 ? one : many,
      title: first.titel,
      detail:
        kind === "prop"
          ? docs.length === 1
            ? "Ny från regeringen"
            : `${docs.length} nya från regeringen`
          : `${docs.length} ${docs.length === 1 ? "ny" : "nya"}, bl.a. från ${first.undertitel}`,
      count: docs.length,
      link: kind === "prop" ? null : { to: "dm", id: first.dok_id },
      vote: null,
    })
  }
  filedStory("ip", "Interpellation", "Interpellationer")
  filedStory("prop", "Proposition", "Propositioner")
  filedStory("fr", "Skriftlig fråga", "Skriftliga frågor")
  return { date, stories }
}
