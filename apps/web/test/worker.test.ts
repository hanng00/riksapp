import { env, exports } from "cloudflare:workers"
import { beforeAll, describe, expect, it } from "vitest"
import { z } from "zod"
import {
  FeedItem,
  SEARCH_SCHEMA,
  UPSERT_SQL,
  upsertParams,
  type IndexRow,
} from "@workspace/shared"

const get = (path: string) =>
  exports.default.fetch(`https://riksapp.test${path}`)

it("answers health checks", async () => {
  const res = await get("/api/health")
  expect(res.status).toBe(200)
  expect(await res.json()).toEqual({ ok: true })
})

it("rejects unknown API routes with JSON", async () => {
  const res = await get("/api/nope")
  expect(res.status).toBe(404)
  expect(await res.json()).toMatchObject({ error: expect.any(String) })
})

describe("search", () => {
  beforeAll(async () => {
    await env.SEARCH.batch(SEARCH_SCHEMA.map((sql) => env.SEARCH.prepare(sql)))
    const row: IndexRow = {
      id: "HC01SoU24",
      rm: "2024/25",
      kind: "bet",
      title: "Bättre förutsättningar för besöksnäringen",
      preview: "Småskalig gårdsförsäljning av alkoholdrycker tillåts",
      summary: "Riksdagen sa ja till regeringens förslag.",
      people: "",
      date: "2025-04-15",
      done: "2025-04-23",
      from_id: null,
      from_name: null,
      to_id: null,
      to_name: null,
    }
    await env.SEARCH.prepare(UPSERT_SQL)
      .bind(...upsertParams(row))
      .run()
  })

  it("finds a compound word from a part of it", async () => {
    const res = await get(`/api/search?q=${encodeURIComponent("försäljning")}`)
    const hits = z.array(FeedItem).parse(await res.json())
    expect(hits.map((h) => h.id)).toEqual(["HC01SoU24"])
    expect(hits[0]!.snippet).toContain("«försäljning»")
  })

  it("answers an empty list for words too short to search", async () => {
    const res = await get("/api/search?q=EU")
    expect(await res.json()).toEqual([])
  })

  it("lists reports in the feed", async () => {
    const res = await get("/api/feed?kind=arenden")
    const list = z.array(FeedItem).parse(await res.json())
    expect(list[0]).toMatchObject({ id: "HC01SoU24", done: "2025-04-23" })
  })
})
