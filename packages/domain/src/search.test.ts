import assert from "node:assert/strict"
import { test } from "node:test"
import type { DocumentRows } from "./model.ts"
import { searchRow } from "./search.ts"

const doc = (over: Partial<DocumentRows>): DocumentRows => ({
  dokument: {
    dok_id: "HD111016",
    rm: "2025/26",
    doktyp: "fr",
    beteckning: "1016",
    organ: "",
    titel: "Transnationellt förtryck",
    subtitel: "Markus Wiechel (SD)",
    mottagare: "",
    datum: "2026-09-10",
    status: "Besvarad",
    text: "Fråga 2025/26:1016 Transnationellt förtryck\nav Markus Wiechel (SD)\ntill Utrikesminister Maria Malmer Stenergard (M)\nUnder 2026 har tre församlingar …",
  },
  aktivitet: [
    { dok_id: "HD111016", ordning: 0, kod: "INL", namn: "Inlämnad", datum: "2026-09-09" },
    { dok_id: "HD111016", ordning: 1, kod: "BESV", namn: "Besvarad", datum: "2026-09-16" },
  ],
  uppgift: [],
  intressent: [
    { dok_id: "HD111016", ordning: 0, roll: "undertecknare", intressent_id: "1", namn: "Markus Wiechel", partibet: "SD" },
    { dok_id: "HD111016", ordning: 1, roll: "besvaradav", intressent_id: "2", namn: "Utrikesminister Maria Malmer Stenergard", partibet: "M" },
  ],
  referens: [],
  forslag: [],
  utskottsforslag: [],
  motforslag: [],
  ...over,
})

test("searchRow keeps a question's asker, minister and own words", () => {
  const row = searchRow(doc({}))!
  assert.equal(row.preview, "Under 2026 har tre församlingar …")
  assert.equal(row.from_name, "Markus Wiechel (SD)")
  assert.equal(row.to_name, "Maria Malmer Stenergard (M)")
  assert.equal(row.to_id, "2")
  assert.equal(row.done, "2026-09-16")
  assert.equal(row.people, "Markus Wiechel (SD) Maria Malmer Stenergard (M)")
})

test("searchRow reads a report's headline, summary and decision date", () => {
  const row = searchRow(
    doc({
      dokument: { ...doc({}).dokument, dok_id: "HC01SoU24", doktyp: "bet", text: null },
      uppgift: [
        { dok_id: "HC01SoU24", kod: "notisrubrik", text: "Gårdsförsäljning (SoU24)" },
        { dok_id: "HC01SoU24", kod: "notis", text: "<p>Riksdagen sa ja.</p>" },
        { dok_id: "HC01SoU24", kod: "beslutdatumtid", text: "2025-04-23 15:00:00" },
      ],
    })
  )!
  assert.equal(row.preview, "Gårdsförsäljning")
  assert.equal(row.summary, "Riksdagen sa ja.")
  assert.equal(row.done, "2025-04-23")
})

test("searchRow skips types the index doesn't hold", () => {
  assert.equal(
    searchRow(doc({ dokument: { ...doc({}).dokument, doktyp: "frs" } })),
    null
  )
})
