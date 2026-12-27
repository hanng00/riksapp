import { test } from "node:test"
import assert from "node:assert/strict"
import {
  correctionOf,
  joinCorrections,
  readCorrection,
  readCorrections,
} from "./corrections.ts"

// Every line here is quoted from a chamber protocol at data.riksdagen.se.
const who = (note: string) =>
  readCorrection(note)?.map((c) => `${c.name} (${c.party})`)

test("readCorrection: one member", () => {
  // HE0922
  assert.deepEqual(
    readCorrection(
      "Denice Westerberg (SD) anmälde att hon avsett att rösta nej men markerats ha röstat ja."
    ),
    [{ name: "Denice Westerberg", party: "SD", meant: "Nej", counted: "Ja" }]
  )
})

test("readCorrection: several members in one line", () => {
  // HE0922: two parties, then one party for three.
  assert.deepEqual(
    readCorrection(
      "Sandra Sönnergren (V) och Gurgin Bakircioglu (MP) anmälde att de avsett att rösta ja men markerats ha röstat nej."
    ),
    [
      { name: "Sandra Sönnergren", party: "V", meant: "Ja", counted: "Nej" },
      { name: "Gurgin Bakircioglu", party: "MP", meant: "Ja", counted: "Nej" },
    ]
  )
  assert.deepEqual(
    who(
      "Malin Björk, Ilyas Hassan och Frida Tånghag (alla V) anmälde att de avsett att avstå från att rösta men markerats ha röstat ja."
    ),
    ["Malin Björk (V)", "Ilyas Hassan (V)", "Frida Tånghag (V)"]
  )
  // HD09108: a list for each of two parties.
  assert.deepEqual(
    who(
      "Mikael Damberg, Kadir Kasirga, Fredrik Olovsson och Sofia Skönnbrink (alla S) samt Leila Ali Elmi och Emma Nohrén (båda MP) anmälde att de avsett att avstå från att rösta men markerats ha röstat nej."
    ),
    [
      "Mikael Damberg (S)",
      "Kadir Kasirga (S)",
      "Fredrik Olovsson (S)",
      "Sofia Skönnbrink (S)",
      "Leila Ali Elmi (MP)",
      "Emma Nohrén (MP)",
    ]
  )
})

test("readCorrection: every choice, and the protocols' own slips", () => {
  const read = (rest: string) => {
    const [c] = readCorrection(`Christofer Bergenblock (C) ${rest}`) ?? []
    return c && `${c.meant} ← ${c.counted}`
  }
  assert.equal(
    read("anmälde att han avsett att rösta ja men markerats som frånvarande."),
    "Ja ← Frånvarande"
  )
  assert.equal(
    read(
      "anmälde att han avsett att rösta nej men markerats ha avstått från att rösta."
    ),
    "Nej ← Avstår"
  )
  assert.equal(
    read(
      "anmälde att han avsett att vara frånvarande men markerats att röstat ja."
    ),
    "Frånvarande ← Ja"
  )
  // HC0990, HA0998, HD09141
  assert.equal(
    read(
      "anmälde att hann avsett att avstå från att rösta men markerats ha röstat ja."
    ),
    "Avstår ← Ja"
  )
  assert.equal(
    read(
      "meddelade att hon avsett att rösta ja men markerats ha avstått från att rösta."
    ),
    "Ja ← Avstår"
  )
  assert.equal(
    who(
      "Nooshi Dadgostar, Andreas Lennkvist Manriquez och Karin Rågsjö (alla V) anmälde att de avsett at-t avstå från att rösta men markerats ha röstat ja."
    )?.length,
    3
  )
})

test("readCorrection refuses what it can't read whole", () => {
  assert.equal(readCorrection("Något annat."), null)
  assert.equal(
    readCorrection(
      "V) anmälde att de avsett att rösta nej men markerats ha röstat ja."
    ),
    null
  )
  assert.equal(
    readCorrection(
      "Emma Nohrén (MP) anmälde att de avsett att rösta nej men markerats ha röstat ja."
    ),
    null,
    "de, but one name: someone is missing"
  )
  assert.equal(readCorrections(["Något annat."]).complete, false)
})

test("joinCorrections puts a broken-up correction back on one line", () => {
  // HA0944
  assert.deepEqual(
    joinCorrections([
      "Frånvarande:",
      "17 S, 11 SD, 14 M, 7 V, 6 C, 4 KD, 4 MP, 6 L",
      "Adam Reuterskiöld",
      "och Ann-Sofie Alm",
      "(",
      "båda",
      "M) anmälde att",
      "de",
      "avsett att rösta ja men markerats som frånvarande.",
      "Punkt 2",
    ]),
    [
      "Frånvarande:",
      "17 S, 11 SD, 14 M, 7 V, 6 C, 4 KD, 4 MP, 6 L",
      "Adam Reuterskiöld och Ann-Sofie Alm (båda M) anmälde att de avsett att rösta ja men markerats som frånvarande.",
      "Punkt 2",
    ]
  )
  // HA0964: broken inside the first party's brackets.
  assert.deepEqual(
    joinCorrections([
      "Kammaren biföll utskottets förslag.",
      "Merit Frost Lindberg och Oliver Rosengren (båda",
      "M)",
      "samt Elin Söderberg (MP)",
      "anmälde att de avsett att rösta ja men markerats som frånvarande.",
    ])[1],
    "Merit Frost Lindberg och Oliver Rosengren (båda M) samt Elin Söderberg (MP) anmälde att de avsett att rösta ja men markerats som frånvarande."
  )
  // HD09108: broken at a soft hyphen, after a table cell of its own.
  assert.deepEqual(
    joinCorrections([
      "L",
      "Leila Ali Elmi och Emma Nohrén (båda MP) anmäl",
      "\u00ad",
      "de att de avsett att avstå från att rösta men markerats ha röstat nej.",
    ]),
    [
      "L",
      "Leila Ali Elmi och Emma Nohrén (båda MP) anmälde att de avsett att avstå från att rösta men markerats ha röstat nej.",
    ]
  )
})

test("correctionOf: the member as the vote recorded them", () => {
  const { corrections } = readCorrections([
    "Gurgin Bakircioglu (MP) anmälde att han avsett att rösta ja men markerats ha röstat nej.",
  ])
  const member = { name: "Gurgin Bakircioglu", party: "MP" }
  assert.equal(
    correctionOf(corrections, { ...member, vote: "Nej" })?.meant,
    "Ja"
  )
  assert.equal(correctionOf(corrections, { ...member, vote: "Ja" }), undefined)
})
