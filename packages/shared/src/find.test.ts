import { test } from "node:test"
import assert from "node:assert/strict"

import { burst, type Question } from "./find.ts"
import { isAbout } from "./search.ts"

const q = (date: string, o: Partial<Question> = {}): Question => ({
  id: date,
  kind: "ip",
  title: "Fjärrvärme",
  date,
  from: "A (S)",
  to: "B (M)",
  answered: null,
  due: "2027-01-19",
  ...o,
})

test("burst: five questions in four weeks, and the day they are answered", () => {
  const qs = [
    q("2026-12-28"),
    q("2026-12-14"),
    q("2026-12-17", { answered: "2026-12-23", due: "2026-12-23" }),
    q("2026-12-18", { due: "2027-01-05" }),
    q("2026-12-21"),
    q("2026-10-01"), // before all this
  ]
  const b = burst(qs, "2026-12-30")
  assert.equal(b?.questions.length, 5)
  assert.equal(b?.from, "2026-12-14")
  assert.equal(b?.to, "2026-12-28")
  assert.deepEqual(b?.answers, { date: "2027-01-19", n: 3 })
  assert.equal(burst(qs.slice(1), "2026-12-30"), null)
  assert.equal(burst(qs, "2027-03-01"), null)
})

test("isAbout: every word, inside longer words, whatever the case", () => {
  assert.ok(isAbout("Abort", "En förändrad abortlag"))
  assert.ok(isAbout("äldre omsorg", "Äldreomsorgens villkor", null))
  assert.ok(!isAbout("abort varg", "En förändrad abortlag"))
  assert.ok(isAbout("AI", "Riktlinjer för AI-användning"))
  assert.ok(!isAbout("ai", "Mainstream"))
  assert.ok(!isAbout("", "En förändrad abortlag"))
})
