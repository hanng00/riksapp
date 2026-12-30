import { env, exports } from "cloudflare:workers"
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  vi,
} from "vitest"
import { z } from "zod"
import { voteFacts, type IndexRow, type RostRow } from "@workspace/domain"
import { documentRows, DocumentFile } from "@workspace/riksdagen"
import {
  Ahead,
  Case,
  FeedItem,
  V1Front,
  V1Home,
  V1Search,
  V1Trends,
  VoteDetail,
  weekOf,
} from "@workspace/shared"
import { migrate, runBatched, writeDocument, writeVote } from "@workspace/store"
import {
  Client,
  StreamableHTTPClientTransport,
} from "@modelcontextprotocol/client"
import question from "../../../packages/riksdagen/src/fixtures/fr-HA111.json"
import answer from "../../../packages/riksdagen/src/fixtures/frs-HA121.json"
import skrivelse from "../../../packages/shared/src/fixtures/HE0324.json"
import strategy from "../../../packages/shared/src/fixtures/HD03274.json"
import juu7 from "../../../packages/shared/src/fixtures/HE01JuU7.json"
import sou24 from "../../../packages/riksdagen/src/fixtures/bet-hc01sou24.json"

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

// The built app is not there under test: the page is a stand-in.
beforeAll(() => {
  Object.assign(env, {
    ASSETS: {
      fetch: async () =>
        new Response(
          '<!doctype html><html><head><title>Politikerkollen</title><meta property="og:title" content="Politikerkollen"></head><body><div id="root"></div></body></html>',
          { headers: { "Content-Type": "text/html" } }
        ),
    },
  })
})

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

  it("searches a hyphenated word whole", async () => {
    // "a-kassa" must not match "Försäkringskassan" through "kassa".
    for (const [id, title] of [
      ["HE01SfU90", "Försäkringskassans handläggning"],
      ["HE01AU90", "Villkoren för a-kassa"],
    ])
      await env.DB.prepare(
        `INSERT INTO docs (id, rm, kind, title, preview, summary, people, date, done)
         VALUES (?, '2019/20', 'bet', ?, '', '', '', '2020-01-01', NULL)`
      )
        .bind(id, title)
        .run()
    const res = await get(`/api/search?q=${encodeURIComponent("a-kassa")}`)
    const hits = z.array(FeedItem).parse(await res.json())
    expect(hits.map((h) => h.id)).toEqual(["HE01AU90"])
  })

  it("answers an empty list for words too short to search", async () => {
    const res = await get("/api/search?q=EU")
    expect(await res.json()).toEqual([])
  })

  it("gives Sök what was decided on the words, as rows and whole cases", async () => {
    const res = await get(
      `/api/v1/search?q=${encodeURIComponent("besöksnäringen")}`
    )
    const found = V1Search.parse(await res.json())
    expect(found.decided).toMatchObject([
      {
        id: "HC01SoU24",
        punkt: null,
        title: "Småskalig gårdsförsäljning av alkoholdrycker tillåts",
        done: "2025-04-23",
      },
    ])
    expect(found.ahead).toEqual([])
  })

  it("asks for a longer word when there is none to search on", async () => {
    expect((await get("/api/v1/search?q=a")).status).toBe(400)
  })

  it("counts Trender from the model until a night has stored it", async () => {
    const res = await get("/api/trends")
    expect(res.status).toBe(200)
    V1Trends.parse(await res.json())
  })
})

describe("votes", () => {
  const ID = "E56351C7-1C1C-41CC-92D0-BA7B7FDA4AAE"
  beforeAll(async () => {
    const member = (
      n: string,
      parti: string,
      rost: RostRow["rost"]
    ): RostRow => ({
      votering_id: ID,
      intressent_id: n,
      namn: n,
      parti,
      valkrets: "",
      rost,
    })
    const rost = [
      member("A", "S", "Nej"),
      member("B", "S", "Ja"),
      member("C", "S", "Nej"),
    ]
    const votering = {
      votering_id: ID,
      rm: "2024/25",
      beteckning: "SoU24",
      punkt: "1",
      avser: "sakfrågan",
      datum: "2025-04-23",
    }
    await runBatched(
      env.DB,
      writeVote(env.DB, { votering, rost, ...voteFacts(rost) })
    )
  })

  it("shows every member's vote, whatever case the report wrote the id in", async () => {
    const res = await get(`/api/votes/${ID.toLowerCase()}`)
    const detail = VoteDetail.parse(await res.json())
    expect(detail).toMatchObject({
      id: ID,
      margin: 1,
      absentCouldChange: false,
    })
    expect(detail.parties[0]!.members[0]).toMatchObject({
      name: "B",
      deviated: true,
    })
  })

  it("answers 404 for a vote the model does not hold", async () => {
    const res = await get("/api/votes/nope")
    expect(res.status).toBe(404)
  })
})

