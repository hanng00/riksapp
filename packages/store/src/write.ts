/**
 * Writes: domain rows → SQL statements. A source file is loaded as many
 * small batches; every statement is an upsert or a delete-then-insert of a
 * parent's children, so loading the same file twice changes nothing.
 */
import type {
  DeviationRow,
  DocumentRows,
  IndexRow,
  PartyVoteRow,
  PersonRow,
  RostRow,
  VoteFactRow,
  VoteringRow,
} from "@workspace/domain"
import type { Database, Statement } from "./db.ts"

/** D1 takes at most 100 bound parameters per statement. */
const MAX_PARAMS = 100

type Row = Record<string, unknown>

/** INSERT OR REPLACE of many rows, as few statements as the limit allows. */
function insert(
  db: Database,
  table: string,
  columns: readonly string[],
  rows: Row[]
): Statement[] {
  const per = Math.max(1, Math.floor(MAX_PARAMS / columns.length))
  const out: Statement[] = []
  for (let i = 0; i < rows.length; i += per) {
    const chunk = rows.slice(i, i + per)
    const values = chunk
      .map(() => `(${columns.map(() => "?").join(", ")})`)
      .join(", ")
    out.push(
      db
        .prepare(
          `INSERT OR REPLACE INTO ${table} (${columns.join(", ")}) VALUES ${values}`
        )
        .bind(...chunk.flatMap((r) => columns.map((c) => r[c] ?? null)))
    )
  }
  return out
}

const deleteWhere = (db: Database, table: string, key: string, id: string) =>
  db.prepare(`DELETE FROM ${table} WHERE ${key} = ?`).bind(id)

export const cols = {
  dokument: ["dok_id", "rm", "doktyp", "beteckning", "organ", "titel", "subtitel", "mottagare", "datum", "status", "text"],
  dok_aktivitet: ["dok_id", "ordning", "kod", "namn", "datum"],
  dok_uppgift: ["dok_id", "kod", "text"],
  dok_intressent: ["dok_id", "ordning", "roll", "intressent_id", "namn", "partibet"],
  dok_referens: ["dok_id", "ordning", "referenstyp", "ref_dok_id", "ref_dok_typ", "ref_dok_rm", "ref_dok_bet", "ref_dok_titel", "ref_dok_subtitel"],
  dok_forslag: ["dok_id", "nummer", "lydelse"],
  utskottsforslag: ["dok_id", "punkt", "rubrik", "forslag", "beslutstyp", "motforslag_nummer", "motforslag_partier", "votering_id", "vinnare"],
  motforslag: ["dok_id", "nummer", "typ", "partier", "punkt"],
  votering: ["votering_id", "rm", "beteckning", "punkt", "avser", "datum"],
  rost: ["votering_id", "intressent_id", "namn", "parti", "valkrets", "rost"],
  person: ["intressent_id", "tilltalsnamn", "efternamn", "parti", "valkrets", "status", "fodd_ar", "kon"],
  vote_fact: ["votering_id", "ja", "nej", "avstar", "franvarande", "margin", "absent_could_change"],
  party_vote: ["votering_id", "parti", "ja", "nej", "avstar", "franvarande", "line"],
  deviation: ["votering_id", "intressent_id", "parti", "rost", "line"],
  docs: ["id", "rm", "kind", "title", "preview", "summary", "people", "date", "done", "from_id", "from_name", "to_id", "to_name"],
} as const

/** A document's children, keyed by table: replaced whole on every load. */
export const CHILDREN = [
  ["dok_aktivitet", "aktivitet"],
  ["dok_uppgift", "uppgift"],
  ["dok_intressent", "intressent"],
  ["dok_referens", "referens"],
  ["dok_forslag", "forslag"],
  ["utskottsforslag", "utskottsforslag"],
  ["motforslag", "motforslag"],
] as const

/** One document and its children, and its search row if it has one. */
export function writeDocument(
  db: Database,
  doc: DocumentRows,
  search: IndexRow | null
): Statement[] {
  const id = doc.dokument.dok_id
  // `docs` is upserted, not replaced, so the FTS triggers see an update.
  const searchStatements = search
    ? [
        db
          .prepare(
            `INSERT INTO docs (${cols.docs.join(", ")}) VALUES (${cols.docs.map(() => "?").join(", ")})
             ON CONFLICT (id) DO UPDATE SET ${cols.docs
               .slice(1)
               .map((c) => `${c} = excluded.${c}`)
               .join(", ")}`
          )
          .bind(...cols.docs.map((c) => search[c]))
      ]
    : []
  return [
    ...insert(db, "dokument", cols.dokument, [doc.dokument]),
    ...CHILDREN.flatMap(([table, key]) => [
      deleteWhere(db, table, "dok_id", id),
      ...insert(db, table, cols[table], doc[key] as Row[]),
    ]),
    ...searchStatements,
  ]
}

const counts = (r: VoteFactRow | PartyVoteRow) => ({
  ja: r.Ja,
  nej: r.Nej,
  avstar: r.Avstår,
  franvarande: r.Frånvarande,
})

/** One vote, every member's vote in it, and the facts it gives. */
export function writeVote(
  db: Database,
  vote: {
    votering: VoteringRow
    rost: RostRow[]
    fact: VoteFactRow
    parties: PartyVoteRow[]
    deviations: DeviationRow[]
  }
): Statement[] {
  const id = vote.votering.votering_id
  return [
    ...insert(db, "votering", cols.votering, [vote.votering]),
    deleteWhere(db, "rost", "votering_id", id),
    ...insert(db, "rost", cols.rost, vote.rost),
    ...insert(db, "vote_fact", cols.vote_fact, [
      {
        votering_id: id,
        ...counts(vote.fact),
        margin: vote.fact.margin,
        absent_could_change: vote.fact.absentCouldChange ? 1 : 0,
      },
    ]),
    deleteWhere(db, "party_vote", "votering_id", id),
    ...insert(
      db,
      "party_vote",
      cols.party_vote,
      vote.parties.map((p) => ({ ...p, ...counts(p) }))
    ),
    deleteWhere(db, "deviation", "votering_id", id),
    ...insert(db, "deviation", cols.deviation, vote.deviations),
  ]
}

export const writePerson = (db: Database, p: PersonRow): Statement[] =>
  insert(db, "person", cols.person, [p])

/** What a source file held when it was loaded. */
export type SourceFileRow = {
  file: string
  dataset: string
  rm: string
  updated: string
  raw_key: string
  rows: number
  rejected: string[]
  loaded_at: string
}

export const writeSourceFile = (db: Database, f: SourceFileRow): Statement[] =>
  insert(db, "source_file", ["file", "dataset", "rm", "updated", "raw_key", "rows", "rejected", "loaded_at"], [
    { ...f, rejected: JSON.stringify(f.rejected) },
  ])

/**
 * Send statements in batches. Each batch is one transaction and one query
 * towards a Worker's limit; 500 statements keeps a batch well under D1's
 * 30-second limit.
 */
export async function runBatched(
  db: Database,
  statements: Statement[],
  size = 500
): Promise<void> {
  for (let i = 0; i < statements.length; i += size)
    await db.batch(statements.slice(i, i + size))
}
