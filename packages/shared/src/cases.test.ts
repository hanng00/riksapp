import { test } from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import {
  caseSources,
  firstMotionPerParty,
  partyFirstSpeeches,
  partyTable,
  protocolVotes,
  toCase,
  outcomeSentence,
  dmPair,
  toDmQuestion,
  type VoteFacts,
} from "./cases.ts"
import { voteMargin, voteringId } from "@workspace/domain"
import { documentRows } from "@workspace/riksdagen"
import { RawDocStatus } from "./riksdagen.ts"
import { CasePoint, type Debate, type Message } from "./schemas.ts"
import type { IndexRow } from "@workspace/domain"
import { ftsQuery, latestPerPair, toStories } from "./search.ts"
import { shareLine, voteCard } from "./reading.ts"

// Real records from data.riksdagen.se: SoU24 2024/25 (gårdsförsäljning),
// its proposition and a motion, and written question 2025/26:811 with its answer.
const fixture = (name: string) =>
  readFileSync(new URL(`./fixtures/${name}`, import.meta.url), "utf8")
const raw = (id: string) =>
  RawDocStatus.parse(JSON.parse(fixture(`${id}.json`))).dokumentstatus
// The rules read the model: what the pipeline loads from the same records.
const status = (id: string) => documentRows(raw(id))

/** The model's facts for a report's votes, from Riksdagen's own vote tables. */
const votesOf = (id: string): Map<string, VoteFacts> =>
  new Map(
    raw(id)
      .dokutskottsforslag.filter((p) => p.votering_id)
      .map((p) => {
        const votering_id = voteringId(p.votering_id)!
        const { byParty, totals } = partyTable(p.votering_sammanfattning_html)
        const t = { Ja: 0, Nej: 0, Avstår: 0, Frånvarande: 0, ...totals }
        return [
          votering_id,
          {
            fact: { votering_id, ...t, ...voteMargin(t) },
            parties: byParty.map(({ party, ...n }) => ({
              votering_id,
              parti: party,
              ...n,
              line: null,
            })),
          },
        ]
      })
  )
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
  const point = raw("HC01SoU24").dokutskottsforslag[0]!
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
      // Reported on this round, so it can't move the deciding vote.
      notes: [
        "John E Weinerhall (M) anmälde att han avsett att avstå från att rösta men markerats ha röstat ja.",
      ],
    },
  ])
  assert.deepEqual(votes.get("1")!.notes, [
    "Helena Lindahl (C) anmälde att hon avsett att avstå från att rösta men markerats ha röstat ja.",
  ])
  assert.equal(votes.get("2")!.preliminary[0]!.winner, "res. 3")
  assert.equal(protocolVotes(protocol, "KU1").size, 0)
})

test("protocolVotes keeps corrections of the vote on a point's reasons apart", () => {
  // HD09116, NU22 punkt 1: the substance, then "Motiveringen".
  const votes = protocolVotes(
    [
      "NU22 Lag om offentlig säljverksamhet",
      "Punkt 1",
      "Votering:",
      "200 för utskottet",
      "148 för res. 1",
      "Malcolm Momodou Jallow (-) anmälde att han avsett att rösta nej men markerats ha röstat ja.",
      "Motiveringen:",
      "Votering:",
      "177 för utskottet",
      "Camilla Hansén (MP) anmälde att hon avsett att avstå från att rösta men markerats ha röstat ja.",
    ].join("\n"),
    "NU22"
  )
  assert.deepEqual(votes.get("1")!.notes, [
    "Malcolm Momodou Jallow (-) anmälde att han avsett att rösta nej men markerats ha röstat ja.",
  ])
})

