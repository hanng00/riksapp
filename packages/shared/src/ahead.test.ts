import { test } from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { documentRows } from "@workspace/riksdagen"
import {
  Ahead,
  aheadLine,
  governmentDoc,
  mainContent,
  stepsAhead,
  toAhead,
} from "./ahead.ts"
import { RawDocStatus } from "./riksdagen.ts"

// Real records from data.riksdagen.se, read on 28 December 2026: a skrivelse
// no committee has yet (HE0324), and one in committee (HD03274, in JuU7).
const fixture = (name: string) =>
  readFileSync(new URL(`./fixtures/${name}`, import.meta.url), "utf8")
const status = (id: string) =>
  documentRows(
    RawDocStatus.parse(JSON.parse(fixture(`${id}.json`))).dokumentstatus
  )
const TODAY = "2026-12-29"

test("a skrivelse is told from a proposition, with its signers in order", () => {
  const d = governmentDoc(status("HE0324"))
  assert.equal(d.ref, "Skr. 2026/27:24")
  assert.equal(d.kind, "skr")
  assert.equal(d.committee, "Justitieutskottet")
  assert.deepEqual(
    d.signers.map((s) => `${s.name} (${s.party})`),
    ["Elisabeth Thand Ringqvist (C)", "Gunnar Strömmer (M)"]
  )
  assert.equal(governmentDoc(status("HC0386")).ref, "Prop. 2024/25:86")
})

test("the document's own summary, without page numbers or contents", () => {
  const paras = mainContent(fixture("HE0324-excerpt.html"))
  assert.equal(paras.length, 1)
  assert.match(paras[0]!, /^I skrivelsen redogör regeringen för/)
  assert.match(paras[0]!, /Säkerhetspolisens verksamhet\.$/)
  assert.deepEqual(mainContent("<p>Något annat</p>"), [])
})

test("steps before a committee has it: only the first is done", () => {
  const steps = stepsAhead(status("HE0324"), null, TODAY)
  assert.deepEqual(
    steps.map((s) => [s.label, s.date, s.state]),
    [
      ["Inlämnad till riksdagen", "2026-12-22", "now"],
      ["Till Justitieutskottet", "2027-01-13", "next"],
      ["Utskottets förslag", null, "next"],
      ["Debatt", null, "next"],
      ["Beslut", null, "next"],
    ]
  )
})

test("steps in committee take the report's planned days", () => {
  const steps = stepsAhead(status("HD03274"), status("HE01JuU7"), TODAY)
  assert.deepEqual(
    steps.map((s) => [s.label, s.date, s.state]),
    [
      ["Inlämnad till riksdagen", "2026-06-23", "done"],
      ["Utskottet arbetar", "2026-11-19", "now"],
      ["Utskottets förslag", "2027-01-14", "next"],
      ["Debatt", "2027-01-20", "next"],
      ["Beslut", "2027-01-20", "next"],
    ]
  )
})

test("the line says only what the dates say", () => {
  const input = { html: null, today: TODAY }
  const early = toAhead({ doc: status("HE0324"), report: null, ...input })!
  Ahead.parse(early)
  assert.equal(
    aheadLine(early, TODAY),
    "Justitieutskottet får skrivelsen 13 januari. Ledamöterna kan lämna motioner till och med 27 januari. Dagen för beslut är inte satt."
  )
  const later = toAhead({
    doc: status("HD03274"),
    report: status("HE01JuU7"),
    ...input,
  })!
  assert.equal(later.id, "HE01JuU7")
  assert.equal(
    aheadLine(later, TODAY),
    "Justitieutskottet lämnar sitt förslag 14 januari. Riksdagen beslutar 20 januari."
  )
  // The day has passed, but the decision is not in the data yet.
  assert.match(aheadLine(later, "2027-01-21"), /Vi har inte fått det än/)
})

test("nothing is ahead once a committee has proposed", () => {
  const report = status("HC01SoU24")
  assert.equal(toAhead({ doc: null, report, html: null, today: TODAY }), null)
})
