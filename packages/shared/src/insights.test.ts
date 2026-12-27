import { test } from "node:test"
import assert from "node:assert/strict"
import { firstSentence, reservationStances, whyLines } from "./insights.ts"
import type { CasePoint } from "./schemas.ts"

// The shape of a betänkande's HTML around its reservations, trimmed from
// data.riksdagen.se/dokument/HD01AU6.html.
const html = `
<p class="R3"><span>Reservationer</span></p>
<p class="Reservationsrubrik"><span>1.</span></p>
<p><span>Riksrevisionens rapport, punkt 1 (S)</span></p>
<p class="R4"><span>Förslag till riksdagsbeslut</span></p>
<p><span>Riksdagen ställer sig bakom det som anförs i reservationen.</span></p>
<p class="R4"><span>Ställningstagande</span></p>
<p class="NormalIndent"><span>Vi anser att det behövs ett starkare stöd för personer med funktionsnedsätt</span><span>&#xad;</span><span>ningar. Arbetsförmedlingen bör ha den sammanhållande rollen.</span></p>
<p class="NormalIndent"><span>Vi anser med det ovan anförda att regeringen bör agera.</span></p>
<p class="Reservationsrubrik"><span>2.</span></p>
<p><span>Riksrevisionens rapport, punkt 1 (SD)</span></p>
<p class="R4"><span>Ställningstagande</span></p>
<p class="NormalIndent"><span>Personer med en funktionsnedsättning har en svår situation på arbetsmarknaden, t.ex. lägre sysselsättning. Mer text.</span></p>
<p class="Reservationsrubrik"><span>3.</span></p>
<p class="R4"><span>Ställningstagande</span></p>
<p class="NormalIndent"><span>I propositionen föreslås en ändring. Regeringen bör utreda frågan.</span></p>
<p class="R3"><span>Särskilda yttranden</span></p>
<p class="NormalIndent"><span>Inte en reservation.</span></p>
`

test("reservationStances: a sentence that takes a position, else the first", () => {
  const stances = reservationStances(html)
  assert.deepEqual(Object.fromEntries(stances), {
    "1": "Vi anser att det behövs ett starkare stöd för personer med funktionsnedsättningar.",
    "2": "Personer med en funktionsnedsättning har en svår situation på arbetsmarknaden, t.ex. lägre sysselsättning.",
    "3": "Regeringen bör utreda frågan.",
  })
  assert.equal(reservationStances("<p>Inga reservationer</p>").size, 0)
})

test("firstSentence keeps abbreviations whole", () => {
  assert.equal(
    firstSentence("Samverkan med bl.a. kommuner behövs. Mer."),
    "Samverkan med bl.a. kommuner behövs."
  )
  assert.equal(firstSentence("Utan punkt"), "Utan punkt")
})

const point = (p: Partial<CasePoint>): CasePoint => ({
  punkt: "1",
  title: "Lagförslaget",
  proposal: "",
  voted: true,
  against: { nr: "1", parties: ["S", "V", "MP"] },
  winner: "utskottet",
  totals: {},
  voteId: "V1",
  margin: null,
  byParty: [],
  outcome: null,
  issue: null,
  preliminary: [],
  notes: [],
  ...p,
})

const party = (p: string, Ja: number, Nej: number, Avstår = 0) => ({
  party: p,
  Ja,
  Nej,
  Avstår,
  Frånvarande: 0,
})

test("whyLines: an abstention that decided it comes first", () => {
  const lines = whyLines(
    [
      point({
        byParty: [
          party("M", 70, 0),
          party("KD", 70, 0),
          party("S", 0, 130),
          party("SD", 0, 0, 60),
        ],
        outcome: {
          coalition: ["M", "KD"],
          deciding: ["M", "KD"],
          abstentionDeciding: ["SD"],
        },
      }),
    ],
    []
  )
  assert.deepEqual(lines[0], {
    punkt: "1",
    voteId: "V1",
    text: "SD lade ned sina röster. Hade SD röstat med förlorarna hade utfallet blivit det motsatta.",
    pair: null,
  })
})

test("whyLines: members who broke with their party, when that decided it", () => {
  // M 50 Ja and 3 Nej, S 52 Nej: Nej wins 55–50. Had the 3 M members
  // followed M, Ja would have won 53–52.
  const lines = whyLines(
    [
      point({
        byParty: [party("M", 50, 3), party("S", 0, 52)],
        outcome: { coalition: ["S"], deciding: ["S"], abstentionDeciding: [] },
      }),
    ],
    []
  )
  assert.ok(
    lines.some(
      (l) =>
        l.text ===
        "3 ledamöter röstade annorlunda än sitt parti. Hade de följt partiet hade utfallet blivit det motsatta."
    )
  )
})