test("protocolVotes finds a report whose title is broken over lines", () => {
  // HD0936 has its long titles broken at soft hyphens, as here.
  const votes = protocolVotes(
    [
      "UbU4 Skärpta krav i kommunal vuxenutbildning i svenska för i",
      "\u00ad",
      "nvandrare",
      "Punkt 1",
      "Kammaren biföll utskottets förslag.",
      "Punkt 2",
      "Votering:",
      "154 för utskottet",
      "Ilyas Hassan (V) anmälde att han avsett att avstå från att rösta men markerats ha röstat ja.",
      "§",
      "17",
      "Anmälan om granskningsrapport",
      "Förste vice talmannen anmälde att följande granskningsrapport hade kommit in:",
    ].join("\n"),
    "UbU4"
  )
  assert.deepEqual([...votes.keys()], ["2"])
  assert.equal(votes.get("2")!.notes.length, 1)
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
    votes: votesOf("HC01SoU24"),
    today: "2026-12-17",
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
  // 154 Ja to 129 Nej, with 47 away: more than the margin, but paired off
  // (kvittning). Counted with their parties, they could not have turned it.
  assert.equal(p1.voteId, "E56351C7-1C1C-41CC-92D0-BA7B7FDA4AAE")
  assert.deepEqual(p1.margin, { margin: 25, absentCouldChange: false })
  // M, KD, L and SD won; a margin of 25 is small enough that any of them
  // switching sides would have turned it.
  assert.deepEqual(p1.outcome, {
    coalition: ["SD", "M", "KD", "L"],
    deciding: ["SD", "M", "KD", "L"],
    abstentionDeciding: [],
  })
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

test("toCase: a decision day still ahead is not 'Beslutat'", () => {
  const input = {
    report: status("HC01SoU24"),
    propositions: [],
    motions: [],
    debate: null,
    protocolText: null,
    committee: "Socialutskottet",
    votes: new Map(),
  }
  // SoU24 was decided ons 23 apr 2025.
  assert.equal(toCase({ ...input, today: "2025-04-22" }).decided, null)
  assert.equal(toCase({ ...input, today: "2025-04-23" }).decided, "2025-04-23")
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

test("dmPair names the minister who answered, not the one first asked", () => {
  const q = status("HD11811")
  const answered = q.intressent.find((p) => p.roll === "besvaradav")!
  q.intressent = [
    { ...answered, roll: "stalldtill", intressent_id: "x", namn: "Annan" },
    ...q.intressent,
  ]
  assert.equal(dmPair(q).minister.id, answered.intressent_id)
})

test("toDmQuestion leaves out a stylesheet stored before the answer", () => {
  const answer = status("HD12811")
  const clean = toDmQuestion(status("HD11811"), answer, null).answer!.text
  answer.dokument.text = `div.dok {max-width: 520px;}\nli.wdlist, p {\nfont-family:verdana;\n}\n${answer.dokument.text}`
  assert.deepEqual(
    toDmQuestion(status("HD11811"), answer, null).answer!.text,
    clean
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

test("ftsQuery makes every word a literal of at least three characters", () => {
  assert.equal(ftsQuery("Gårdsförsäljning"), '"Gårdsförsäljning"')
  assert.equal(ftsQuery('moms "pant" på'), '"moms" "pant"')
  assert.equal(ftsQuery("EU"), null)
})

test("ftsQuery keeps a hyphenated word whole: a-kassa is not -kassan", () => {
  // Split on the hyphen, "a-kassa" searched "kassa" and found Försäkringskassan.
  assert.equal(ftsQuery("a-kassa"), '"a-kassa"')
  assert.equal(
    ftsQuery("EU-val och e-legitimation"),
    '"EU-val" "och" "e-legitimation"'
  )
  // A hyphen on its own, or at a word's edge, is no part of a word.
  assert.equal(ftsQuery("moms - pant"), '"moms" "pant"')
  assert.equal(ftsQuery("-kassa"), '"kassa"')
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

test("a case point cached before vote ids existed still reads, without a vote", () => {
  const old = {
    punkt: "1",
    title: "",
    proposal: "",
    voted: true,
    against: null,
    winner: "utskottet",
    totals: {},
    byParty: [],
    preliminary: [],
    notes: [],
  }
  assert.deepEqual(
    {
      voteId: CasePoint.parse(old).voteId,
      margin: CasePoint.parse(old).margin,
    },
    { voteId: null, margin: null }
  )
})

test("outcomeSentence: a neutral line, only when a party decided the vote", () => {
  const coalition = ["M", "KD", "L", "SD"]
  assert.equal(
    outcomeSentence({ coalition, deciding: [], abstentionDeciding: ["SD"] }),
    "Vann med M, KD, L och SD. SD:s nedlagda röster avgjorde."
  )
  assert.equal(
    outcomeSentence({
      coalition: ["C", "KD", "L", "M"],
      deciding: [],
      abstentionDeciding: ["SD", "V"],
    }),
    "Vann med C, KD, L och M. SD:s och V:s nedlagda röster avgjorde var för sig."
  )
  assert.equal(
    outcomeSentence({ coalition, deciding: ["SD"], abstentionDeciding: [] }),
    "Vann med M, KD, L och SD. SD:s röster avgjorde."
  )
  assert.equal(
    outcomeSentence({
      coalition,
      deciding: ["M", "SD"],
      abstentionDeciding: [],
    }),
    "Vann med M, KD, L och SD. M eller SD hade ensamt kunnat vända utfallet."
  )
  assert.equal(
    outcomeSentence({ coalition, deciding: coalition, abstentionDeciding: [] }),
    "Vann med M, KD, L och SD. Vilket av partierna som helst hade kunnat vända utfallet."
  )
  assert.equal(
    outcomeSentence({
      coalition: ["S"],
      deciding: ["S"],
      abstentionDeciding: [],
    }),
    "Vann med S. S:s röster avgjorde."
  )
  assert.equal(
    outcomeSentence({ coalition, deciding: [], abstentionDeciding: [] }),
    null,
    "nothing decided it alone: no line"
  )
  assert.equal(outcomeSentence(null), null)
})

test("shareLine: who wanted what and whether they got it, in one line", () => {
  const c = toCase({
    report: status("HC01SoU24"),
    propositions: [],
    motions: [],
    debate: null,
    protocolText: null,
    committee: "Socialutskottet",
    votes: votesOf("HC01SoU24"),
    today: "2026-12-17",
  })
  const card = shareLine(c)
  assert.equal(
    card.title,
    "Småskalig gårdsförsäljning av alkoholdrycker tillåts"
  )
  assert.match(
    card.text,
    /^Regeringen fick igenom sitt förslag om regeringens lagförslag, 154–129\.$/
  )
  // A point of its own: that point, not the closest one.
  const p = c.points.find((x) => x.punkt !== c.points[0]!.punkt && x.voteId)
  if (p) assert.match(shareLine(c, p.punkt).text, new RegExp(p.title.slice(1)))
  // Nothing voted: just the headline.
  assert.deepEqual(shareLine({ ...c, points: [] }), {
    title: card.title,
    text: card.title,
  })
})

test("voteCard: the score first, the winning side first, each party's votes on its side", () => {
  const c = toCase({
    report: status("HC01SoU24"),
    propositions: [],
    motions: [],
    debate: null,
    protocolText: null,
    committee: "Socialutskottet",
    votes: votesOf("HC01SoU24"),
    today: "2026-12-17",
  })
  const card = voteCard(c)!
  assert.equal(card.punkt, "1")
  assert.deepEqual([card.won.votes, card.lost.votes], [154, 129])
  assert.equal(
    card.line,
    "Småskalig gårdsförsäljning av alkoholdrycker tillåts"
  )
  assert.equal(card.ref, "SoU24 punkt 1")
  // Seated left to right; a party is on the side most of it voted for.
  assert.deepEqual(
    card.won.parties.map((p) => p.party),
    ["KD", "L", "M", "SD"].sort(
      (a, b) =>
        ["V", "S", "MP", "C", "L", "KD", "M", "SD"].indexOf(a) -
        ["V", "S", "MP", "C", "L", "KD", "M", "SD"].indexOf(b)
    )
  )
  assert.ok(card.lost.parties.some((p) => p.party === "S" && p.votes > 0))
  // Nothing voted: no card.
  assert.equal(voteCard({ ...c, points: [] }), null)
})
