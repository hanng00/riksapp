import assert from "node:assert/strict"
import { test } from "node:test"
import { voteFacts, type DocumentRows, type RostRow } from "@workspace/domain"
import { migrate } from "./migrate.ts"
import {
  changedReports,
  decidedMotions,
  constituencies,
  constituencyMembers,
  pointLines,
  datedPartyLines,
  decidedReports,
  indexedText,
  relatedReports,
  loadedFiles,
  votesBuiltOn,
  memberLines,
  latestGovernmentDocs,
  nextDecisionDay,
  plannedReports,
  partyLines,
  readDocuments,
  reportTitles,
  reportVotes,
  voteDetail,
  voteFacts as readVoteFacts,
} from "./read.ts"
import { memoryDatabase } from "./sqlite.test-helper.ts"
import {
  runBatched,
  writeDocument,
  writeSourceFile,
  writeVote,
} from "./write.ts"

test("migrate applies each migration once", async () => {
  const db = memoryDatabase()
  assert.deepEqual(await migrate(db), [
    "0001_model.sql",
    "0002_facts.sql",
    "0003_search.sql",
  ])
  assert.deepEqual(await migrate(db), [])
})

const doc = (titel: string): DocumentRows => ({
  dokument: {
    dok_id: "HC01SoU24",
    rm: "2024/25",
    doktyp: "bet",
    beteckning: "SoU24",
    organ: "SoU",
    titel,
    subtitel: "",
    mottagare: "",
    datum: "2025-04-10",
    status: "",
    text: null,
  },
  aktivitet: [
    {
      dok_id: "HC01SoU24",
      ordning: 0,
      kod: "BES",
      namn: "Beslutad",
      datum: "2025-04-23",
    },
  ],
  uppgift: [{ dok_id: "HC01SoU24", kod: "notis", text: "<p>Ja.</p>" }],
  intressent: [],
  referens: [
    {
      dok_id: "HC01SoU24",
      ordning: 0,
      referenstyp: "behandlar",
      ref_dok_id: "HC0386",
      ref_dok_typ: "prop",
      ref_dok_rm: "2024/25",
      ref_dok_bet: "86",
      ref_dok_titel: "",
      ref_dok_subtitel: "",
    },
  ],
  forslag: [],
  utskottsforslag: [],
  motforslag: [],
})

const searchRow = (title: string) => ({
  id: "HC01SoU24",
  rm: "2024/25",
  kind: "bet" as const,
  title,
  preview: title,
  summary: "",
  people: "",
  date: "2025-04-10",
  done: null,
  from_id: null,
  from_name: null,
  to_id: null,
  to_name: null,
})

test("writeDocument is idempotent and keeps search in step", async () => {
  const db = memoryDatabase()
  await migrate(db)
  await runBatched(
    db,
    writeDocument(db, doc("Gårdsförsäljning"), searchRow("Gårdsförsäljning"))
  )
  await runBatched(
    db,
    writeDocument(
      db,
      doc("Gårdsförsäljning av vin"),
      searchRow("Gårdsförsäljning av vin")
    )
  )
  const count = (sql: string) => (db.raw.prepare(sql).get() as { n: number }).n
  assert.equal(count("SELECT count(*) n FROM dokument"), 1)
  assert.equal(count("SELECT count(*) n FROM dok_referens"), 1)
  assert.equal(count("SELECT count(*) n FROM docs"), 1)
  const hits = db.raw
    .prepare(
      "SELECT d.title FROM docs_fts JOIN docs d ON d.rowid = docs_fts.rowid WHERE docs_fts MATCH ?"
    )
    .all('"försäljning av"')
  assert.deepEqual(
    hits.map((h) => (h as { title: string }).title),
    ["Gårdsförsäljning av vin"]
  )
})

