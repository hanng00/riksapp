import { test } from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import {
  caseSources,
  htmlParagraphs,
  firstMotionPerParty,
  partyFirstSpeeches,
  partyTable,
  protocolVotes,
  splitRole,
  toCase,
  toDmQuestion,
} from "./cases.ts"
import { RawDocStatus } from "./riksdagen.ts"
import type { Debate, Message } from "./schemas.ts"
import {
  ftsQuery,
  latestPerPair,
  statusFields,
  toIndexRow,
  toStories,
  type IndexRow,
} from "./search.ts"
import { RawListedDoc } from "./riksdagen.ts"

// Real records from data.riksdagen.se: SoU24 2024/25 (gårdsförsäljning),
// its proposition and a motion, and written question 2025/26:811 with its answer.
const fixture = (name: string) =>
  readFileSync(new URL(`./fixtures/${name}`, import.meta.url), "utf8")
const status = (id: string) =>
  RawDocStatus.parse(JSON.parse(fixture(`${id}.json`))).dokumentstatus
const protocol = fixture("HC09103-excerpt.txt")

const msg = (nr: number, party: string, replik = false): Message => ({
  nr,
  from: `id-${party}-${nr}`,
  name: `Talare ${nr}`,
  party,
  replik,
  replyTo: null,
  paras: [`Anförande ${nr}`],
  applause: false,
})

test("partyTable reads Riksdagen's vote table into votes per party and totals", () => {
  const point = status("HC01SoU24").dokutskottsforslag[0]!
  const { byParty, totals } = partyTable(point.votering_sammanfattning_html)
  assert.deepEqual(
    byParty.find((p) => p.party === "C"),
    {
      party: "C",
      Ja: 1,
      Nej: 0,
      Avstår: 19,
      Frånvarande: 4,
    }
  )
  assert.deepEqual(totals, { Ja: 154, Nej: 129, Avstår: 19, Frånvarande: 47 })
  assert.deepEqual(partyTable(null), { byParty: [], totals: {} })
})

test("protocolVotes finds the first-round vote between reservations and wrong-button notes", () => {
  const votes = protocolVotes(protocol, "SoU24")
  assert.deepEqual(votes.get("1")!.preliminary, [
    {
      options: [
        { label: "res. 1", votes: 130 },
        { label: "res. 2", votes: 20 },
      ],
      abstained: 152,
      absent: 47,
      winner: "res. 1",
    },
  ])
  assert.equal(votes.get("1")!.notes.length, 2)
  assert.match(votes.get("1")!.notes[0]!, /^John E Weinerhall \(M\) anmälde/)
  assert.equal(votes.get("2")!.preliminary[0]!.winner, "res. 3")
  assert.equal(protocolVotes(protocol, "KU1").size, 0)
})

test("partyFirstSpeeches shows each party's first main speech, never replies", () => {
  const messages = [
    msg(1, "KD"),
    msg(2, "V", true),
    msg(3, "V"),
    msg(4, "KD"),
    msg(5, ""),
    msg(6, "M"),
  ]
  assert.deepEqual(partyFirstSpeeches(messages), [1, 3, 6])
})

test("firstMotionPerParty keeps every party's earliest motion", () => {
  const { picked, parties } = firstMotionPerParty([
    { id: "b", nr: "3330", subtitle: "av Christofer Bergenblock m.fl. (C)" },
    { id: "a", nr: "3322", subtitle: "av Karin Rågsjö m.fl. (V)" },
    { id: "c", nr: "3340", subtitle: "av Anna A (C)" },
    { id: "d", nr: "3350", subtitle: "av Per P och Lisa L (M, KD)" },
  ])
  assert.deepEqual(
    picked.map((m) => m.id),
    ["a", "b", "d"]
  )
  assert.deepEqual(parties, ["V", "C", "M"])
})

test("splitRole separates a minister's title from their name", () => {
  assert.deepEqual(splitRole("Finansminister Elisabeth Svantesson"), {
    role: "Finansminister",
    name: "Elisabeth Svantesson",
  })
  assert.deepEqual(
    splitRole(
      "Minister för internationellt utvecklingssamarbete och utrikeshandel Benjamin Dousa"
    ),
    {
      role: "Minister för internationellt utvecklingssamarbete och utrikeshandel",
      name: "Benjamin Dousa",
    }
  )
})

