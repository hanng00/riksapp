import assert from "node:assert/strict"
import { test } from "node:test"
import { rawKey, rawPrefix, staleCopies } from "./raw.ts"

const file = { dataset: "votering", file: "votering-202425.json.zip" }

test("rawKey dates each copy by when Riksdagen built it", () => {
  assert.equal(
    rawKey({ ...file, updated: "2026-11-03 06:52:29" }),
    "raw/votering/votering-202425.json.zip@20261103T065229.zip"
  )
  assert.ok(rawKey({ ...file, updated: "2026-11-03 06:52:29" }).startsWith(rawPrefix(file)))
})

test("staleCopies keeps the newest copies of a file, however they are listed", () => {
  const keys = ["2026-11-01", "2026-11-03", "2026-11-02", "2026-11-04"].map((d) =>
    rawKey({ ...file, updated: `${d} 06:00:00` })
  )
  assert.deepEqual(staleCopies(keys, 2), [keys[2], keys[0]])
  // A file that stopped changing keeps its last copy for good.
  assert.deepEqual(staleCopies(keys.slice(0, 1), 2), [])
})