describe("cases", () => {
  beforeAll(async () => {
    const report = documentRows(DocumentFile.parse(sou24).dokumentstatus)
    await runBatched(env.DB, writeDocument(env.DB, report, null))
  })

  it("tells a report from the model, with its votes once they are loaded", async () => {
    const res = await get("/api/cases/HC01SoU24")
    const c = Case.parse(await res.json())
    expect(c.points.map((p) => p.punkt)).toEqual(["1", "2", "3"])
    // Point 1's vote is in the model (see "votes"); the others are not.
    expect(c.points[0]).toMatchObject({
      voteId: "E56351C7-1C1C-41CC-92D0-BA7B7FDA4AAE",
      margin: { margin: 1, absentCouldChange: false },
    })
    expect(c.points[1]!.margin).toBeNull()
  })

  it("puts the case's share card in its page", async () => {
    const res = await get("/arende/HC01SoU24")
    const html = await res.text()
    expect(html).toContain(
      "<title>Småskalig gårdsförsäljning av alkoholdrycker tillåts: så röstade partierna · Politikerkollen</title>"
    )
    expect(html).toContain(
      '<meta property="og:title" content="2–1. Vad hade du röstat?">'
    )
    expect(html).toContain("Regeringen fick igenom sitt förslag")
    // The link opens the vote itself.
    expect(html).toContain(
      '<meta property="og:url" content="https://riksapp.test/arende/HC01SoU24/punkt/1">'
    )
    expect(html).toContain(
      '<meta property="og:image" content="https://riksapp.test/api/og/HC01SoU24?punkt=1">'
    )
    expect(html).toContain('<div id="root">')
    expect(html).not.toContain('og:title" content="Politikerkollen"')
  })

  it("draws the share card as a PNG", async () => {
    const res = await get("/api/og/HC01SoU24")
    expect(res.status).toBe(200)
    expect(res.headers.get("Content-Type")).toBe("image/png")
    expect((await res.arrayBuffer()).byteLength).toBeGreaterThan(5000)
  })

  it("answers 404 for an unknown case, with the app still in the page", async () => {
    const res = await get("/arende/nope")
    expect(res.status).toBe(404)
    const html = await res.text()
    expect(html).toContain('<meta name="robots" content="noindex">')
    expect(html).toContain('<div id="root">')
    expect(html).toContain("<title>Sidan finns inte · Politikerkollen</title>")
  })

  it("answers 404 for a document the model does not hold", async () => {
    expect((await get("/api/cases/nope")).status).toBe(404)
  })
})

describe("what is ahead", () => {
  beforeAll(async () => {
    vi.useFakeTimers({
      now: new Date("2026-12-29T12:00:00Z"),
      toFake: ["Date"],
    })
    for (const [file, kind] of [
      [skrivelse, "prop"],
      [strategy, "prop"],
      [juu7, "bet"],
    ] as const) {
      const rows = documentRows(DocumentFile.parse(file).dokumentstatus)
      const { dok_id: id, rm, titel: title, datum: date } = rows.dokument
      await runBatched(
        env.DB,
        writeDocument(env.DB, rows, {
          ...{
            id,
            rm,
            kind,
            title,
            date,
            preview: "",
            summary: "",
            people: "",
          },
          ...{ done: null, from_id: null, from_name: null },
          ...{ to_id: null, to_name: null },
        })
      )
    }
  })
  afterAll(() => vi.useRealTimers())

  it("lists new government documents and the days with decisions", async () => {
    const front = V1Front.parse(await (await get("/api/v1/front")).json())
    expect(front.government.map((d) => d.id)).toEqual(["HE0324", "HD03274"])
    expect(front.planned).toEqual([
      {
        date: "2027-01-20",
        items: [
          {
            id: "HE01JuU7",
            title: expect.any(String),
            committee: "Justitieutskottet",
            motions: expect.any(Number),
          },
        ],
      },
    ])
    expect(front.odds.granted).toBeLessThanOrEqual(front.odds.handled)
  })

  it("tells of a document before any committee has reported on it", async () => {
    const a = Ahead.parse(await (await get("/api/cases/HE0324")).json())
    expect(a).toMatchObject({ id: "HE0324", report: null })
    const page = await get("/arende/HE0324")
    expect(page.status).toBe(200)
    expect(await page.text()).toContain(
      "Justitieutskottet får skrivelsen 13 januari."
    )
  })

  it("opens the planned report from the document it is about", async () => {
    for (const id of ["HD03274", "HE01JuU7"]) {
      const a = Ahead.parse(await (await get(`/api/cases/${id}`)).json())
      expect(a).toMatchObject({ id: "HE01JuU7", doc: { id: "HD03274" } })
    }
  })
})

