import { test } from "node:test"
import assert from "node:assert/strict"

import {
  ifSwitched,
  lastGranted,
  marginLine,
  motionOdds,
  searchPicks,
  weekPicks,
  whoAsked,
} from "./picks.ts"
import { asked } from "./reading.ts"
import type { Case, CasePoint, Person } from "./schemas.ts"

const FOR = ["V", "S", "MP", "C"]
const SEATS: Record<string, number> = {
  V: 24,
  S: 107,
  MP: 18,
  C: 24,
  L: 16,
  KD: 19,
  M: 68,
  SD: 73,
}

const mp = (name: string, party: string): Person => ({ id: name, name, party })

/** A vote where the first four parties said Ja; `flip` moves the margin. */
function point(
  punkt: string,
  ja: number,
  nej: number,
  issue: Partial<NonNullable<CasePoint["issue"]>> | null,
  proposal = "Riksdagen ställer sig bakom det som utskottet anför och tillkännager detta för regeringen."
): CasePoint {
  return {
    punkt,
    title: `Punkt ${punkt}`,
    proposal,
    voted: true,
    against: { nr: punkt, parties: ["M"] },
    winner: ja > nej ? "utskottet" : "reservation",
    totals: { Ja: ja, Nej: nej, Avstår: 0, Frånvarande: 349 - ja - nej },
    voteId: punkt,
    margin: null,
    byParty: Object.entries(SEATS).map(([party, n]) => ({
      party,
      Ja: FOR.includes(party) ? n : 0,
      Nej: FOR.includes(party) ? 0 : n,
      Avstår: 0,
      Frånvarande: 0,
    })),
    outcome: null,
    issue: issue && {
      text: "Ett krav.",
      by: ["C"],
      side: "Ja",
      from: "C",
      of: 1,
      partial: false,
      ...issue,
    },
    preliminary: [],
    notes: [],
  }
}

function kase(id: string, o: Partial<Case>): Case {
  return {
    id,
    rm: "2026/27",
    bet: id.slice(4),
    committee: "Socialutskottet",
    title: id,
    headline: null,
    summary: [],
    decided: "2026-11-25",
    decision: null,
    propositions: [],
    motions: [],
    motionCount: 0,
    motionParties: [],
    report: { date: "2026-11-18", text: [], reservations: [] },
    debate: null,
    points: [],
    why: [],
    timeline: [],
    ...o,
  }
}

const BILL = {
  id: "HD03271",
  nr: "2025/26:271",
  title: "En förändrad abortlag",
  date: "2026-06-01",
  ministers: [],
  proposals: [],
}
const LAW =
  "Riksdagen antar regeringens förslag till lag om ändring i abortlagen. Därmed bifaller riksdagen proposition 2025/26:271 punkt 1."

test("weekPicks leads with the motion granted in full, then the closest other vote", () => {
  const abort = kase("HE01SoU3", {
    points: [point("2", 156, 155, { partial: true }), point("3", 158, 155, {})],
  })
  const film = kase("HE01KrU3", {
    points: [point("1", 269, 21, { side: "Nej" })],
  })
  const p = weekPicks([film, abort])
  assert.equal(p.motion?.d.point.punkt, "3")
  assert.equal(p.vote?.d.point.punkt, "2")
  assert.equal(p.law, null)
})

test("a motion that wins inside the budget is not the week's motion", () => {
  const budget = kase("HE01FiU1", {
    title: "Statens budget 2027 – Rambeslutet",
    points: [point("2", 175, 174, {})],
  })
  const area = kase("HE01NU3", {
    title: "Utgiftsområde 21 Energi",
    points: [point("1", 175, 173, {})],
  })
  const p = weekPicks([area, budget])
  assert.equal(p.motion, null)
  assert.equal(p.vote?.c.id, "HE01FiU1")
})