test("writeVote stores the vote and its facts; voteDetail reads them back", async () => {
  const db = memoryDatabase()
  await migrate(db)
  const rost: RostRow[] = [
    {
      votering_id: "v1",
      intressent_id: "a",
      namn: "A",
      parti: "S",
      valkrets: "",
      rost: "Nej",
    },
    {
      votering_id: "v1",
      intressent_id: "b",
      namn: "B",
      parti: "S",
      valkrets: "",
      rost: "Ja",
    },
    {
      votering_id: "v1",
      intressent_id: "c",
      namn: "C",
      parti: "S",
      valkrets: "",
      rost: "Nej",
    },
    {
      votering_id: "v1",
      intressent_id: "d",
      namn: "D",
      parti: "M",
      valkrets: "",
      rost: "Frånvarande",
    },
  ]
  const vote = {
    votering: {
      votering_id: "v1",
      rm: "2024/25",
      beteckning: "SoU24",
      punkt: "1",
      avser: "sakfrågan",
      datum: "2025-04-23",
    },
    rost,
    ...voteFacts(rost),
  }
  await runBatched(db, writeVote(db, vote))
  await runBatched(db, writeVote(db, vote))
  const detail = await voteDetail(db, "v1")
  assert.ok(detail)
  assert.deepEqual(detail.fact, {
    votering_id: "v1",
    Ja: 1,
    Nej: 2,
    Avstår: 0,
    Frånvarande: 1,
    margin: 1,
    absentCouldChange: true,
  })
  assert.equal(detail.members.length, 4)
  assert.deepEqual(
    detail.deviations.map((d) => d.intressent_id),
    ["b"]
  )
  assert.deepEqual(
    detail.parties.map((p) => [p.parti, p.line]),
    [
      ["M", null],
      ["S", "Nej"],
    ]
  )
  assert.equal(await voteDetail(db, "nope"), null)
})

test("loadedFiles reads what was recorded, and is empty before migrating", async () => {
  const db = memoryDatabase()
  assert.equal((await loadedFiles(db)).size, 0)
  await migrate(db)
  await runBatched(
    db,
    writeSourceFile(db, {
      file: "votering-202425.json.zip",
      dataset: "votering",
      rm: "2024/25",
      updated: "2026-11-03 06:52:29",
      raw_key: "raw/x",
      rows: 656,
      rejected: [],
      loaded_at: "2026-12-10T03:30:00Z",
    })
  )
  assert.equal(
    (await loadedFiles(db)).get("votering-202425.json.zip"),
    "2026-11-03 06:52:29"
  )
})

test("votesBuiltOn: the day the newest vote file we hold was built", async () => {
  const db = memoryDatabase()
  await migrate(db)
  assert.equal(await votesBuiltOn(db), null)
  const file = (name: string, dataset: string, updated: string) =>
    writeSourceFile(db, {
      file: name,
      dataset,
      rm: "2026/27",
      updated,
      raw_key: "raw/x",
      rows: 1,
      rejected: [],
      loaded_at: "2026-12-17T03:30:00Z",
    })
  await runBatched(db, [
    ...file("votering-202526.json.zip", "votering", "2026-08-20 06:00:00"),
    ...file("votering-202627.json.zip", "votering", "2026-12-15 21:10:00"),
    // Another dataset built later says nothing about the votes.
    ...file("bet-2026-.json.zip", "bet", "2026-12-17 05:00:00"),
  ])
  assert.equal(await votesBuiltOn(db), "2026-12-15")
})

test("readDocuments gives back what writeDocument stored, in Riksdagen's order", async () => {
  const db = memoryDatabase()
  await migrate(db)
  const point = (punkt: string) => ({
    dok_id: "HC01SoU24",
    punkt,
    rubrik: `Punkt ${punkt}`,
    forslag: "",
    beslutstyp: "röstning",
    motforslag_nummer: "",
    motforslag_partier: "",
    votering_id: `V${punkt}`,
    vinnare: "utskottet",
  })
  const stored = {
    ...doc("Gårdsförsäljning"),
    intressent: [
      {
        dok_id: "HC01SoU24",
        ordning: 0,
        roll: "undertecknare",
        intressent_id: "1",
        namn: "A",
        partibet: "S",
      },
    ],
    utskottsforslag: [point("1"), point("2"), point("10")],
  }
  await runBatched(db, writeDocument(db, stored, null))
  const read = await readDocuments(db, ["HC01SoU24", "missing"])
  assert.deepEqual([...read.keys()], ["HC01SoU24"])
  // node:sqlite rows have no prototype; compare plain values.
  assert.deepEqual(structuredClone(read.get("HC01SoU24")), stored)
})

