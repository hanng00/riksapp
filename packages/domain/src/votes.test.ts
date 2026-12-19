import assert from "node:assert/strict"
import { test } from "node:test"
import type { VoteChoice } from "./choice.ts"
import type { RostRow } from "./model.ts"
import {
  isRebel,
  partyLine,
  voteFacts,
  voteMargin,
  fullChamber,
  voteringId,
} from "./votes.ts"

const member = (id: string, parti: string, rost: VoteChoice): RostRow => ({
  votering_id: "v1",
  intressent_id: id,
  namn: id,
  parti,
  valkrets: "",
  rost,
})

test("voteMargin: the gap between Ja and Nej, and whether the absent mattered", () => {
  assert.deepEqual(
    voteMargin({ Ja: 154, Nej: 129, Avstår: 19, Frånvarande: 47 }),
    {
      margin: 25,
      absentCouldChange: true,
    }
  )
  assert.deepEqual(voteMargin({ Ja: 300, Nej: 20, Frånvarande: 29 }), {
    margin: 280,
    absentCouldChange: false,
  })
  assert.equal(voteMargin({ Ja: 10, Nej: 10 }).margin, 0)
  assert.equal(
    voteMargin({}).absentCouldChange,
    true,
    "a tie can always be broken"
  )
})

test("voteFacts counts, finds each party's line and who broke it", () => {
  const { fact, parties, deviations } = voteFacts([
    member("a", "S", "Nej"),
    member("b", "S", "Nej"),
    member("c", "S", "Ja"),
    member("d", "S", "Frånvarande"),
    member("e", "M", "Ja"),
    member("f", "M", "Avstår"),
    member("g", "M", "Ja"),
    member("h", "-", "Ja"),
  ])
  assert.deepEqual(fact, {
    votering_id: "v1",
    Ja: 4,
    Nej: 2,
    Avstår: 1,
    Frånvarande: 1,
    margin: 2,
    absentCouldChange: false,
  })
  assert.deepEqual(
    parties.map((p) => [p.parti, p.line]),
    [
      ["S", "Nej"],
      ["M", "Ja"],
      ["-", null],
    ]
  )
  assert.deepEqual(
    deviations.map((d) => [d.intressent_id, d.rost, d.line]),
    [
      ["c", "Ja", "Nej"],
      ["f", "Avstår", "Ja"],
    ],
    "absence is never a deviation, and members without a party have no line"
  )
})

test("voteFacts on no rows is empty, not an error", () => {
  const { fact, parties, deviations } = voteFacts([])
  assert.equal(fact.Ja, 0)
  assert.deepEqual(parties, [])
  assert.deepEqual(deviations, [])
})

test("partyLine and isRebel", () => {
  const line = partyLine({ Ja: 40, Nej: 2, Frånvarande: 60 })
  assert.equal(line, "Ja")
  assert.equal(isRebel("Nej", line), true)
  assert.equal(isRebel("Frånvarande", line), false)
  assert.equal(partyLine({ Frånvarande: 10 }), null)
})

test("voteringId: one form for the id that reports and vote files spell differently", () => {
  assert.equal(
    voteringId("e56351c7-1c1c-41cc-92d0-ba7b7fda4aae"),
    voteringId("E56351C7-1C1C-41CC-92D0-BA7B7FDA4AAE ")
  )
  assert.equal(voteringId(""), null)
})

test("voteMargin: paired absences (kvittning) cannot change a vote", () => {
  // HE01SoU3 punkt 2: 156–155 with 36 away, 18 from each side.
  const parties = [
    { parti: "S", Ja: 89, Nej: 0, Avstår: 0, Frånvarande: 10 },
    { parti: "V", Ja: 26, Nej: 1, Avstår: 0, Frånvarande: 3 },
    { parti: "C", Ja: 22, Nej: 0, Avstår: 0, Frånvarande: 3 },
    { parti: "MP", Ja: 18, Nej: 1, Avstår: 1, Frånvarande: 2 },
    { parti: "M", Ja: 0, Nej: 62, Avstår: 1, Frånvarande: 7 },
    { parti: "SD", Ja: 1, Nej: 54, Avstår: 0, Frånvarande: 7 },
    { parti: "KD", Ja: 0, Nej: 20, Avstår: 0, Frånvarande: 2 },
    { parti: "L", Ja: 0, Nej: 17, Avstår: 0, Frånvarande: 2 },
  ]
  const totals = { Ja: 156, Nej: 155, Avstår: 2, Frånvarande: 36 }
  assert.deepEqual(fullChamber(totals, parties), {
    Ja: 174,
    Nej: 173,
    swing: 0,
  })
  assert.deepEqual(voteMargin(totals, parties), {
    margin: 1,
    absentCouldChange: false,
  })
  assert.equal(
    voteMargin(totals).absentCouldChange,
    true,
    "without parties: the old worst case"
  )
  // Unpaired: the losing side's absentees outnumber the margin.
  const lopsided = parties.map((p) =>
    p.parti === "M" ? { ...p, Frånvarande: 9 } : p
  )
  assert.equal(
    voteMargin({ ...totals, Frånvarande: 38 }, lopsided).absentCouldChange,
    true
  )
})