test("toCase tells SoU24 as a chat, in Riksdagen's own neutral words", () => {
  const report = status("HC01SoU24")
  const sources = caseSources(report)
  assert.deepEqual(sources.propositions, ["HC0386"])
  assert.equal(sources.motionCount, 5)
  assert.deepEqual(sources.protocol, { id: "HC09103", rm: "2024/25" })

  const debate: Debate = {
    id: "HC09103-x",
    kind: "group",
    sub: "ärendedebatt",
    title: "Bättre förutsättningar …",
    date: "2025-04-23",
    bet: "HC01SoU24",
    messages: [msg(1, "KD"), msg(2, "V", true), msg(3, "V")],
  }
  const c = toCase({
    report,
    propositions: [status("HC0386")],
    motions: [status("HC023322")],
    debate,
    protocolText: protocol,
    committee: "Socialutskottet",
  })
  assert.equal(
    c.headline,
    "Småskalig gårdsförsäljning av alkoholdrycker tillåts"
  )
  assert.match(c.summary[0]!, /^Riksdagen sa ja till regeringens förslag/)
  assert.equal(c.decided, "2025-04-23")
  assert.equal(c.propositions[0]!.ministers[0]!.name, "Ulf Kristersson")
  assert.deepEqual(c.motions[0]!.by, {
    id: "0246927519019",
    name: "Karin Rågsjö",
    party: "V",
    role: undefined,
  })
  assert.equal(
    c.motions[0]!.text,
    "Riksdagen avslår proposition 2024/25:86 Bättre förutsättningar för besöksnäringen i fråga om småskalig produktion av alkoholdrycker."
  )
  assert.equal(c.report.reservations.length, 6)
  assert.deepEqual(c.debate!.highlights, [1, 3])

  const p1 = c.points[0]!
  assert.equal(p1.title, "Regeringens lagförslag")
  assert.deepEqual(p1.against, { nr: "1", parties: ["S", "V", "MP"] })
  assert.equal(p1.winner, "utskottet")
  assert.equal(p1.preliminary[0]!.winner, "res. 1")
  assert.deepEqual(
    c.timeline.map((s) => s.label),
    [
      "Proposition",
      "Följdmotioner",
      "Utskottet bereder",
      "Debatt",
      "Omröstning",
    ]
  )
  assert.equal(c.timeline.at(-1)!.detail, "3 omröstningar, utskottet vann alla")
})

test("toDmQuestion pairs a written question with its answer and the wait", () => {
  const q = toDmQuestion(status("HD11811"), status("HD12811"), null)
  assert.equal(q.kind, "fr")
  assert.equal(q.nr, "2025/26:811")
  assert.match(q.text[0]!, /^Svenska folket är bra på att återvinna/)
  assert.equal(q.answer!.days, 7)
  assert.equal(q.answer!.by.name, "Elisabeth Svantesson")
  assert.equal(q.answer!.by.role, "Finansminister")
  assert.match(
    q.answer!.text.at(-1)!,
    /Ärendet bereds för närvarande inom Regeringskansliet\./
  )
})

test("toDmQuestion answers an interpellation with the minister's speech in the debate", () => {
  const ip = status("HD11811")
  ip.dokument.doktyp = "ip"
  const minister = "0899112324519"
  const debate: Debate = {
    id: "d",
    kind: "dm",
    sub: "interpellationsdebatt",
    title: "Svar på interpellation",
    date: "2026-07-01",
    messages: [
      { ...msg(1, "M"), from: minister },
      { ...msg(2, "S"), from: "010392780417" },
      { ...msg(3, "S"), from: "other" },
    ],
  }
  const q = toDmQuestion(ip, null, debate)
  assert.equal(q.answer!.text[0], "Anförande 1")
  assert.equal(q.answer!.speeches, 3)
  assert.deepEqual(
    q.answer!.joined!.map((p) => p.id),
    ["other"]
  )
  assert.equal(q.answer!.days, 49)
})