test("voteFacts reads each vote's facts and parties by id", async () => {
  const db = memoryDatabase()
  await migrate(db)
  const rost: RostRow[] = [
    {
      votering_id: "V1",
      intressent_id: "a",
      namn: "A",
      parti: "S",
      valkrets: "",
      rost: "Ja",
    },
    {
      votering_id: "V1",
      intressent_id: "b",
      namn: "B",
      parti: "M",
      valkrets: "",
      rost: "Nej",
    },
  ]
  const votering = {
    votering_id: "V1",
    rm: "2024/25",
    beteckning: "SoU24",
    punkt: "1",
    avser: "sakfrågan",
    datum: "2025-04-23",
  }
  await runBatched(db, writeVote(db, { votering, rost, ...voteFacts(rost) }))
  const facts = await readVoteFacts(db, ["V1", "V2"])
  assert.deepEqual([...facts.keys()], ["V1"])
  const { fact, parties } = voteFacts(rost)
  assert.deepEqual(facts.get("V1"), {
    fact,
    parties: parties.toSorted((a, b) => a.parti.localeCompare(b.parti)),
  })
})

test("partyLines: each party's line per vote, with its report, and no members without a party", async () => {
  const db = memoryDatabase()
  await migrate(db)
  const rost: RostRow[] = [
    {
      votering_id: "V1",
      intressent_id: "a",
      namn: "A",
      parti: "S",
      valkrets: "",
      rost: "Ja",
    },
    {
      votering_id: "V1",
      intressent_id: "b",
      namn: "B",
      parti: "M",
      valkrets: "",
      rost: "Nej",
    },
    {
      votering_id: "V1",
      intressent_id: "c",
      namn: "C",
      parti: "-",
      valkrets: "",
      rost: "Nej",
    },
    {
      votering_id: "V1",
      intressent_id: "d",
      namn: "D",
      parti: "V",
      valkrets: "",
      rost: "Frånvarande",
    },
  ]
  const votering = {
    votering_id: "V1",
    rm: "2024/25",
    beteckning: "SoU24",
    punkt: "1",
    avser: "sakfrågan",
    datum: "2025-04-23",
  }
  await runBatched(db, writeVote(db, { votering, rost, ...voteFacts(rost) }))
  const lines = (await partyLines(db))
    .map((l) => ({ ...l }))
    .sort((a, b) => a.parti.localeCompare(b.parti))
  assert.deepEqual(lines, [
    { votering_id: "V1", beteckning: "SoU24", parti: "M", line: "Nej" },
    { votering_id: "V1", beteckning: "SoU24", parti: "S", line: "Ja" },
  ])
})

test("memberLines: the member's party line per vote, and whether they deviated", async () => {
  const db = memoryDatabase()
  await migrate(db)
  const rost: RostRow[] = [
    {
      votering_id: "V1",
      intressent_id: "a",
      namn: "A",
      parti: "S",
      valkrets: "",
      rost: "Ja",
    },
    {
      votering_id: "V1",
      intressent_id: "b",
      namn: "B",
      parti: "S",
      valkrets: "",
      rost: "Nej",
    },
    {
      votering_id: "V1",
      intressent_id: "c",
      namn: "C",
      parti: "S",
      valkrets: "",
      rost: "Nej",
    },
    {
      votering_id: "V1",
      intressent_id: "d",
      namn: "D",
      parti: "-",
      valkrets: "",
      rost: "Ja",
    },
  ]
  const votering = {
    votering_id: "V1",
    rm: "2024/25",
    beteckning: "SoU24",
    punkt: "1",
    avser: "sakfrågan",
    datum: "2025-04-23",
  }
  await runBatched(db, writeVote(db, { votering, rost, ...voteFacts(rost) }))
  assert.deepEqual(Object.fromEntries(await memberLines(db, "a")), {
    V1: { line: "Nej", deviated: true },
  })
  assert.deepEqual(Object.fromEntries(await memberLines(db, "b")), {
    V1: { line: "Nej", deviated: false },
  })
  assert.deepEqual(Object.fromEntries(await memberLines(db, "d")), {
    V1: { line: null, deviated: false },
  })
  assert.equal((await memberLines(db, "nobody")).size, 0)
})

