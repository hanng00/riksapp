import { test } from "node:test"
import assert from "node:assert/strict"
import {
  addWeeks,
  parseWeek,
  weekOf,
  weekRange,
  weeksBetween,
} from "./weeks.ts"

test("weekOf follows ISO 8601, across year ends", () => {
  assert.equal(weekOf("2026-12-13"), "2026-50")
  assert.equal(weekOf("2026-12-07"), "2026-50")
  assert.equal(weekOf("2026-12-14"), "2026-51")
  assert.equal(weekOf("2024-12-30"), "2025-01")
  assert.equal(weekOf("2021-01-03"), "2020-53")
  assert.equal(weekOf("2022-10-06"), "2022-40")
})

test("weekRange is Monday to Sunday", () => {
  assert.deepEqual(weekRange("2026-50"), {
    from: "2026-12-07",
    to: "2026-12-13",
  })
  assert.deepEqual(weekRange("2025-01"), {
    from: "2024-12-30",
    to: "2025-01-05",
  })
  assert.deepEqual(weekRange("2020-53"), {
    from: "2020-12-28",
    to: "2021-01-03",
  })
})

test("parseWeek refuses weeks that do not exist", () => {
  assert.deepEqual(parseWeek("2026-05"), { year: 2026, week: 5 })
  assert.equal(parseWeek("2025-53"), null)
  assert.deepEqual(parseWeek("2026-53"), { year: 2026, week: 53 })
  assert.equal(parseWeek("2026-0"), null)
  assert.equal(parseWeek("30"), null)
})

test("addWeeks and weeksBetween step over year ends", () => {
  assert.equal(addWeeks("2026-01", -1), "2025-52")
  assert.equal(addWeeks("2020-53", 1), "2021-01")
  assert.deepEqual(weeksBetween("2025-51", "2026-02"), [
    "2025-51",
    "2025-52",
    "2026-01",
    "2026-02",
  ])
})
