/**
 * Read a zip as a stream, one file at a time, so a 25 MB zip of 15,000 small
 * files never has to fit in a Worker's memory at once.
 */
import { Unzip, UnzipInflate } from "fflate"

const concat = (chunks: Uint8Array[]) => {
  const out = new Uint8Array(chunks.reduce((n, c) => n + c.length, 0))
  let at = 0
  for (const c of chunks) out.set(c, (at += c.length) - c.length)
  return out
}

/**
 * The files of a zip, in order, from entry `from` up to (not including)
 * `to`. Entries outside the range are never inflated, and reading stops at
 * `to`. Returns whether the zip has entries past `to`.
 */
export async function* unzipFiles(
  zip: ReadableStream<Uint8Array>,
  from = 0,
  to = Infinity
): AsyncGenerator<[name: string, bytes: Uint8Array], boolean> {
  const ready: [string, Uint8Array][] = []
  let failure: Error | null = null
  let index = 0
  let more = false
  const unzip = new Unzip((file) => {
    const i = index++
    if (i >= to) more = true
    if (i < from || i >= to) return // never started: skipped, not inflated
    const chunks: Uint8Array[] = []
    file.ondata = (err, chunk, final) => {
      if (err) failure = err
      else if (chunks.push(chunk) && final)
        ready.push([file.name, concat(chunks)])
    }
    file.start()
  })
  unzip.register(UnzipInflate)

  for await (const chunk of zip) {
    unzip.push(chunk)
    if (failure) throw failure
    yield* ready.splice(0)
    if (more) return true // the rest is for a later chunk
  }
  unzip.push(new Uint8Array(0), true)
  yield* ready.splice(0)
  return more
}