describe("pages", () => {
  it("writes an ärende's answer, votes, sources and data into its page", async () => {
    const html = await (await get("/arende/HC01SoU24/punkt/1")).text()
    // A vote's page stands behind the ärende's.
    expect(html).toContain(
      '<link rel="canonical" href="https://politikerkollen.org/arende/HC01SoU24">'
    )
    expect(html).toContain("motförslaget vann med 2 röster mot 1")
    expect(html).toContain("Hur röstade partierna?")
    expect(html).toContain("För motförslaget: S.")
    expect(html).toContain("Betänkande 2024/25:SoU24")
    const data = html.match(
      /<script type="application\/json" id="page-data">(.*?)<\/script>/s
    )![1]!
    const page = JSON.parse(data) as { id: string; case: unknown }
    expect(page.id).toBe("HC01SoU24")
    expect(Case.parse(page.case).id).toBe("HC01SoU24")
  })

  it("lists the week's decisions as links", async () => {
    const html = await (await get("/vecka/2025-17")).text()
    expect(html).toContain("<title>Riksdagens beslut vecka 17 2025")
    expect(html).toContain('href="/arende/HC01SoU24"')
    expect(html).toContain('href="/vecka/2025-16"')
    expect((await get("/vecka/2025-99")).status).toBe(404)
  })

  it("gives the fixed pages their own title, address and text", async () => {
    for (const [path, title, text] of [
      ["/", "så röstade partierna i riksdagen", "Vad riksdagen beslutade"],
      ["/om", "Om Politikerkollen", "86 av 785"],
      ["/ai", "Claude eller ChatGPT", "https://politikerkollen.org/mcp"],
      ["/parti/S", "Socialdemokraterna i riksdagen", "Socialdemokraterna"],
      ["/sok", "Sök bland riksdagens beslut", "motioner"],
      ["/trender", "Trender", "oftare"],
    ]) {
      const html = await (await get(path!)).text()
      expect(html.match(/<title>(.*?)<\/title>/)![1]).toContain(title)
      expect(html).toContain(
        `<link rel="canonical" href="https://politikerkollen.org${path}">`
      )
      expect(html).toContain(text)
    }
    expect((await get("/parti/X")).status).toBe(404)
  })

  it("lists decided ärenden and their weeks in the sitemap", async () => {
    const res = await get("/sitemap.xml")
    expect(res.headers.get("Content-Type")).toContain("application/xml")
    const xml = await res.text()
    expect(xml).toContain(
      "<loc>https://politikerkollen.org/arende/HC01SoU24</loc><lastmod>2025-04-23</lastmod>"
    )
    expect(xml).toContain(
      "<loc>https://politikerkollen.org/vecka/2025-17</loc>"
    )
    expect(xml).not.toContain("HE01AU90") // not decided
  })
})

describe("home", () => {
  // Days around today in Stockholm, the clock the route reads.
  const day = (n: number) =>
    new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Stockholm" }).format(
      new Date(Date.now() + n * 86_400_000)
    )
  const report = (id: string, done: string) =>
    env.DB.prepare(
      `INSERT INTO docs (id, rm, kind, title, preview, summary, people, date, done)
       VALUES (?, '2026/27', 'bet', ?, '', '', '', ?, ?)`
    )
      .bind(id, id, day(-10), done)
      .run()
  beforeAll(async () => {
    await report("HE01FiU98", day(1)) // planned for tomorrow
    await report("HE01FiU99", day(-1)) // decided yesterday, no vote file yet
  })
  const home = async (d: string) =>
    V1Home.parse(await (await get(`/api/v1/home?vecka=${weekOf(d)}`)).json())
      .items

  it("does not call a decision planned for tomorrow decided", async () => {
    const item = (await home(day(1))).find((i) => i.id === "HE01FiU98")
    expect(item).toMatchObject({ decided: false, scheduled: day(1) })
  })

  it("does not call a decision without its votes 'utan omröstning'", async () => {
    const item = (await home(day(-1))).find((i) => i.id === "HE01FiU99")
    expect(item).toMatchObject({ decided: true, pending: true })
    expect(item!.line).not.toContain("utan omröstning")
  })
})

describe("data health", () => {
  const catalog = (updated: string) =>
    new Response(
      `<datasetlista><dataset><namn>votering</namn><rm>2026/27</rm>
      <filnamn>votering-202627.json.zip</filnamn><format>json</format>
      <uppdaterad>${updated}</uppdaterad><url>/dataset/votering/votering-202627.json.zip</url>
      <storlek>1</storlek></dataset></datasetlista>`
    )
  beforeAll(() =>
    env.DB.prepare(
      `INSERT INTO source_file VALUES ('votering-202627.json.zip', 'votering', '2026/27', '2026-12-09 16:41:43', 'k', 0, '[]', '2026-12-10')`
    ).run()
  )
  afterEach(() => vi.restoreAllMocks())

  it("answers 503 with the file when a rebuild has waited past the grace time", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation(async () =>
      catalog("2020-01-01 10:00:00")
    )
    const res = await get("/api/health/data")
    expect(res.status).toBe(503)
    expect(await res.json()).toEqual({
      ok: false,
      behind: [
        {
          file: "votering-202627.json.zip",
          riksdagen: "2020-01-01 10:00:00",
          ours: "2026-12-09 16:41:43",
        },
      ],
    })
  })

  it("is fine when the model holds Riksdagen's build", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation(async () =>
      catalog("2026-12-09 16:41:43")
    )
    const res = await get("/api/health/data")
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ ok: true, behind: [] })
  })
})

