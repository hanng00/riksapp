import { test } from "node:test"
import assert from "node:assert/strict"
import { toVoteDetail } from "./mappers.ts"

test("toVoteDetail groups members by party and puts who broke the line first", () => {
  const detail = toVoteDetail({
    fact: { votering_id: "V1", Ja: 1, Nej: 2, Avstår: 0, Frånvarande: 1, margin: 1, absentCouldChange: true },
    parties: [
      { votering_id: "V1", parti: "M", Ja: 0, Nej: 0, Avstår: 0, Frånvarande: 1, line: "Frånvarande" },
      { votering_id: "V1", parti: "S", Ja: 1, Nej: 2, Avstår: 0, Frånvarande: 0, line: "Nej" },
    ],
    members: [
      { intressent_id: "d", namn: "D", parti: "M", rost: "Frånvarande" },
      { intressent_id: "a", namn: "A", parti: "S", rost: "Nej" },
      { intressent_id: "b", namn: "B", parti: "S", rost: "Ja" },
      { intressent_id: "c", namn: "C", parti: "S", rost: "Nej" },
    ],
    deviations: [{ votering_id: "V1", intressent_id: "b", parti: "S", rost: "Ja", line: "Nej" }],
  })
  assert.deepEqual(detail.totals, { Ja: 1, Nej: 2, Avstår: 0, Frånvarande: 1 })
  assert.equal(detail.margin, 1)
  assert.equal(detail.absentCouldChange, true)
  // The party that broke ranks comes first, and so does the member who did.
  assert.deepEqual(detail.parties.map((p) => p.party), ["S", "M"])
  assert.deepEqual(
    detail.parties[0]!.members.map((m) => [m.name, m.deviated]),
    [["B", true], ["A", false], ["C", false]]
  )
  assert.equal(detail.parties[0]!.line, "Nej")
})
