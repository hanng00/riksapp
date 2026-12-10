import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"
import {
  documentRows,
  DocumentFile,
  modelFiles,
  parseCatalog,
  PersonFile,
  personRow,
  VoteFile,
  voteRows,
} from "./bulk.ts"

const fixture = (name: string) =>
  readFileSync(new URL(`./fixtures/${name}`, import.meta.url), "utf8").replace(
    /^\uFEFF/,
    ""
  )
const json = (name: string) => JSON.parse(fixture(name))

test("parseCatalog reads the JSON zips and skips other formats", () => {
  const catalog = parseCatalog(fixture("dataset-excerpt.xml"))
  const votes = catalog.find((e) => e.file === "votering-202425.json.zip")
  assert.ok(votes)
  assert.equal(votes.dataset, "votering")
  assert.equal(votes.rm, "2024/25")
  assert.match(votes.updated, /^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d$/)
  assert.equal(
    votes.url,
    "https://data.riksdagen.se/dataset/votering/votering-202425.json.zip"
  )
  assert.ok(votes.bytes > 0)
  assert.ok(catalog.every((e) => e.file.endsWith(".json.zip")))
})

test("modelFiles keeps our series from the chosen year, and the members", () => {
  const files = modelFiles(parseCatalog(fixture("dataset-excerpt.xml")), 2022)
    .map((e) => e.file)
    .sort()
  assert.deepEqual(files, [
    "Skriftliga frågor-2026-.json.zip",
    "bet-2022-2025.json.zip",
    "bet-2026-.json.zip",
    // Motions, so a case shows each party's motion from the model.
    "mot-2026-.json.zip",
    "person.json.zip",
    "votering-202425.json.zip",
    "votering-202627.json.zip",
  ])
})

test("documentRows maps a betänkande from the bulk zip", () => {
  const rows = documentRows(
    DocumentFile.parse(json("bet-hc01sou24.json")).dokumentstatus
  )
  assert.equal(rows.dokument.dok_id, "HC01SoU24")
  assert.equal(rows.dokument.doktyp, "bet")
  assert.equal(rows.dokument.datum.length, 10)
  assert.equal(rows.dokument.text, null, "long documents keep no text")
  assert.equal(rows.utskottsforslag.length, 3)
  assert.ok(rows.utskottsforslag.every((p) => p.dok_id === "HC01SoU24"))
  // Reports spell vote ids in lower case; vote files in upper case.
  assert.equal(rows.utskottsforslag[0]!.votering_id, "E56351C7-1C1C-41CC-92D0-BA7B7FDA4AAE")
  assert.ok(rows.referens.some((r) => r.referenstyp === "behandlar"))
  assert.ok(rows.uppgift.some((u) => u.kod === "notis"))
  assert.ok(rows.motforslag.some((m) => m.typ === "reservation"))
})

test("documentRows keeps a question's text and its answer link", () => {
  const rows = documentRows(
    DocumentFile.parse(json("fr-HA111.json")).dokumentstatus
  )
  assert.equal(rows.dokument.doktyp, "fr")
  assert.ok(rows.dokument.text && rows.dokument.text.length > 100)
  assert.deepEqual(
    rows.referens.map((r) => [r.referenstyp, r.ref_dok_id]),
    [["frågesvar", "HA121"]]
  )
  assert.equal(
    rows.aktivitet.find((a) => a.namn === "Besvarad")?.datum,
    "2022-10-26"
  )
})

test("voteRows keeps every member's vote and their party that day", () => {
  const vote = voteRows(VoteFile.parse(json("votering-HC01AU10-1.json")))
  assert.ok(vote)
  assert.equal(vote.votering.beteckning, "AU10")
  assert.equal(vote.votering.punkt, "1")
  assert.equal(vote.votering.datum, "2025-05-14")
  assert.equal(vote.rost.length, 349)
  assert.ok(vote.rost.every((r) => r.votering_id === vote.votering.votering_id))
  assert.ok(vote.rost.every((r) => r.parti === r.parti.toUpperCase()))
})

test("voteRows keeps a vote Riksdagen has not dated yet", () => {
  // The newest votes in a riksmöte's zip can come without a date.
  const file = json("votering-HC01AU10-1.json") as {
    dokvotering: { votering: { datum: string | null }[] }
  }
  for (const r of file.dokvotering.votering) r.datum = null
  const vote = voteRows(VoteFile.parse(file))
  assert.equal(vote?.votering.datum, null)
})

test("personRow keeps the member's current party", () => {
  const p = personRow(PersonFile.parse(json("person-A-Eriksson.json")))
  assert.equal(p.intressent_id, "0391973624515")
  assert.equal(p.parti, "C")
  assert.equal(p.tilltalsnamn, "Erik")
})
