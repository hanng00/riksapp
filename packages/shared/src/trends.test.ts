import { test } from "node:test"
import assert from "node:assert/strict"

import { hotWord, movers } from "./trends.ts"

const fill = (n: number, title: string, date: string) =>
  Array.from({ length: n }, () => ({ title, date }))

test("movers ranks by share of the autumn's motions, both ways", () => {
  const all = [
    ...fill(37, "Stärkt krisberedskap", "2025-10-01"),
    ...fill(36, "Klimatmål för skogen", "2025-10-01"),
    ...fill(20, "Kulturskolan", "2025-10-01"),
    ...fill(3600, "Bättre villkor", "2025-10-01"),
    ...fill(49, "Beredskap i vården", "2026-10-01"),
    ...fill(8, "Klimat", "2026-10-01"),
    // A larger share of fewer motions, but no more of them: not "ökar".
    ...fill(20, "Kultur", "2026-10-01"),
    ...fill(2000, "Bättre villkor", "2026-10-01"),
    // Spring motions answer bills; an autumn just begun is not a whole one.
    ...fill(99, "Klimat", "2026-03-01"),
    ...fill(30, "Klimat", "2027-09-20"),
  ]
  const m = movers(all, ["beredskap", "klimat", "kultur", "varg"])
  assert.deepEqual(m.autumns, ["2025", "2026"])
  assert.deepEqual(m.up, [{ topic: "Beredskap", n: [37, 49] }])
  assert.deepEqual(m.down, [{ topic: "Klimat", n: [36, 8] }])
})

test("hotWord finds the matter behind many questions, by its fullest name", () => {
  const recent = [
    ...Array(8).fill("Försäljningen av fjärrvärmeverket i Motala"),
    "Prishöjningar på värme",
    ...Array(6).fill("Sveriges försvar"),
    ...Array(20).fill("Något annat"),
  ]
  const before = [
    ...Array(300).fill("Sveriges försvar"),
    ...Array(30).fill("Försäljningen av mark"),
    ...Array(15).fill("Fjärrvärme"),
    ...Array(800).fill("Något annat"),
  ]
  assert.equal(hotWord(recent, before), "fjärrvärmeverket")
  assert.equal(
    hotWord([...recent, "Fjärrvärme", "Vattenfalls fjärrvärme"], before),
    "fjärrvärmeverket"
  )
  assert.equal(hotWord(recent.slice(8), before), null)
})
