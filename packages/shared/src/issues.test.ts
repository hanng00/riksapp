import { test } from "node:test"
import assert from "node:assert/strict"

import {
  citedMotions,
  closeCall,
  demandOf,
  grantedMotions,
  grantsProposition,
  issueOf,
  reservationProposals,
} from "./issues.ts"

// From HE01SoU3 (En förändrad abortlag), punkt 2, as Riksdagen wrote it.
const SOU3_P2 =
  "Riksdagen ställer sig bakom det som utskottet anför om förtydligande av lagen och tillkännager detta för regeringen. Därmed bifaller riksdagen delvis motionerna 2025/26:4196 av Karin Rågsjö m.fl. (V), 2025/26:4198 av Nils Seye Larsen m.fl. (MP) yrkande 1 och 2026/27:14 av Christofer Bergenblock och Helena Vilhelmsson (båda C) yrkande 2."

test("citedMotions reads every motion and its yrkanden", () => {
  assert.deepEqual(citedMotions(SOU3_P2), [
    { rm: "2025/26", nr: "4196", yrkanden: [] },
    { rm: "2025/26", nr: "4198", yrkanden: ["1"] },
    { rm: "2026/27", nr: "14", yrkanden: ["2"] },
  ])
  assert.deepEqual(
    citedMotions(
      "2025/26:3887 av Leila Ali Elmi m.fl. (MP) yrkandena 1 och 3–5 samt"
    ),
    [{ rm: "2025/26", nr: "3887", yrkanden: ["1", "3", "4", "5"] }]
  )
})

test("grantedMotions stops where the rejections begin", () => {
  const res =
    "Riksdagen ställer sig bakom det som anförs i reservationen och tillkännager detta för regeringen. Därmed bifaller riksdagen motion 2025/26:3590 av Ardalan Shekarabi m.fl. (S) yrkande 12, avslår motionerna 2025/26:949 av Daniel Persson (SD), 2025/26:1951 av Mattias Vepsä och Alexandra Völker (båda S) yrkande 2"
  assert.deepEqual(grantedMotions(res), [
    { rm: "2025/26", nr: "3590", yrkanden: ["12"] },
  ])
  assert.deepEqual(
    grantedMotions(
      "Riksdagen avslår motionerna 2025/26:949 av Daniel Persson (SD)."
    ),
    []
  )
})

test("demandOf turns a yrkande into the demand", () => {
  assert.equal(
    demandOf(
      "Riksdagen ställer sig bakom det som anförs i motionen om att säkerställa att personer med funktionsnedsättning får snabbt, effektivt och individanpassat stöd för att komma i arbete eller utbildning och tillkännager detta för regeringen."
    ),
    "Säkerställa att personer med funktionsnedsättning får snabbt, effektivt och individanpassat stöd för att komma i arbete eller utbildning."
  )
  assert.equal(
    demandOf(
      "Riksdagen ställer sig bakom det som anförs i motionen om inrättandet av en filmfond och tillkännager detta för regeringen."
    ),
    "Inrättandet av en filmfond."
  )
  assert.equal(
    demandOf("Riksdagen avslår proposition 2024/25:86 Bättre förutsättningar."),
    "Avslå regeringens förslag."
  )
  assert.equal(
    demandOf("Riksdagen anvisar anslagen för 2026 enligt tabellen."),
    null
  )
  // A topic, not a demand: the reservation's own words say it better.
  assert.equal(
    demandOf(
      "Riksdagen ställer sig bakom det som anförs i motionen om hur ett rättvist system för arbetskraftsinvandring ska utformas och tillkännager detta för regeringen."
    ),
    null
  )
})

const motions = new Map([
  [
    "2025/26:4196",
    {
      party: "V",
      yrkanden: new Map([
        [
          "1",
          "Riksdagen ställer sig bakom det som anförs i motionen om att lagen ska använda ordet kvinna och tillkännager detta för regeringen.",
        ],
      ]),
    },
  ],
  [
    "2025/26:3590",
    {
      party: "S",
      yrkanden: new Map([
        [
          "12",
          "Riksdagen ställer sig bakom det som anförs i motionen om att säkerställa snabbt stöd till arbetssökande och tillkännager detta för regeringen.",
        ],
      ]),
    },
  ],
])

test("issueOf: a motion the committee grants is its authors', side Ja", () => {
  assert.deepEqual(
    issueOf({
      proposal: SOU3_P2,
      reservation: null,
      reservationParties: ["M", "SD", "KD", "L"],
      motions,
    }),
    {
      text: "Lagen ska använda ordet kvinna.",
      by: ["V"],
      side: "Ja",
      from: "V",
      // V's, MP's yrkande 1 and C's yrkande 2: three demands, one quoted.
      of: 3,
      // "bifaller riksdagen delvis": the chamber backed less than asked.
      partial: true,
    }
  )
})

test("issueOf: a motion only the reservation grants is the reservation's, side Nej", () => {
  assert.deepEqual(
    issueOf({
      proposal:
        "Riksdagen avslår motionerna 2025/26:3590 av Ardalan Shekarabi m.fl. (S) yrkande 12.",
      reservation:
        "Riksdagen ställer sig bakom det som anförs i reservationen och tillkännager detta för regeringen. Därmed bifaller riksdagen motion 2025/26:3590 av Ardalan Shekarabi m.fl. (S) yrkande 12, avslår motionerna",
      reservationParties: ["S"],
      motions,
    }),
    {
      text: "Säkerställa snabbt stöd till arbetssökande.",
      by: ["S"],
      side: "Nej",
      from: "S",
      of: 1,
      partial: false,
    }
  )
})

