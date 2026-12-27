/** Every page but an ärende's (share.ts), and the sitemap that lists them. */
import { Hono } from "hono"
import {
  addWeeks,
  HEAD,
  longDay,
  parseWeek,
  partyHead,
  PARTY_NAMES,
  SITE,
  weekHead,
  weekOf,
  weekRange,
  weeksBetween,
} from "@workspace/shared"
import { decidedReports } from "@workspace/store"
import { stockholmDay } from "../clock.ts"
import type { AppContext, AppEnv } from "../env.ts"
import { appPage, notFoundPage, writePage } from "../page.ts"
import { aiHtml, decisionsHtml, omHtml, plainHtml } from "../text.ts"
import { TTL } from "../upstream.ts"

export const pages = new Hono<AppEnv>()

/** How many decisions Hem links to: some weeks have none of their own. */
const LATEST = 30

/** The page needs the model; without it, the app as it is can say so. */
const orApp = async (c: AppContext, page: () => Promise<Response>) => {
  try {
    return await page()
  } catch (e) {
    console.warn("Page without its text", c.req.path, e)
    return appPage(c)
  }
}

pages.get("/", (c) =>
  orApp(c, async () => {
    const today = stockholmDay()
    const latest = await decidedReports(c.env.DB, "", today, LATEST)
    const week = weekOf(today)
    return writePage(c, {
      ...HEAD.hem,
      path: "/",
      html: decisionsHtml(
        "Vad riksdagen beslutade",
        HEAD.hem.description,
        latest,
        week,
        week
      ),
    })
  })
)

pages.get("/vecka/:week", (c) =>
  orApp(c, async () => {
    const asked = c.req.param("week")
    const now = weekOf(stockholmDay())
    if (!parseWeek(asked)) return notFoundPage(c)
    const { from, to } = weekRange(asked)
    const week = weekOf(from) // "2026-5" and "2026-05" are one week
    if (week > now) return notFoundPage(c)
    const today = stockholmDay()
    const head = weekHead(week)
    return writePage(c, {
      ...head,
      path: week === now ? "/" : `/vecka/${week}`,
      html: decisionsHtml(
        `Riksdagens beslut ${longDay(from)} – ${longDay(to)}`,
        head.description,
        await decidedReports(c.env.DB, from, to < today ? to : today),
        week,
        now
      ),
    })
  })
)

pages.get("/om", (c) =>
  writePage(c, { ...HEAD.om, path: "/om", html: omHtml() })
)
pages.get("/ai", (c) =>
  writePage(c, { ...HEAD.ai, path: "/ai", html: aiHtml() })
)
for (const [path, head] of [
  ["/sok", HEAD.sok],
  ["/trender", HEAD.trender],
] as const)
  pages.get(path, (c) =>
    writePage(c, {
      ...head,
      path,
      html: plainHtml(head.title, head.description),
    })
  )
// One trend is the same page with a term picked: the list stands for it.
pages.get("/trender/:id", (c) =>
  writePage(c, {
    ...HEAD.trender,
    path: "/trender",
    html: plainHtml(HEAD.trender.title, HEAD.trender.description),
  })
)
pages.get("/parti/:parti", (c) => {
  const code = c.req.param("parti")
  const name = PARTY_NAMES[code]
  if (!name) return notFoundPage(c)
  const head = partyHead(name)
  return writePage(c, {
    ...head,
    path: `/parti/${code}`,
    html: plainHtml(name, head.description),
  })
})

/** Every decided ärende, every week with one, and the fixed pages. */
pages.get("/sitemap.xml", async (c) => {
  const today = stockholmDay()
  const reports = await decidedReports(c.env.DB, "", today)
  const now = weekOf(today)
  const lastIn = new Map<string, string>() // newest first: the first seen stays
  for (const r of reports) {
    const k = weekOf(r.done)
    if (!lastIn.has(k)) lastIn.set(k, r.done)
  }
  const oldest = reports.at(-1)
  const weeks = oldest
    ? weeksBetween(weekOf(oldest.done), addWeeks(now, -1)).filter((k) =>
        lastIn.has(k)
      )
    : []
  const urls: [string, string?][] = [
    ["/", reports[0]?.done],
    ["/om"],
    ["/ai"],
    ["/trender"],
    ...Object.keys(PARTY_NAMES).map((x): [string] => [`/parti/${x}`]),
    ...weeks.map((k): [string, string] => [`/vecka/${k}`, lastIn.get(k)!]),
    ...reports.map((r): [string, string] => [
      `/arende/${encodeURIComponent(r.id)}`,
      r.done,
    ]),
  ]
  const xml = urls
    .map(
      ([path, mod]) =>
        `<url><loc>${SITE}${path}</loc>${mod ? `<lastmod>${mod.slice(0, 10)}</lastmod>` : ""}</url>`
    )
    .join("\n")
  return c.body(
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${xml}\n</urlset>\n`,
    200,
    {
      "Content-Type": "application/xml; charset=utf-8",
      "Cache-Control": `public, max-age=${TTL.hour}`,
    }
  )
})
