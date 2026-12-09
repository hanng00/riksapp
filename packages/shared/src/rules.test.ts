import { test } from "node:test"
import assert from "node:assert/strict"
import {
  decodeEntities,
  spansSummerBreak,
  chatId,
  isRebel,
  partyLine,
  speechParagraphs,
  threadReplies,
} from "./rules.ts"
import {
  beteckningOf,
  parseSpeechDoc,
  riksmotenToRun,
  riksmoteFor,
} from "./riksdagen.ts"
import { chamberVotes, toDebates } from "./mappers.ts"

test("threadReplies: replies answer the main speech, traded replies answer each other", () => {
  const t = threadReplies([
    { nr: 1, from: "a", replik: false },
    { nr: 2, from: "b", replik: true }, // b → a's main speech
    { nr: 3, from: "a", replik: true }, // a answers b
    { nr: 4, from: "b", replik: true }, // b answers a's reply
    { nr: 5, from: "c", replik: false },
    { nr: 6, from: "a", replik: true }, // a → c's main speech
  ])
  assert.deepEqual(
    [...t],
    [
      [1, null],
      [2, 1],
      [3, 2],
      [4, 3],
      [5, null],
      [6, 5],
    ]
  )
})

test("speechParagraphs strips salutation and stage directions", () => {
  const r = speechParagraphs(
    "<p>Herr talman! Hej&nbsp;där.</p><p>(Applåder)</p><p>Slut.</p>"
  )
  assert.deepEqual(r, { paras: ["Hej där.", "Slut."], applause: true })
  assert.deepEqual(
    speechParagraphs(
      "<p>Svar.</p><p>(ANDRE VICE TALMANNEN: Det är alltså Marie Olsson som har ställt interpellationen.)</p>"
    ).paras,
    ["Svar."]
  )
})

test("partyLine and isRebel", () => {
  const line = partyLine({ Ja: 40, Nej: 2, Frånvarande: 60 })
  assert.equal(line, "Ja")
  assert.equal(isRebel("Nej", line), true)
  assert.equal(isRebel("Frånvarande", line), false)
  assert.equal(partyLine({ Frånvarande: 10 }), null)
})

test("riksmoteFor", () => {
  assert.equal(riksmoteFor(new Date("2026-12-09")), "2026/27")
  assert.equal(riksmoteFor(new Date("2025-05-14")), "2024/25")
})

test("riksmotenToRun: the current one, plus earlier ones not yet indexed", () => {
  const now = new Date("2026-12-09")
  assert.deepEqual(riksmotenToRun(now, []), ["2026/27", "2025/26", "2024/25"])
  assert.deepEqual(riksmotenToRun(now, ["2025/26"]), ["2026/27", "2024/25"])
  assert.deepEqual(riksmotenToRun(now, ["2026/27", "2025/26", "2024/25"]), [
    "2026/27",
  ])
  assert.deepEqual(riksmotenToRun(new Date("2000-01-05"), []), [
    "1999/00",
    "1998/99",
    "1997/98",
  ])
})

test("chatId is stable and differs per heading", () => {
  assert.equal(
    chatId("HC09103", "Besöksnäring"),
    chatId("HC09103", "Besöksnäring")
  )
  assert.notEqual(chatId("HC09103", "A"), chatId("HC09103", "B"))
  assert.match(chatId("HC09103", "A"), /^HC09103-[0-9a-z]+$/)
})

test("parseSpeechDoc reads the XML Riksdagen sometimes sends for /json", () => {
  const xml = `<anforande><dok_id>HD09156</dok_id><dok_datum>2026-08-12 00:00:00</dok_datum>
<avsnittsrubrik>Tandvård</avsnittsrubrik><kammaraktivitet>ärendedebatt</kammaraktivitet>
<anforande_nummer>177</anforande_nummer><talare>Anna A (C)</talare><parti>C</parti>
<anforandetext>&lt;p&gt;Fru talman! Hej.&lt;/p&gt;</anforandetext><intressent_id>1</intressent_id>
<rel_dok_id></rel_dok_id><replik>Y</replik></anforande>`
  const { anforande } = parseSpeechDoc(xml)
  assert.equal(anforande.anforande_nummer, 177)
  assert.equal(anforande.anforandetext, "<p>Fru talman! Hej.</p>")
  assert.equal(anforande.rel_dok_id, null)
})

test("chamberVotes counts the matter itself per point and party", () => {
  const row = (
    punkt: string,
    parti: string,
    rost: "Ja" | "Nej",
    avser = "sakfrågan"
  ) => ({ dok_id: "HD01SoU40", punkt, parti, rost, avser })
  const votes = chamberVotes([
    row("2", "S", "Ja"),
    row("1", "S", "Ja"),
    row("1", "M", "Nej"),
    row("1", "M", "Ja", "motivreservation"),
  ])
  assert.deepEqual(
    votes.map((v) => v.punkt),
    ["1", "2"]
  )
  assert.deepEqual(votes[0]!.totals, { Ja: 1, Nej: 1 })
  assert.deepEqual(votes[0]!.byParty, { S: { Ja: 1 }, M: { Nej: 1 } })
  assert.equal(beteckningOf("HD01SoU40"), "SoU40")
})

test("toDebates groups speeches by protocol and heading, skipping non-debates", () => {
  const speech = (nr: number, heading: string, activity: string | null) => ({
    dok_id: "HC09134",
    dok_datum: "2025-06-17 00:00:00",
    avsnittsrubrik: heading,
    kammaraktivitet: activity,
    anforande_nummer: nr,
    talare: "Anna A (C)",
    parti: "C",
    intressent_id: "1",
    rel_dok_id: "HC01KrU11",
    replik: "N" as const,
    anforandetext: "<p>Hej.</p>",
  })
  const debates = toDebates([
    speech(2, "Fritid", "ärendedebatt"),
    speech(1, "Fritid", "ärendedebatt"),
    speech(3, "Tandvård", "ärendedebatt"),
    speech(4, "Upprop", null),
  ])
  assert.equal(debates.length, 2)
  assert.deepEqual(
    debates[0]!.messages.map((m) => m.nr),
    [1, 2]
  )
  assert.equal(debates[0]!.bet, "HC01KrU11")
})

test("spansSummerBreak: a wait from June to August ran over the break", () => {
  assert.equal(spansSummerBreak("2026-06-17", "2026-08-11"), true)
  assert.equal(spansSummerBreak("2026-05-13", "2026-05-20"), false)
})

test("decodeEntities handles Swedish letters in either case", () => {
  assert.equal(
    decodeEntities("f&ouml;rslag &Aring;r&#160;1"),
    "förslag År\u00a01"
  )
})