test("the law picked is one that changes a law, the most argued over first", () => {
  const summary = [
    "Riksdagen sa ja till regeringens förslag som innebär att X.",
  ]
  const law = (id: string, motionParties: string[], proposal = LAW) =>
    kase(id, {
      summary,
      motionParties,
      propositions: [BILL],
      points: [{ ...point("1", 1, 0, null, proposal), voted: false }],
    })
  const p = weekPicks([
    law("HE01CU4", []),
    law("HE01SoU3", ["C", "V"]),
    law(
      "HE01SoU6",
      ["C", "V", "S"],
      "Riksdagen lägger skrivelsen till handlingarna."
    ),
  ])
  assert.equal(p.law?.id, "HE01SoU3")
  assert.equal(p.vote, null)
})

test("searchPicks keeps to the votes about what was asked for", () => {
  const abort = kase("HE01SoU3", {
    headline: "En förändrad abortlag",
    points: [point("3", 158, 155, {})],
  })
  const mixed = kase("HA01KU26", {
    title: "Författningsfrågor",
    points: [
      point("1", 151, 150, { text: "Fler kungar." }),
      point("7", 152, 150, { side: "Nej", text: "Skydda aborträtten." }),
    ],
  })
  const p = searchPicks([abort, mixed], "Abort")
  assert.equal(p.motion?.d.point.punkt, "3")
  assert.equal(p.vote?.d.point.punkt, "7")
  assert.equal(searchPicks([abort, mixed], "varg").vote, null)
})

test("a week with nothing to pick from picks nothing", () => {
  assert.deepEqual(weekPicks([kase("HE01SoU6", {})]), {
    motion: null,
    vote: null,
    law: null,
  })
})

test("whoAsked names a few members by party, many by the party", () => {
  const by = (signers: Person[], parties = ["C"]) =>
    whoAsked(
      asked(
        kase("HE01SoU3", {
          points: [
            point("3", 158, 155, { by: parties, motion: { id: "x", signers } }),
          ],
        })
      )[0]!
    )
  assert.equal(by([mp("A", "C"), mp("B", "C")]), "Två centerpartister")
  assert.equal(by([mp("A", "SD")]), "En sverigedemokrat")
  assert.equal(by(Array(5).fill(mp("A", "C"))), "Centerpartiet")
  assert.equal(by([mp("A", "C"), mp("B", "V")]), "Två ledamöter från V och C")
  // Several motions granted at once: every party that asked.
  assert.equal(by([mp("A", "C")], ["V", "C"]), "V och C")
})

test("ifSwitched moves a party's votes to the other side", () => {
  const [d] = asked(
    kase("HE01SoU3", { points: [point("2", 173, 176, { side: "Ja" })] })
  )
  assert.deepEqual(ifSwitched(d!, "C"), { votesFor: 149, votesAgainst: 200 })
  assert.deepEqual(ifSwitched(d!, "L"), { votesFor: 189, votesAgainst: 160 })
})

test("marginLine says how few votes decided it", () => {
  assert.equal(marginLine(1), "En röst avgjorde")
  assert.equal(marginLine(3), "Tre röster avgjorde")
  assert.equal(marginLine(0), "Lika många röster")
  assert.equal(marginLine(40), null)
})

test("motionOdds counts each motion once, granted if any demand was, budget aside", () => {
  const reports = [
    {
      done: "2026-11-25",
      title: "En förändrad abortlag",
      motions: ["HD024196", "HE0214", "HE029"],
      proposals: [
        "Riksdagen ställer sig bakom det. Därmed bifaller riksdagen delvis motionerna 2025/26:4196 av Karin Rågsjö m.fl. (V) och 2026/27:14 av Christofer Bergenblock (C) yrkande 2.",
        "<p>Därmed bifaller riksdagen motion 2026/27:14 av Christofer Bergenblock (C) yrkande 1.</p>",
        "Riksdagen bifaller propositionen och avslår motion 2026/27:9 av A B (S).",
      ],
    },
    {
      done: "2026-12-02",
      title: "Abort",
      motions: ["HE0214", "HE0215"],
      proposals: [],
    },
    {
      done: "2026-12-16",
      title: "Utgiftsområde 21 Energi",
      motions: ["HE022799"],
      proposals: ["Därmed bifaller riksdagen motion 2026/27:2799 av A B (S)."],
    },
  ]
  assert.deepEqual(motionOdds(reports), { handled: 4, granted: 2 })
  assert.equal(lastGranted(reports), "2026-11-25")
  assert.equal(lastGranted([]), null)
})