test("v1 reads: changed reports, the next decision day, votes and titles", async () => {
  const db = memoryDatabase()
  await migrate(db)
  const insert = (id: string, date: string, done: string | null) =>
    db
      .prepare(
        `INSERT INTO docs (id, rm, kind, title, preview, summary, people, date, done)
         VALUES (?, '2026/27', 'bet', ?, ?, '', '', ?, ?)`
      )
      .bind(id, `T ${id}`, `P ${id}`, date, done)
      .all()
  const dokument = (id: string, beteckning: string, organ: string) =>
    db
      .prepare(
        `INSERT INTO dokument (dok_id, rm, doktyp, beteckning, organ, titel, subtitel, mottagare, datum, status)
         VALUES (?, '2026/27', '', ?, ?, '', '', '', '', '')`
      )
      .bind(id, beteckning, organ)
      .all()
  await insert("HE01FiU1", "2026-12-01", "2026-12-09") // decided in the week
  await insert("HE01SoU1", "2026-12-10", "2026-12-15") // published in the week
  await insert("HE01KU1", "2026-12-10", "2026-12-15")
  await insert("HE01JuU3", "2026-11-01", "2026-11-20") // before it
  await dokument("HE01FiU1", "FiU1", "FiU")
  await dokument("HE01SoU1", "SoU1", "SoU")
  await dokument("HE01KU1", "KU1", "KU")
  await dokument("HE01JuU7", "JuU7", "JuU")
  const changed = await changedReports(db, "2026-12-06", "2026-12-12")
  assert.deepEqual(changed.map((r) => r.id).sort(), [
    "HE01FiU1",
    "HE01KU1",
    "HE01SoU1",
  ])
  assert.deepEqual(await nextDecisionDay(db, "2026-12-12"), {
    date: "2026-12-15",
    reports: 2,
  })
  assert.equal(await nextDecisionDay(db, "2026-12-20"), null)
  // Planned weeks ahead: the day is an activity before it is `done`.
  await insert("HE01JuU7", "2026-11-19", null)
  await db.raw.exec(
    `INSERT INTO dok_aktivitet VALUES ('HE01JuU7', 1, 'BES', 'Beslut', '2027-01-20'), ('HE01FiU1', 1, 'BES', 'Beslut', '2027-01-20')`
  )
  await db.raw.exec(
    `INSERT INTO dok_referens VALUES
       ('HE01JuU7', 1, 'behandlar', 'HE0214', 'mot', '2026/27', '14', '', ''),
       ('HE01FiU1', 1, 'behandlar', 'HE0215', 'mot', '2026/27', '15', '', ''),
       ('HE01FiU1', 2, 'behandlar', 'HE0216', 'mot', '2026/27', '16', '', '')`
  )
  assert.deepEqual(
    (await plannedReports(db, "2026-12-14")).map((r) => ({ ...r })),
    [
      {
        id: "HE01KU1",
        title: "P HE01KU1",
        organ: "KU",
        date: "2026-12-15",
        motions: 0,
      },
      {
        id: "HE01SoU1",
        title: "P HE01SoU1",
        organ: "SoU",
        date: "2026-12-15",
        motions: 0,
      },
      {
        id: "HE01JuU7",
        title: "P HE01JuU7",
        organ: "JuU",
        date: "2027-01-20",
        motions: 1,
      },
    ]
  )
  // The motions of what is decided, not of what is only planned.
  await db.raw.exec(
    `INSERT INTO utskottsforslag VALUES
       ('HE01FiU1', '1', '', 'Riksdagen bifaller motion 2026/27:15 av A B (S).', 'röstning', '', '', NULL, 'utskottet'),
       ('HE01FiU1', '2', '', 'Riksdagen avslår motion 2026/27:16 av A B (S).', 'röstning', '', '', NULL, 'utskottet')`
  )
  const [handled, ...others] = await decidedMotions(db, "2026-12-14")
  assert.deepEqual(others, [])
  assert.equal(handled!.done, "2026-12-09")
  assert.deepEqual(handled!.motions.sort(), ["HE0215", "HE0216"])
  assert.deepEqual(handled!.proposals, [
    "Riksdagen bifaller motion 2026/27:15 av A B (S).",
  ])
  // Newest first, and only what a committee is given.
  for (const [id, nr, date] of [
    ["HE0325", "25", "2026-12-22"],
    ["HE0334", "34", "2026-12-21"],
    ["HE039", "9", "2026-12-22"],
    ["HE031d1", "1", "2026-12-23"],
  ] as const) {
    await db.raw.exec(
      `INSERT INTO docs (id, rm, kind, title, preview, summary, people, date)
       VALUES ('${id}', '2026/27', 'prop', '', '', '', '', '${date}')`
    )
    await dokument(id, nr, "")
    if (id !== "HE031d1")
      await db.raw.exec(
        `INSERT INTO dok_uppgift VALUES ('${id}', 'tilldelat', 'Finansutskottet')`
      )
  }
  assert.deepEqual(await latestGovernmentDocs(db, 2), ["HE039", "HE0325"])
  assert.equal(
    (await reportTitles(db, ["HE01FiU1"])).get("HE01FiU1"),
    "P HE01FiU1"
  )

  const rost: RostRow[] = [
    {
      votering_id: "V1",
      intressent_id: "a",
      namn: "A",
      parti: "S",
      valkrets: "",
      rost: "Ja",
    },
    {
      votering_id: "V1",
      intressent_id: "b",
      namn: "B",
      parti: "M",
      valkrets: "",
      rost: "Nej",
    },
  ]
  const votering = {
    votering_id: "V1",
    rm: "2026/27",
    beteckning: "FiU1",
    punkt: "2",
    avser: "sakfrågan",
    datum: "2026-12-09",
  }
  await runBatched(db, writeVote(db, { votering, rost, ...voteFacts(rost) }))
  assert.deepEqual(
    [...(await reportVotes(db, [{ rm: "2026/27", beteckning: "FiU1" }]))],
    [["2026/27|FiU1", ["V1"]]]
  )
  const dated = await datedPartyLines(db, "FiU")
  assert.deepEqual(dated.map((l) => [l.parti, l.rm, l.punkt, l.datum]).sort(), [
    ["M", "2026/27", "2", "2026-12-09"],
    ["S", "2026/27", "2", "2026-12-09"],
  ])
})

