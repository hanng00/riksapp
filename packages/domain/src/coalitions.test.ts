import assert from "node:assert/strict"
import { test } from "node:test"
import {
  agreementRows,
  contestedVotes,
  pairVotes,
  partnersOf,
  utskottOf,
  voteOutcome,
  winningSide,
  type PartyLineRow,
} from "./coalitions.ts"
import type { PartyVoteRow } from "./model.ts"
import { partyLine } from "./votes.ts"

const party = (
  parti: string,
  Ja: number,
  Nej: number,
  Avstår = 0,
  Frånvarande = 0
): PartyVoteRow => ({
  votering_id: "v1",
  parti,
  Ja,
  Nej,
  Avstår,
  Frånvarande,
  line: parti === "-" ? null : partyLine({ Ja, Nej, Avstår }),
})

test("winningSide: more Ja than Nej wins; a tie has no winner", () => {
  assert.equal(winningSide({ Ja: 175, Nej: 174 }), "Ja")
  assert.equal(winningSide({ Ja: 100, Nej: 150, Avstår: 80 }), "Nej")
  assert.equal(winningSide({ Ja: 10, Nej: 10 }), null)
  assert.equal(winningSide({}), null)
})

test("voteOutcome: the winning coalition is the parties whose line won", () => {
  const out = voteOutcome([
    party("M", 60, 0),
    party("KD", 19, 0),
    party("L", 16, 0),
    party("SD", 70, 0),
    party("S", 0, 100),
    party("V", 0, 24),
    party("-", 1, 1),
  ])
  assert.equal(out.winner, "Ja")
  assert.deepEqual(out.coalition, ["M", "KD", "L", "SD"])
})

test("voteOutcome: a party is deciding if swapping its Ja and Nej flips the result", () => {
  // Ja 175 – Nej 174. Any party on the winning side with at least one Ja
  // more than Nej flips it by switching; a party on the losing side would
  // only widen the gap.
  const out = voteOutcome([
    party("M", 68, 0),
    party("SD", 72, 0),
    party("KD", 19, 0),
    party("L", 16, 0),
    party("S", 0, 107),
    party("V", 0, 24),
    party("C", 0, 24),
    party("MP", 0, 19),
  ])
  assert.equal(out.winner, "Ja")
  assert.deepEqual(out.deciding, ["M", "SD", "KD", "L"])
})

test("voteOutcome: a big win has no deciding party", () => {
  const out = voteOutcome([
    party("M", 60, 0),
    party("SD", 60, 0),
    party("KD", 60, 0),
    party("L", 60, 0),
    party("S", 0, 20, 30),
  ])
  assert.deepEqual(out.deciding, [])
  assert.deepEqual(out.abstentionDeciding, [])
})

test("voteOutcome: abstention decided when its abstainers joining the loser flips it", () => {
  // Ja 140 – Nej 130; SD abstains with 60. Had SD voted Nej, Nej would win.
  const out = voteOutcome([
    party("M", 70, 0),
    party("KD", 70, 0),
    party("S", 0, 130),
    party("SD", 0, 0, 60),
  ])
  assert.equal(out.winner, "Ja")
  assert.deepEqual(out.coalition, ["M", "KD"])
  assert.deepEqual(out.abstentionDeciding, ["SD"])
  // Joining the loser must win outright: a tie is not a flip.
  const tie = voteOutcome([
    party("M", 140, 0),
    party("S", 0, 130),
    party("SD", 0, 0, 10),
  ])
  assert.deepEqual(tie.abstentionDeciding, [])
})

test("voteOutcome: members without a party are never a coalition or decide", () => {
  const out = voteOutcome([
    party("M", 10, 0),
    party("S", 0, 9),
    party("-", 2, 0),
  ])
  assert.deepEqual(out.coalition, ["M"])
  assert.deepEqual(out.deciding, ["M"])
})

test("voteOutcome: a tie has no winner, coalition or deciding party", () => {
  const out = voteOutcome([party("M", 10, 0), party("S", 0, 10)])
  assert.equal(out.winner, null)
  assert.deepEqual(out.coalition, [])
  assert.deepEqual(out.deciding, [])
  assert.deepEqual(out.abstentionDeciding, [])
})

test("utskottOf: the committee prefix of a report's beteckning", () => {
  assert.equal(utskottOf("AU10"), "AU")
  assert.equal(utskottOf("FiU20"), "FiU")
  assert.equal(utskottOf("UFöU3"), "UFöU")
  assert.equal(utskottOf("SoU24"), "SoU")
  assert.equal(utskottOf(""), null)
})

const line = (
  votering_id: string,
  beteckning: string,
  parti: string,
  l: PartyLineRow["line"]
): PartyLineRow => ({ votering_id, beteckning, parti, line: l })