test("whyLines: members recorded wrong did not break with their party", () => {
  const recordedWrong = point({
    byParty: [party("M", 50, 3), party("S", 0, 52)],
    outcome: { coalition: ["S"], deciding: ["S"], abstentionDeciding: [] },
    notes: [
      "Tony Ring, Caroline Högström och Johan Hultberg (alla M) anmälde att de avsett att rösta ja men markerats ha röstat nej.",
    ],
  })
  assert.ok(
    !whyLines([recordedWrong], []).some((l) => /än sitt parti/.test(l.text))
  )
})

test("whyLines: an unusual line-up, with its basis in the committee", () => {
  const baseline = [
    { scope: "JuU", a: "S", b: "SD", votes: 200, same: 60 },
    { scope: "JuU", a: "M", b: "SD", votes: 200, same: 180 },
    { scope: "JuU", a: "M", b: "S", votes: 200, same: 100 },
  ]
  const lines = whyLines(
    [
      point({
        byParty: [party("S", 100, 0), party("SD", 70, 0), party("M", 0, 68)],
        outcome: {
          coalition: ["S", "SD"],
          deciding: [],
          abstentionDeciding: [],
        },
      }),
    ],
    baseline,
    "JuU"
  )
  assert.deepEqual(lines, [
    {
      punkt: "1",
      voteId: "V1",
      text: "S och SD röstade likadant här. I utskottets omstridda voteringar gör de det i 30\u00a0% av fallen.",
      pair: ["S", "SD"],
    },
  ])
})

test("whyLines: parties abstaining together are no line-up", () => {
  const baseline = [{ scope: "alla", a: "MP", b: "SD", votes: 200, same: 60 }]
  const lines = whyLines(
    [
      point({
        byParty: [
          party("MP", 0, 0, 18),
          party("SD", 0, 0, 60),
          party("M", 70, 0),
          party("S", 0, 60),
        ],
      }),
    ],
    baseline
  )
  assert.deepEqual(lines, [])
})

test("whyLines: all but one party together is no line-up", () => {
  // Film policy: MP alone for its motion, everyone else against. V and SD
  // "voting alike" says nothing when seven parties did.
  const baseline = [{ scope: "KrU", a: "SD", b: "V", votes: 200, same: 40 }]
  const lines = whyLines(
    [
      point({
        byParty: [
          party("MP", 0, 18),
          party("V", 22, 0),
          party("S", 100, 0),
          party("SD", 70, 0),
          party("M", 68, 0),
        ],
      }),
    ],
    baseline,
    "KrU"
  )
  assert.deepEqual(lines, [])
})

test("whyLines: usual allies that split are unusual too", () => {
  const baseline = [{ scope: "KU", a: "L", b: "M", votes: 150, same: 149 }]
  const lines = whyLines(
    [point({ byParty: [party("L", 0, 16), party("M", 68, 0)] })],
    baseline,
    "KU"
  )
  assert.equal(
    lines[0]?.text,
    "L och M röstade olika här. I utskottets omstridda voteringar röstar de likadant i 99\u00a0% av fallen."
  )
})

test("whyLines: nothing to say on an ordinary vote, and at most two lines", () => {
  assert.deepEqual(
    whyLines(
      [point({ byParty: [party("M", 200, 0), party("S", 0, 100)] })],
      []
    ),
    []
  )
  const decidedByAbstention = point({
    byParty: [party("M", 70, 0), party("S", 0, 60), party("SD", 0, 0, 60)],
    outcome: { coalition: ["M"], deciding: ["M"], abstentionDeciding: ["SD"] },
  })
  const same = whyLines(
    [decidedByAbstention, { ...decidedByAbstention, punkt: "2" }],
    []
  )
  assert.deepEqual(
    same.map((l) => l.punkt),
    ["1"],
    "the same fact is said once"
  )
  const lineUp = (punkt: string, l: string, m: string) =>
    point({ punkt, byParty: [party(l, 0, 16), party(m, 68, 0)] })
  const baseline = [
    { scope: "alla", a: "L", b: "M", votes: 150, same: 149 },
    { scope: "alla", a: "KD", b: "M", votes: 150, same: 149 },
    { scope: "alla", a: "C", b: "M", votes: 150, same: 149 },
  ]
  const many = whyLines(
    [lineUp("1", "L", "M"), lineUp("2", "KD", "M"), lineUp("3", "C", "M")],
    baseline
  )
  assert.equal(many.length, 2, "at most two lines")
})

test("whyLines: a single deciding party, with the side it took", () => {
  const lines = whyLines(
    [
      point({
        byParty: [
          party("M", 68, 0),
          party("S", 100, 0),
          party("SD", 0, 72),
          party("V", 0, 24),
        ],
        outcome: {
          coalition: ["M", "S"],
          deciding: ["S"],
          abstentionDeciding: [],
        },
      }),
    ],
    []
  )
  assert.equal(
    lines[0]?.text,
    "S röstade för utskottets förslag. Hade S röstat tvärtom hade utfallet blivit det motsatta."
  )
})