test("v1 reads: a constituency's members, their breaks, and lines per point", async () => {
  const db = memoryDatabase()
  await migrate(db)
  const rost: RostRow[] = [
    { votering_id: "V1", intressent_id: "a", namn: "Anna", parti: "S", valkrets: "Uppsala län", rost: "Ja" },
    { votering_id: "V1", intressent_id: "b", namn: "Bo", parti: "S", valkrets: "Uppsala län", rost: "Nej" },
    { votering_id: "V1", intressent_id: "c", namn: "Cia", parti: "S", valkrets: "Uppsala län", rost: "Ja" },
    { votering_id: "V1", intressent_id: "d", namn: "Dan", parti: "M", valkrets: "Gotlands län", rost: "Nej" },
  ]
  const votering = { votering_id: "V1", rm: "2026/27", beteckning: "SoU3", punkt: "2", avser: "sakfrågan", datum: "2026-11-25" }
  await runBatched(db, writeVote(db, { votering, rost, ...voteFacts(rost) }))
  assert.deepEqual(await constituencies(db), ["Gotlands län", "Uppsala län"])
  const { members, breaks } = await constituencyMembers(db, "Uppsala län", "2025-12-01")
  assert.deepEqual(
    members.map((m) => [m.namn, m.parti, m.present]),
    [
      ["Anna", "S", 1],
      ["Bo", "S", 1],
      ["Cia", "S", 1],
    ]
  )
  assert.deepEqual(
    breaks.map((b) => [b.intressent_id, b.rost, b.line, b.beteckning, b.punkt]),
    [["b", "Nej", "Ja", "SoU3", "2"]]
  )
  const lines = await pointLines(db, [{ rm: "2026/27", beteckning: "SoU3", punkt: "2" }])
  assert.deepEqual(
    lines.map((l) => [l.parti, l.line]).sort(),
    [
      ["M", "Nej"],
      ["S", "Ja"],
    ]
  )
})

test("relatedReports: the same committee's decided reports that match, not itself", async () => {
  const db = memoryDatabase()
  await migrate(db)
  for (const [id, title, done] of [
    ["HC01SoU24", "Gårdsförsäljning av alkohol", "2025-04-23"],
    ["HB01SoU3", "Alkohol och tobak", "2024-03-01"],
    ["HB01SoUxx3", "Alkohol i ett annat utskott", "2024-03-01"],
    ["HD01SoU9", "Alkohol, inte beslutat än", "2099-01-01"],
    ["HB01JuU3", "Alkohol i trafiken", "2024-03-01"],
  ])
    db.raw
      .prepare(
        `INSERT INTO docs (id, rm, kind, title, preview, summary, people, date, done)
         VALUES (?, '', 'bet', ?, '', '', '', '', ?)`
      )
      .run(id!, title!, done!)
  const fts = '{title preview} : ("alkohol")'
  const hits = await relatedReports(
    db,
    { id: "HC01SoU24", fts, utskott: "SoU" },
    "2025-05-01",
    4
  )
  assert.deepEqual(
    hits.map((h) => h.id),
    ["HB01SoU3"]
  )
  assert.equal(await indexedText(db, "HB01SoU3"), "Alkohol och tobak ")
  assert.deepEqual(
    (await decidedReports(db, "2025-01-01", "2025-05-01")).map((r) => r.id),
    ["HC01SoU24"]
  )
})
