/**
 * Fetch a riksmöte's speech zip and read every speech in it. The zip is kept
 * in .cache and downloaded again only when Riksdagen's copy changes size.
 */
import { mkdir, readFile, stat, writeFile } from "node:fs/promises"
import { join } from "node:path"
import { unzipSync } from "fflate"
import { SpeechFile, speechesZip, type RawSpeech } from "@workspace/shared"

const CACHE_DIR = new URL("../.cache/", import.meta.url).pathname

async function cachedZip(url: string): Promise<Uint8Array> {
  const path = join(CACHE_DIR, url.split("/").pop()!)
  const head = await fetch(url, { method: "HEAD" })
  if (!head.ok) throw new Error(`HEAD ${url}: ${head.status}`)
  const size = Number(head.headers.get("content-length"))
  if ((await stat(path).catch(() => null))?.size === size) {
    console.log(`zip unchanged, using ${path}`)
    return readFile(path)
  }
  console.log(`downloading ${url} (${(size / 1e6).toFixed(0)} MB)`)
  const res = await fetch(url)
  if (!res.ok) throw new Error(`GET ${url}: ${res.status}`)
  const bytes = new Uint8Array(await res.arrayBuffer())
  await mkdir(CACHE_DIR, { recursive: true })
  await writeFile(path, bytes)
  return bytes
}

export async function speeches(rm: string): Promise<RawSpeech[]> {
  const files = unzipSync(await cachedZip(speechesZip(rm)))
  const text = new TextDecoder()
  return Object.entries(files)
    .filter(([name]) => name.endsWith(".json"))
    .map(
      ([, bytes]) =>
        SpeechFile.parse(JSON.parse(text.decode(bytes).replace(/^﻿/, "")))
          .anforande
    )
}
