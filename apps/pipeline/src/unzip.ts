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

export async function* unzipFiles(
  zip: ReadableStream<Uint8Array>
): AsyncGenerator<[name: string, bytes: Uint8Array]> {
  const ready: [string, Uint8Array][] = []
  let failure: Error | null = null
  const unzip = new Unzip((file) => {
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
  }
  unzip.push(new Uint8Array(0), true)
  yield* ready.splice(0)
}