test("statusFields reads Riksdagen's status lines", () => {
  assert.deepEqual(
    statusFields(
      "<dl><dt>Debatt</dt> <dd>2025-04-23</dd><dt>Beslut</dt> <dd>2025-04-23</dd></dl>"
    ),
    { Debatt: "2025-04-23", Beslut: "2025-04-23" }
  )
})

test("toIndexRow keeps a question's asker, minister and words for search", () => {
  const row = toIndexRow(
    RawListedDoc.parse({
      dok_id: "HD111016",
      rm: "2025/26",
      doktyp: "fr",
      titel: "Transnationellt förtryck",
      undertitel: "Markus Wiechel (SD)",
      datum: "2026-09-10",
      status: "Besvarad",
      summary:
        "Fråga 2025/26:1016 Transnationellt förtryck\n av  Markus Wiechel (SD)\n till Utrikesminister Maria Malmer Stenergard (M)\n Under 2026 har tre församlingar …",
      sokdata: {
        statusrad:
          "<dt>Inlämnad</dt> <dd>2026-09-09</dd><dt>Svarsdatum</dt>  <dd>2026-09-16 </dd>",
      },
      dokintressent: {
        intressent: [
          { roll: "undertecknare", namn: "Markus Wiechel", partibet: "SD" },
          {
            roll: "besvaradav",
            namn: "Utrikesminister Maria Malmer Stenergard",
            partibet: "M",
          },
        ],
      },
    })
  )
  assert.equal(row.preview, "Under 2026 har tre församlingar …")
  assert.equal(row.from_name, "Markus Wiechel (SD)")
  assert.equal(row.to_name, "Maria Malmer Stenergard (M)")
  assert.equal(row.done, "2026-09-16")
  assert.equal(row.people, "Markus Wiechel (SD) Maria Malmer Stenergard (M)")
})

test("ftsQuery makes every word a literal of at least three characters", () => {
  assert.equal(ftsQuery("Gårdsförsäljning"), '"Gårdsförsäljning"')
  assert.equal(ftsQuery('moms "pant" på'), '"moms" "pant"')
  assert.equal(ftsQuery("EU"), null)
})

test("latestPerPair keeps one row per MP and minister", () => {
  const row = (id: string, from: string, to: string) =>
    ({ id, from_id: from, to_id: to }) as IndexRow
  assert.deepEqual(
    latestPerPair([
      row("3", "a", "x"),
      row("2", "a", "x"),
      row("1", "a", "y"),
    ]).map((r) => r.id),
    ["3", "1"]
  )
})

test("toStories leads with votes, then the day's biggest debate and new documents", () => {
  const today = toStories({
    date: "2026-12-09",
    votes: [
      {
        dokId: "HE01FiU1",
        time: "16:02",
        title: "Statens budget 2027",
        vote: {
          totals: { Ja: 175, Nej: 136 },
          byParty: [],
          against: ["S", "V", "MP"],
        },
      },
    ],
    speeches: [
      {
        avsnittsrubrik: "Budget",
        rel_dok_id: "HE01FiU1",
        kammaraktivitet: "ärendedebatt",
      },
      {
        avsnittsrubrik: "Budget",
        rel_dok_id: "HE01FiU1",
        kammaraktivitet: "ärendedebatt",
      },
      {
        avsnittsrubrik: "Annat",
        rel_dok_id: "HE01KU1",
        kammaraktivitet: "ärendedebatt",
      },
    ],
    filed: {
      ip: [
        {
          dok_id: "HE10200",
          titel: "Kycklingraser",
          undertitel: "Rebecka Le Moine (MP)",
        },
      ],
      fr: [],
      prop: [],
    },
  })
  assert.deepEqual(
    today.stories.map((s) => [s.kind, s.detail, s.link?.id]),
    [
      ["vote", "16:02", "HE01FiU1"],
      ["debate", "2 anföranden", "HE01FiU1"],
      ["ip", "1 ny, bl.a. från Rebecka Le Moine (MP)", "HE10200"],
    ]
  )
})

test("htmlParagraphs keeps inline spans in one paragraph", () => {
  assert.deepEqual(
    htmlParagraphs(
      "<p><span>Karin Sundin</span> <span>har frågat mig</span></p><ul><li>Ett</li></ul>"
    ),
    ["Karin Sundin har frågat mig", "Ett"]
  )
})
