import assert from "node:assert/strict"
import { test } from "node:test"
import { batchPatiently, OVERLOAD_WAITS } from "./batch.ts"
import type { Database } from "./db.ts"

const overloaded = new Error(
  "D1_ERROR: D1 DB is overloaded. Too many resources consumed within a 10 second window."
)

/** A database whose batch fails with each of `errors` in turn, then succeeds. */
function failing(errors: Error[]) {
  const calls = { n: 0 }
  const db = {
    prepare: () => {
      throw new Error("unused")
    },
    batch: async () => {
      const e = errors[calls.n++]
      if (e) throw e
      return ["ok"]
    },
  } as unknown as Database
  return { db, calls }
}

test("batchPatiently waits out an overloaded D1 and runs the batch again", async () => {
  const { db, calls } = failing([overloaded, overloaded])
  const waited: number[] = []
  assert.deepEqual(
    await batchPatiently(db, [], async (ms) => waited.push(ms)),
    ["ok"]
  )
  assert.equal(calls.n, 3)
  assert.deepEqual(waited, OVERLOAD_WAITS.slice(0, 2))
})

test("batchPatiently gives up once the waits run out", async () => {
  const { db, calls } = failing(
    Array(OVERLOAD_WAITS.length + 1).fill(overloaded)
  )
  await assert.rejects(
    batchPatiently(db, [], async () => {}),
    /overloaded/
  )
  assert.equal(calls.n, OVERLOAD_WAITS.length + 1)
})

test("batchPatiently throws any other error at once", async () => {
  const { db, calls } = failing([new Error("D1_ERROR: no such table: rost")])
  await assert.rejects(
    batchPatiently(db, [], async () => {}),
    /no such table/
  )
  assert.equal(calls.n, 1)
})