describe("mcp", () => {
  const withClient = async <T>(run: (c: Client) => Promise<T>): Promise<T> => {
    const client = new Client({ name: "test", version: "1" })
    await client.connect(
      new StreamableHTTPClientTransport(new URL("https://riksapp.test/mcp"), {
        fetch: (url, init) =>
          exports.default.fetch(
            new Request(url as string, init as RequestInit)
          ),
      })
    )
    try {
      return await run(client)
    } finally {
      await client.close()
    }
  }
  const call = (name: string, args: Record<string, unknown> = {}) =>
    withClient(async (c) => {
      const r = await c.callTool({ name, arguments: args })
      const text = (r.content as { text: string }[])[0]!.text
      return { isError: r.isError ?? false, text }
    })
  const data = async (name: string, args?: Record<string, unknown>) => {
    const r = await call(name, args)
    expect(r.isError, r.text).toBe(false)
    return JSON.parse(r.text)
  }

  // An answer as the model holds those from before 2024: stylesheet first.
  beforeAll(async () => {
    for (const file of [question, answer]) {
      const rows = documentRows(DocumentFile.parse(file).dokumentstatus)
      await runBatched(env.DB, writeDocument(env.DB, rows, null))
    }
    await env.DB.prepare(
      `UPDATE dokument SET text = 'div.dok {max-width: 520px;}' || char(10) ||
         'li.wdlist, p {' || char(10) || 'font-family:verdana;' || char(10) || '}' ||
         char(10) || text WHERE dok_id = 'HA121'`
    ).run()
  })

  it("lists read-only tools", async () => {
    const { tools } = await withClient((c) => c.listTools())
    expect(tools.map((t) => t.name).sort()).toEqual([
      "get_case",
      "get_debate",
      "get_questions",
      "get_week",
      "search",
    ])
    expect(tools.every((t) => t.annotations?.readOnlyHint)).toBe(true)
  })

  it("answers a client that speaks the 2025 protocol", async () => {
    const res = await exports.default.fetch("https://riksapp.test/mcp", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json, text/event-stream",
        Origin: "https://ai.example",
      },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "initialize",
        params: {
          protocolVersion: "2025-06-18",
          capabilities: {},
          clientInfo: { name: "old", version: "1" },
        },
      }),
    })
    expect(res.status).toBe(200)
    expect(res.headers.get("Access-Control-Allow-Origin")).toBe("*")
    expect(await res.text()).toContain("politikerkollen")
  })

  it("searches, with a link to the page here, and keeps to one kind", async () => {
    const found = await data("search", { query: "försäljning" })
    expect(found).toMatchObject({
      more: false,
      hits: [{ id: "HC01SoU24", url: "https://riksapp.test/arende/HC01SoU24" }],
    })
    const bills = await data("search", { query: "försäljning", kind: "prop" })
    expect(bills.hits).toEqual([])
  })

  it("opens an ärende with each party's votes", async () => {
    const c = await data("get_case", { id: "HC01SoU24" })
    expect(c.points[0]).toMatchObject({
      url: "https://riksapp.test/arende/HC01SoU24/punkt/1",
      totals: { Ja: 1, Nej: 2 },
      parties: { S: { line: "Nej", Ja: 1, Nej: 2 } },
    })
    expect(c.points[1].votes).toBe("not loaded here yet")
  })

  it("reads a question with its answer, without the page's stylesheet", async () => {
    const dm = await data("get_questions", { id: "HA111" })
    expect(dm.asker).toBe("Rickard Nordin (C)")
    expect(dm.questions[0].answer.text).toMatch(
      /^Rickard Nordin har frågat mig/
    )
  })

  it("tells the week with its results", async () => {
    const w = await data("get_week", { week: "2025-17" })
    expect(w).toMatchObject({
      from: "2025-04-21",
      url: "https://riksapp.test/vecka/2025-17",
    })
    expect(w.items.map((i: { id: string }) => i.id)).toContain("HC01SoU24")
  })

  it("says what to do about an id it does not know", async () => {
    const r = await call("get_case", { id: "nope" })
    expect(r).toMatchObject({ isError: true })
    expect(r.text).toContain("Use search")
  })
})
