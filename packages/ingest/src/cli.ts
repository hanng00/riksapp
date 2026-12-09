/**
 * Store whole debates in R2 so every chat shows the full conversation.
 *
 *   tsx src/cli.ts [--rm 2024/25] [--local] [--all]
 *
 * --rm     riksmöte to ingest; default is the current one
 * --local  write to `pnpm dev`'s local bucket instead of the deployed one
 * --all    store every debate; default is only debates from the last 14 days,
 *          since older ones don't change
 */
import { parseArgs } from "node:util"
import { debateKey, riksmoteFor, Riksmote, toDebates } from "@workspace/shared"
import { speeches } from "./download.ts"
import { cloudflareSink, localSink, type Sink } from "./sinks.ts"

const RECENT_DAYS = 14

const { values } = parseArgs({
  options: {
    rm: { type: "string" },
    local: { type: "boolean", default: false },
    all: { type: "boolean", default: false },
  },
})

/** Run `fn` over `items`, at most `n` at a time. */
async function pool<T>(items: T[], n: number, fn: (x: T) => Promise<void>) {
  let next = 0
  await Promise.all(
    Array.from({ length: n }, async () => {
      while (next < items.length) await fn(items[next++]!)
    })
  )
}

const rm = Riksmote.parse(values.rm || riksmoteFor(new Date()))
const sink: Sink = values.local ? localSink() : cloudflareSink()
const since = new Date(Date.now() - RECENT_DAYS * 864e5)
  .toISOString()
  .slice(0, 10)

const debates = toDebates(await speeches(rm))
const chosen = values.all ? debates : debates.filter((d) => d.date >= since)
console.log(
  `${rm}: ${debates.length} debates, writing ${chosen.length}` +
    `${values.all ? "" : ` from ${since} on`} to ${sink.name}`
)

let done = 0
await pool(chosen, sink.concurrency, async (d) => {
  await sink.put(debateKey(rm, d.id), JSON.stringify(d))
  if (++done % 100 === 0) console.log(`  ${done}/${chosen.length}`)
})
console.log(`done: ${done} debates`)
