import assert from "node:assert/strict"
import { test } from "node:test"
import { caseAnswer, caseHead, relatedQueries } from "./pages.ts"
import type { Case, CasePoint } from "./schemas.ts"

const party = (party: string, Ja: number, Nej: number, Avstår = 0) => ({
  party,
  Ja,
  Nej,
  Avstår,
  Frånvarande: 0,
})
const point = (o: Partial<CasePoint> = {}): CasePoint => ({
  punkt: "1",
  title: "Lagförslaget",
  proposal: "Riksdagen antar regeringens förslag.",
  voted: true,
  against: { nr: "1", parties: ["S"] },
  winner: "utskottet",
  totals: { Ja: 154, Nej: 129 },
  voteId: "v",
  margin: null,
  byParty: [party("M", 154, 0), party("S", 0, 129), party("C", 0, 0, 20)],
  outcome: null,
  issue: null,
  preliminary: [],
  notes: [],
  ...o,
})
const kase = (o: Partial<Case> = {}) =>
  ({
    id: "HC01SoU24",
    title: "Titel",
    headline: "Gårdsförsäljning tillåts",
    decided: "2025-04-23",
    points: [point()],
    report: { date: "", text: [], reservations: [] },
    ...o,
  }) as Case

test("caseAnswer: names the committee's proposal, not the subject", () => {
  assert.equal(
    caseAnswer(kase()),
    "Riksdagen röstade den 23 april 2025: utskottets förslag vann med 154 röster mot 129."
  )
  assert.match(
    caseAnswer(kase({ points: [point({ totals: { Ja: 150, Nej: 154 } })] })),
    /motförslaget vann med 154 röster mot 150/
  )
  assert.match(
    caseAnswer(
      kase({
        points: [
          point(),
          point({ punkt: "2", title: "Avgift", totals: { Ja: 150, Nej: 149 } }),
        ],
      })
    ),
    /röstade om 2 saker .* Jämnast var ”Avgift”: utskottets förslag vann med 150 röster mot 149/
  )
})

test("caseAnswer: no vote, votes on their way, not decided", () => {
  assert.match(
    caseAnswer(kase({ points: [point({ voted: false, totals: {} })] })),
    /utan omröstning/
  )
  assert.match(
    caseAnswer(kase({ points: [point({ totals: {}, byParty: [] })] })),
    /Röstsiffrorna har inte kommit än/
  )
  assert.match(caseAnswer(kase({ decided: null })), /inte beslutat/)
})

test("caseHead: promises votes only where there are some", () => {
  const { title, description } = caseHead(kase())
  assert.equal(
    title,
    "Gårdsförsäljning tillåts: så röstade partierna · Politikerkollen"
  )
  assert.match(
    description,
    /För utskottets förslag: M\. För motförslaget: S\. Lade ned: C\.$/
  )
  assert.match(
    caseHead(kase({ points: [point({ voted: false, totals: {} })] })).title,
    /: riksdagens beslut ·/
  )
  assert.match(
    caseHead(kase({ decided: null })).title,
    /: förslag i riksdagen ·/
  )
})

test("relatedQueries: the subject's words, not the paperwork's, then their stems", () => {
  assert.deepEqual(relatedQueries("Nej till motioner om jakt och viltvård"), [
    '{title preview} : ("viltvård")',
    '{title preview} : ("viltvår")',
  ])
  assert.deepEqual(relatedQueries("Nej till motioner"), [])
})