test("agreementRows: share of contested votes two parties had the same line", () => {
  const rows = agreementRows([
    // v1: everyone Ja → not contested, left out.
    line("v1", "KU1", "M", "Ja"),
    line("v1", "KU1", "S", "Ja"),
    line("v1", "KU1", "V", "Ja"),
    // v2: M, S Ja; V Nej.
    line("v2", "KU2", "M", "Ja"),
    line("v2", "KU2", "S", "Ja"),
    line("v2", "KU2", "V", "Nej"),
    // v3: M Ja; S, V Nej.
    line("v3", "FiU1", "M", "Ja"),
    line("v3", "FiU1", "S", "Nej"),
    line("v3", "FiU1", "V", "Nej"),
    // v4: M Ja, S Avstår, V without a line (absent) → V not counted.
    line("v4", "FiU2", "M", "Ja"),
    line("v4", "FiU2", "S", "Avstår"),
    line("v4", "FiU2", "V", null),
    // Members without a party are never a party.
    line("v4", "FiU2", "-", "Nej"),
  ])
  const get = (scope: string, a: string, b: string) =>
    rows.find((r) => r.scope === scope && r.a === a && r.b === b)
  assert.deepEqual(get("alla", "M", "S"), {
    scope: "alla",
    a: "M",
    b: "S",
    votes: 3,
    same: 1,
  })
  assert.deepEqual(get("alla", "M", "V"), {
    scope: "alla",
    a: "M",
    b: "V",
    votes: 2,
    same: 0,
  })
  assert.deepEqual(get("alla", "S", "V"), {
    scope: "alla",
    a: "S",
    b: "V",
    votes: 2,
    same: 1,
  })
  assert.deepEqual(get("KU", "M", "S"), {
    scope: "KU",
    a: "M",
    b: "S",
    votes: 1,
    same: 1,
  })
  assert.deepEqual(get("FiU", "M", "S"), {
    scope: "FiU",
    a: "M",
    b: "S",
    votes: 2,
    same: 0,
  })
  assert.equal(
    get("alla", "S", "M"),
    undefined,
    "each pair once, in order a < b"
  )
  assert.equal(
    rows.some((r) => r.a === "-" || r.b === "-"),
    false
  )
})

test("partnersOf: the other parties, by how often they agreed, most first", () => {
  const rows = [
    { scope: "alla", a: "KD", b: "M", votes: 100, same: 100 },
    { scope: "alla", a: "M", b: "S", votes: 100, same: 50 },
    { scope: "alla", a: "M", b: "SD", votes: 100, same: 79 },
    { scope: "alla", a: "S", b: "V", votes: 100, same: 41 },
    { scope: "KU", a: "M", b: "S", votes: 10, same: 7 },
  ]
  assert.deepEqual(partnersOf(rows, "M", "alla"), [
    { party: "KD", votes: 100, same: 100, share: 1 },
    { party: "SD", votes: 100, same: 79, share: 0.79 },
    { party: "S", votes: 100, same: 50, share: 0.5 },
  ])
  assert.deepEqual(partnersOf(rows, "M", "KU"), [
    { party: "S", votes: 10, same: 7, share: 0.7 },
  ])
  assert.deepEqual(partnersOf(rows, "X", "alla"), [])
})

test("contestedVotes: how many contested votes each scope has", () => {
  assert.deepEqual(
    contestedVotes([
      line("v1", "KU1", "M", "Ja"),
      line("v1", "KU1", "S", "Ja"),
      line("v2", "KU2", "M", "Ja"),
      line("v2", "KU2", "S", "Nej"),
      line("v3", "FiU1", "M", "Ja"),
      line("v3", "FiU1", "S", "Avstår"),
      line("v3", "FiU1", "-", "Nej"),
    ]),
    { alla: 2, KU: 1, FiU: 1 }
  )
})

test("pairVotes: the contested votes behind a pair's share", () => {
  const lines: PartyLineRow[] = [
    { votering_id: "v1", beteckning: "SoU1", parti: "S", line: "Ja" },
    { votering_id: "v1", beteckning: "SoU1", parti: "M", line: "Ja" },
    { votering_id: "v1", beteckning: "SoU1", parti: "V", line: "Nej" },
    // Everyone agreed: not contested, so not counted.
    { votering_id: "v2", beteckning: "SoU2", parti: "S", line: "Ja" },
    { votering_id: "v2", beteckning: "SoU2", parti: "M", line: "Ja" },
    { votering_id: "v3", beteckning: "SoU3", parti: "S", line: "Nej" },
    { votering_id: "v3", beteckning: "SoU3", parti: "M", line: "Ja" },
  ]
  const votes = pairVotes(lines, "S", "M")
  assert.deepEqual(
    votes.map((v) => [v.votering_id, v.same]),
    [
      ["v1", true],
      ["v3", false],
    ]
  )
  const row = agreementRows(lines).find(
    (r) => r.scope === "alla" && r.a === "M" && r.b === "S"
  )
  assert.equal(row?.votes, votes.length)
  assert.equal(row?.same, votes.filter((v) => v.same).length)
})
