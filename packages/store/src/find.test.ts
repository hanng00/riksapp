import assert from "node:assert/strict"
import { test } from "node:test"
import {
  findBills,
  findMotions,
  findQuestions,
  findReports,
  questionsSince,
} from "./find.ts"
import { migrate } from "./migrate.ts"
import { memoryDatabase } from "./sqlite.test-helper.ts"
import { trendReads } from "./trends.ts"

/** Rows as a night's load leaves them, with only the columns the reads use. */
async function store() {
  const db = memoryDatabase()
  await migrate(db)
  const add = (table: string, row: Record<string, string | number | null>) => {
    // Columns a row leaves out, and that must hold something, hold "".
    const cols = db.raw.prepare(`PRAGMA table_info(${table})`).all() as {
      name: string
      notnull: number
    }[]
    const full = Object.fromEntries(
      cols
        .filter((c) => c.name in row || c.notnull)
        .map((c) => [c.name, row[c.name] ?? (c.name in row ? null : "")])
    )
    const keys = Object.keys(full)
    db.raw
      .prepare(
        `INSERT INTO ${table} (${keys.join(", ")}) VALUES (${keys.map(() => "?").join(", ")})`
      )
      .run(...Object.values(full))
  }
  const doc = (
    id: string,
    kind: string,
    title: string,
    date: string,
    done: string | null = null
  ) => add("docs", { id, kind, title, date, done, rm: "2026/27" })
  const motion = (dok_id: string, titel: string) =>
    add("dokument", {
      dok_id,
      titel,
      doktyp: "mot",
      subtitel: "av Ada Ek (S)",
      datum: "2026-10-01",
    })
  const handles = (report: string, ref: string) =>
    add("dok_referens", {
      dok_id: report,
      ordning: Number(ref.slice(-1)),
      referenstyp: "behandlar",
      ref_dok_id: ref,
    })
  const event = (dok_id: string, kod: string, datum: string) =>
    add("dok_aktivitet", { dok_id, ordning: 0, kod, datum })
  return { db, doc, motion, handles, event }
}
const words = (w: string, fts: string | null = null) => ({ words: [w], fts })
const ids = (rows: { id: string }[]) => rows.map((r) => r.id).sort()

test("findMotions: words in the title; decided only once the report is", async () => {
  const { db, doc, motion, handles, event } = await store()
  motion("M1", "Ökad beredskap i vården")
  motion("M2", "Civil beredskap")
  motion("M3", "Beredskap som drogs tillbaka")
  event("M3", "UTG", "2026-10-05")
  motion("M4", "Skola")
  doc("B1", "bet", "Försvar", "2026-11-01", "2026-12-01")
  doc("B2", "bet", "Vård", "2026-11-01", "2027-02-01")
  handles("B1", "M2")
  handles("B2", "M1")
  const found = await findMotions(db, ["beredskap"], "2026-12-30")
  assert.deepEqual(Object.fromEntries(found.map((m) => [m.id, m.report])), {
    M1: null,
    M2: "B1",
  })
  // SQLite's LIKE does not fold Ö.
  assert.deepEqual(ids(await findMotions(db, ["ökad"], "2026-12-30")), ["M1"])
})

test("findMotions: a word of two letters stands on its own", async () => {
  const { db, motion } = await store()
  motion("M1", "AI i skolan")
  motion("M2", "Nationell AI-strategi")
  motion("M3", "Detaljhandeln")
  assert.deepEqual(ids(await findMotions(db, ["AI"], "2026-12-30")), [
    "M1",
    "M2",
  ])
})

test("findBills: those not decided on, once each", async () => {
  const { db, doc, handles } = await store()
  doc("P1", "prop", "Vindkraft till havs", "2026-10-01")
  doc("P2", "prop", "Vindkraft på land", "2026-10-01")
  doc("P3", "prop", "Vindkraft i fjällen", "2026-10-01")
  doc("B1", "bet", "Energi", "2026-11-01", "2026-12-01")
  doc("B2", "bet", "Energi igen", "2026-11-01", "2027-02-01")
  handles("B1", "P1")
  handles("B2", "P2")
  const q = words("vindkraft", '"vindkraft"')
  assert.deepEqual(ids(await findBills(db, q, "2026-12-30")), ["P2", "P3"])
  assert.deepEqual(ids(await findReports(db, words("energi", '"energi"'))), [
    "B1",
    "B2",
  ])
})

test("questions: when an answer is due, and none that were withdrawn", async () => {
  const { db, doc, event } = await store()
  doc("Q1", "fr", "Fjärrvärme i Motala", "2026-12-15")
  event("Q1", "BESV", "2027-01-19")
  doc("Q2", "ip", "Fjärrvärme", "2026-12-16")
  event("Q2", "ÅTE", "2026-12-20")
  doc("Q3", "fr", "Fjärrvärme förr", "2025-01-01", "2025-01-10")
  const found = await findQuestions(db, words("fjärrvärme", '"fjärrvärme"'))
  assert.deepEqual(
    found.map((q) => [q.id, q.due, q.answered]),
    [
      ["Q1", "2027-01-19", null],
      ["Q3", null, "2025-01-10"],
    ]
  )
  assert.deepEqual(ids(await questionsSince(db, "2026-12-01")), ["Q1"])
})

test("trendReads: motions on the member's own initiative, by title", async () => {
  const { db, motion } = await store()
  motion("M1", "Vargjakt")
  motion("M2", "med anledning av prop. 2026/27:1 Vargjakt")
  motion("M3", "Motionen utgår")
  const titles = await trendReads(db).motionTitles()
  // SQLite's rows have no prototype; the copies do.
  assert.deepEqual(
    titles.map((t) => ({ ...t })),
    [{ title: "Vargjakt", date: "2026-10-01" }]
  )
})
