import type { Database, Statement } from "./db.ts"

/** How long to wait before each retry of an overloaded batch: about a minute in all. */
export const OVERLOAD_WAITS = [1, 2, 4, 8, 16, 32].map((s) => s * 1000)

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

/**
 * One D1 batch, retried while D1 answers "overloaded". A batch is one
 * transaction, so a refused one wrote nothing and can simply run again.
 * Any other error, or overload past the last wait, is thrown.
 */
export async function batchPatiently(
  db: Database,
  statements: Statement[],
  wait: (ms: number) => Promise<unknown> = sleep
): Promise<unknown[]> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await db.batch(statements)
    } catch (e) {
      if (!/overloaded/i.test(String(e)) || attempt >= OVERLOAD_WAITS.length)
        throw e
      await wait(OVERLOAD_WAITS[attempt]!)
    }
  }
}