test("issueOf: askers who voted against their own demand mean the other side", () => {
  // The committee grants V's motion only "delvis"; V voted for the reservation.
  const reservation =
    "Riksdagen ställer sig bakom det som anförs i reservationen. Därmed bifaller riksdagen motion 2025/26:4196 av Karin Rågsjö m.fl. (V) yrkande 1."
  assert.deepEqual(
    issueOf({
      proposal: SOU3_P2,
      reservation,
      reservationParties: ["V", "S"],
      motions,
      lines: new Map([
        ["V", "Nej"],
        ["S", "Nej"],
        ["M", "Ja"],
      ]),
    }),
    {
      text: "Lagen ska använda ordet kvinna.",
      by: ["V", "S"],
      side: "Nej",
      from: "V",
      of: 1,
      partial: false,
    }
  )
})

test("issueOf leaves a government bill to its summary", () => {
  assert.ok(
    grantsProposition(
      "Riksdagen antar regeringens förslag till lag om ändring i abortlagen."
    )
  )
  assert.equal(
    issueOf({
      proposal: "Riksdagen antar regeringens förslag till lag.",
      reservation: null,
      reservationParties: [],
      motions,
    }),
    null
  )
})

test("reservationProposals reads what each reservation would have decided", () => {
  const html = [
    "<p>Reservationer</p>",
    "<p>1.</p><p>Rubrik (S)</p><p>av X (S).</p><p>Förslag till riksdagsbeslut</p>",
    "<p>Vi anser att förslaget till riksdagsbeslut under punkt 1 borde ha följande lydelse:</p>",
    "<p>Riksdagen ställer sig bakom det som anförs i reservationen.</p>",
    "<p>Därmed bifaller riksdagen motion</p><p>2025/26:3590 av Ardalan Shekarabi m.fl. (S) yrkande 12.</p>",
    "<p>Ställningstagande</p><p>Vi anser att …</p>",
  ].join("")
  assert.deepEqual(Object.fromEntries(reservationProposals(html)), {
    "1": "Riksdagen ställer sig bakom det som anförs i reservationen. Därmed bifaller riksdagen motion 2025/26:3590 av Ardalan Shekarabi m.fl. (S) yrkande 12.",
  })
})

test("closeCall counts the votes as the members meant them", () => {
  // HE01SoU3 punkt 2, 156–155: all four corrections in protocol 2026/27:22 § 16.
  const c = closeCall({
    totals: { Ja: 156, Nej: 155, Avstår: 2, Frånvarande: 36 },
    winner: "utskottet",
    notes: [
      "Denice Westerberg (SD) anmälde att hon avsett att rösta nej men markerats ha röstat ja.",
      "Sandra Sönnergren (V) och Gurgin Bakircioglu (MP) anmälde att de avsett att rösta ja men markerats ha röstat nej.",
      "Nila Vikhe Patil (MP) anmälde att hon avsett att rösta ja men markerats ha avstått från att rösta.",
    ],
  })
  assert.equal(c.wrong.length, 4)
  assert.deepEqual(c.meant, { Ja: 158, Nej: 154 })
  assert.equal(c.asMeant, "same")
  assert.equal(c.awayCouldChange, true, "without the parties, the worst case")
})

test("closeCall: a tie is not a win for the other side", () => {
  const asMeant = (Ja: number, Nej: number, ...notes: string[]) =>
    closeCall({ totals: { Ja, Nej }, winner: "utskottet", notes }).asMeant
  const jaToNej =
    "Denice Westerberg (SD) anmälde att hon avsett att rösta nej men markerats ha röstat ja."
  const jaToAbstain =
    "Ilyas Hassan (V) anmälde att han avsett att avstå från att rösta men markerats ha röstat ja."
  assert.equal(asMeant(150, 149, jaToNej), "other")
  assert.equal(asMeant(150, 149, jaToAbstain), "tie")
  assert.equal(asMeant(150, 150, jaToNej), null, "a tie to begin with")
  assert.equal(asMeant(150, 149), null)
})

test("closeCall claims no other result when a correction can't be read", () => {
  const c = closeCall({
    totals: { Ja: 150, Nej: 149 },
    winner: "utskottet",
    notes: [
      "Denice Westerberg (SD) anmälde att hon avsett att rösta nej men markerats ha röstat ja.",
      "V) anmälde att de avsett att rösta ja men markerats ha röstat nej.",
    ],
  })
  assert.equal(c.meant, null)
  assert.equal(c.asMeant, null)
})

test("closeCall: 36 away, but paired off (kvittning), so they could not change it", () => {
  const c = closeCall({
    totals: { Ja: 156, Nej: 155, Avstår: 2, Frånvarande: 36 },
    winner: "utskottet",
    notes: [],
    byParty: [
      { party: "S", Ja: 89, Nej: 0, Avstår: 0, Frånvarande: 10 },
      { party: "V", Ja: 26, Nej: 1, Avstår: 0, Frånvarande: 3 },
      { party: "C", Ja: 22, Nej: 0, Avstår: 0, Frånvarande: 3 },
      { party: "MP", Ja: 18, Nej: 1, Avstår: 1, Frånvarande: 2 },
      { party: "M", Ja: 0, Nej: 62, Avstår: 1, Frånvarande: 7 },
      { party: "SD", Ja: 1, Nej: 54, Avstår: 0, Frånvarande: 7 },
      { party: "KD", Ja: 0, Nej: 20, Avstår: 0, Frånvarande: 2 },
      { party: "L", Ja: 0, Nej: 17, Avstår: 0, Frånvarande: 2 },
    ],
  })
  assert.equal(c.awayCouldChange, false)
  assert.equal(c.paired, true)
  assert.deepEqual(c.full, { Ja: 174, Nej: 173, swing: 0 })
})
