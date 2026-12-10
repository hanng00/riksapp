import { env, exports } from "cloudflare:workers"
import { beforeAll, describe, expect, it } from "vitest"
import { z } from "zod"
import { voteFacts, type IndexRow, type RostRow } from "@workspace/domain"
import { FeedItem, VoteDetail } from "@workspace/shared"
import { migrate, runBatched, writeVote } from "@workspace/store"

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

beforeAll(() => migrate(env.DB))

describe("search", () => {
  beforeAll(async () => {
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
    const cols = Object.keys(row) as (keyof IndexRow)[]
    await env.DB.prepare(
      `INSERT INTO docs (${cols.join(", ")}) VALUES (${cols.map(() => "?").join(", ")})`
    )
      .bind(...cols.map((k) => row[k]))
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

describe("votes", () => {
  const ID = "E56351C7-1C1C-41CC-92D0-BA7B7FDA4AAE"
  beforeAll(async () => {
    const member = (n: string, parti: string, rost: RostRow["rost"]): RostRow => ({
      votering_id: ID,
      intressent_id: n,
      namn: n,
      parti,
      valkrets: "",
      rost,
    })
    const rost = [member("A", "S", "Nej"), member("B", "S", "Ja"), member("C", "S", "Nej")]
    const votering = {
      votering_id: ID,
      rm: "2024/25",
      beteckning: "SoU24",
      punkt: "1",
      avser: "sakfrågan",
      datum: "2025-04-23",
    }
    await runBatched(env.DB, writeVote(env.DB, { votering, rost, ...voteFacts(rost) }))
  })

  it("shows every member's vote, whatever case the report wrote the id in", async () => {
    const res = await get(`/api/votes/${ID.toLowerCase()}`)
    const detail = VoteDetail.parse(await res.json())
    expect(detail).toMatchObject({ id: ID, margin: 1, absentCouldChange: false })
    expect(detail.parties[0]!.members[0]).toMatchObject({ name: "B", deviated: true })
  })

  it("answers 404 for a vote the model does not hold", async () => {
    const res = await get("/api/votes/nope")
    expect(res.status).toBe(404)
  })
})
