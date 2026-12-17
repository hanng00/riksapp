import assert from "node:assert/strict"
import { test } from "node:test"
import type { VoteOutcomeRow } from "@workspace/domain"
import {
  partyContext,
  reportId,
  reportKey,
  reportState,
  stateLine,
  youAndParties,
  type DatedLine,
} from "./v1.ts"

test("reportId: riksmöte and beteckning → dok_id", () => {
  assert.equal(reportId("2024/25", "SoU24"), "HC01SoU24")
  assert.equal(reportId("2025/26", "AU6"), "HD01AU6")
  assert.equal(reportId("2026/27", "FiU1"), "HE01FiU1")
  assert.equal(reportId("2022/23", "KU1"), "HA01KU1")
})

const outcome = (o: Partial<VoteOutcomeRow>): VoteOutcomeRow => ({
  votering_id: "v",
  winner: "Ja",
  coalition: [],
  deciding: [],
  abstentionDeciding: [],
  ...o,
})

test("stateLine: not yet decided", () => {
  const base = {
    date: "2026-12-10",
    today: "2026-12-12",
    votesIn: "2026-12-12",
    votes: [],
  }
  assert.equal(
    stateLine({ ...base, done: "2026-12-15" }),
    "Utskottets förslag klart · röstas tis 15 dec"
  )
  assert.equal(stateLine({ ...base, done: null }), "Utskottets förslag klart")
})

test("stateLine: decided, by acclamation or by the closest vote", () => {
  const base = {
    date: "2026-12-01",
    done: "2026-12-09",
    today: "2026-12-12",
    votesIn: "2026-12-12",
  }
  assert.equal(stateLine({ ...base, votes: [] }), "Klubbat utan omröstning")
  assert.equal(
    stateLine({
      ...base,
      votes: [
        {
          ja: 175,
          nej: 174,
          outcome: outcome({ coalition: ["M", "SD"], deciding: ["SD"] }),
        },
      ],
    }),
    "Klubbat 175–174 · SD avgjorde"
  )
  assert.equal(
    stateLine({
      ...base,
      votes: [
        { ja: 280, nej: 40, outcome: null },
        {
          ja: 150,
          nej: 140,
          outcome: outcome({ abstentionDeciding: ["MP", "V"] }),
        },
      ],
    }),
    "Klubbat · 2 omröstningar, jämnast 150–140 · MP och V avgjorde genom att lägga ned"
  )
  assert.equal(
    stateLine({ ...base, votes: [{ ja: 140, nej: 150, outcome: null }] }),
    "Klubbat reservationen vann 150–140"
  )
})

test("partyContext: each other party with the votes behind the share, newest first", () => {
  const line = (
    id: string,
    datum: string,
    parti: string,
    l: "Ja" | "Nej"
  ): DatedLine => ({
    votering_id: id,
    beteckning: "SoU3",
    rm: "2026/27",
    punkt: id.slice(1),
    datum,
    parti,
    line: l,
  })
  const lines = [
    line("v1", "2026-11-01", "S", "Ja"),
    line("v1", "2026-11-01", "M", "Nej"),
    line("v1", "2026-11-01", "V", "Ja"),
    line("v2", "2026-11-25", "S", "Nej"),
    line("v2", "2026-11-25", "M", "Nej"),
    line("v2", "2026-11-25", "V", "Ja"),
  ]
  const ctx = partyContext(lines, "S", "SoU")
  const m = ctx.partners.find((p) => p.party === "M")!
  assert.deepEqual([m.votes, m.same], [2, 1])
  assert.deepEqual(
    m.recent.map((r) => [r.date, r.same, r.dokId]),
    [
      ["2026-11-25", true, "HE01SoU3"],
      ["2026-11-01", false, "HE01SoU3"],
    ]
  )
})

test("reportKey: dok_id → riksmöte and beteckning", () => {
  assert.deepEqual(reportKey("HC01SoU24"), {
    rm: "2024/25",
    beteckning: "SoU24",
  })
  assert.deepEqual(reportKey("HE01FiU1"), { rm: "2026/27", beteckning: "FiU1" })
  assert.equal(reportKey("HC0386"), null)
  for (const [rm, bet] of [
    ["2022/23", "KU1"],
    ["2025/26", "AU6"],
  ] as const)
    assert.deepEqual(reportKey(reportId(rm, bet)), { rm, beteckning: bet })
})

test("youAndParties: matches per party over the answered points", () => {
  const points = [
    {
      dokId: "HE01SoU3",
      punkt: "2",
      title: "Abort",
      date: null,
      lines: { KD: "Nej", MP: "Ja" },
    },
    {
      dokId: "HE01FiU1",
      punkt: "1",
      title: "Budget",
      date: null,
      lines: { KD: "Ja", MP: "Nej" },
    },
  ]
  const answers = [
    { dokId: "HE01SoU3", punkt: "2", answer: "Ja" as const },
    { dokId: "HE01FiU1", punkt: "1", answer: "Ja" as const },
    // A point with no vote yet is left out.
    { dokId: "HE01KU1", punkt: "1", answer: "Nej" as const },
  ]
  const rows = youAndParties(answers, points)
  const kd = rows.find((r) => r.party === "KD")!
  const mp = rows.find((r) => r.party === "MP")!
  assert.deepEqual([kd.same, kd.votes.length], [1, 2])
  assert.deepEqual([mp.same, mp.votes.length], [1, 2])
  assert.deepEqual(
    kd.votes.map((v) => [v.title, v.you, v.party, v.same]),
    [
      ["Abort", "Ja", "Nej", false],
      ["Budget", "Ja", "Ja", true],
    ]
  )
})

test("reportState: a decision day ahead is planned, not decided", () => {
  // Riksdagen sets beslutsdatum before the sitting: FiU2 on fre 18 dec,
  // read on tors 17 dec, is scheduled.
  assert.equal(reportState("2026-12-18", "2026-12-17", "2026-12-17"), "scheduled")
  assert.equal(reportState(null, "2026-12-17", "2026-12-17"), "open")
})

test("reportState: decided before the votes reached us is awaiting them", () => {
  // Voted ons 16 dec; the vote file we hold was built tis 15 dec.
  assert.equal(reportState("2026-12-16", "2026-12-17", "2026-12-15"), "awaiting")
  // Built the same day as the sitting: it may not have the sitting yet.
  assert.equal(reportState("2026-12-16", "2026-12-17", "2026-12-16"), "awaiting")
  assert.equal(reportState("2026-12-16", "2026-12-17", null), "awaiting")
  // Built the day after: the votes are in, or there were none.
  assert.equal(reportState("2026-12-16", "2026-12-17", "2026-12-17"), "decided")
})

test("stateLine: no votes yet is not 'utan omröstning'", () => {
  const base = { date: "2026-12-10", today: "2026-12-17", votes: [] }
  assert.equal(
    stateLine({ ...base, done: "2026-12-16", votesIn: "2026-12-15" }),
    "Klubbat · röstsiffrorna är inte inne än"
  )
  assert.equal(
    stateLine({ ...base, done: "2026-12-16", votesIn: "2026-12-17" }),
    "Klubbat utan omröstning"
  )
})
