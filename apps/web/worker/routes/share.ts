/**
 * A shared ärende link that previews as the vote, the way the hook brief has
 * it: the score first, one plain line, the parties on each side, then "Vad
 * hade du röstat?". The page gets og: tags, `/api/og/:dokId` draws the card
 * (`voteCard`), and the link opens that vote's page, where the poll waits.
 */
import { ImageResponse, type VNode } from "@cf-wasm/og"
import { Hono } from "hono"
import {
  shareLine,
  shortDay,
  voteCard,
  type CardSide,
  type VoteCard,
} from "@workspace/shared"
import type { AppContext, AppEnv } from "../env.ts"
import { TTL } from "../upstream.ts"
import { loadCase } from "./cases.ts"

type Card = { title: string; text: string; vote: VoteCard | null }

/** The card for a case, kept a while in the edge cache: building a case is heavy. */
async function cardOf(
  c: AppContext,
  id: string,
  punkt?: string
): Promise<Card | null> {
  const key = new Request(
    `https://card.riksapp/${encodeURIComponent(id)}?punkt=${encodeURIComponent(punkt ?? "")}`
  )
  const hit = await caches.default.match(key)
  if (hit) return hit.json()
  const found = await loadCase(c, id)
  if (!found) return null
  const card: Card = {
    ...shareLine(found, punkt),
    vote: voteCard(found, punkt),
  }
  c.executionCtx.waitUntil(
    caches.default.put(
      key,
      Response.json(card, {
        headers: { "Cache-Control": `max-age=${TTL.hour}` },
      })
    )
  )
  return card
}

const escape = (s: string) =>
  s.replace(/[&<>"]/g, (ch) => `&#${ch.charCodeAt(0)};`)

/**
 * The app's page for /arende/…, with the case's og: tags in its head. When
 * the case cannot be read, the page as it is: the app shows the error.
 */
export async function casePage(c: AppContext): Promise<Response> {
  const url = new URL(c.req.url)
  const page = await c.env.ASSETS.fetch(new Request(new URL("/", url)))
  const id = c.req.param("dokId")!
  const punkt = c.req.param("punkt")
  const card = await cardOf(c, id, punkt).catch((e: unknown) => {
    console.warn("No share card for", id, e)
    return null
  })
  if (!card || !page.ok) return page

  const v = card.vote
  const id64 = encodeURIComponent(id)
  const at = v
    ? `/arende/${id64}/punkt/${encodeURIComponent(v.punkt)}`
    : `/arende/${id64}`
  const pairs = [
    ["og:type", "article"],
    ["og:site_name", "Politikerkollen"],
    [
      "og:title",
      v ? `${v.won.votes}–${v.lost.votes}. Vad hade du röstat?` : card.title,
    ],
    ["og:description", v ? `${v.line}. ${card.text}` : card.text],
    ["og:url", url.origin + at],
  ]
  if (v)
    pairs.push(
      [
        "og:image",
        `${url.origin}/api/og/${id64}?punkt=${encodeURIComponent(v.punkt)}`,
      ],
      ["og:image:width", "1200"],
      ["og:image:height", "630"]
    )
  const tags = pairs
    .map(([k, val]) => `<meta property="${k}" content="${escape(val!)}">`)
    .concat(
      `<meta name="twitter:card" content="${v ? "summary_large_image" : "summary"}">`,
      `<meta name="description" content="${escape(card.text)}">`
    )
    .join("")
  const out = new HTMLRewriter()
    // The app's own tags say "Politikerkollen"; this page's say the vote.
    .on('meta[property^="og:"], meta[name="description"]', {
      element: (e) => void e.remove(),
    })
    .on("title", {
      element: (e) => void e.setInnerContent(`${card.title} · Politikerkollen`),
    })
    .on("head", { element: (e) => void e.append(tags, { html: true }) })
    .transform(page)
  const res = new Response(out.body, out)
  res.headers.delete("ETag") // not the asset's bytes any more
  return res
}

/** satori's element shape, without JSX in the Worker. */
const h = (
  type: string,
  style: Record<string, unknown>,
  ...children: (VNode | string)[]
): VNode =>
  ({ type, props: { style: { display: "flex", ...style }, children } }) as VNode

/** The parties' own colours, as in globals.css; SD's yellow takes dark text. */
const PARTY: Record<string, string> = {
  V: "#da291c",
  S: "#e8112d",
  MP: "#83cf39",
  C: "#009933",
  L: "#006ab3",
  KD: "#1b3d8f",
  M: "#52bdec",
  SD: "#e3c800",
}
const INK = "#1a1915"
const MUTED = "#6b675e"

const side = (label: string, s: CardSide) =>
  h(
    "div",
    {
      flex: 1,
      flexBasis: 0,
      flexDirection: "column",
      gap: 12,
      padding: 20,
      borderRadius: 16,
      background: "#ebe8df",
    },
    h(
      "div",
      { fontSize: 28, fontWeight: 700, color: INK },
      `${label} · ${s.votes}`
    ),
    h(
      "div",
      { flexWrap: "wrap", gap: 8 },
      ...s.parties.map((p) =>
        h(
          "div",
          {
            fontSize: 26,
            fontWeight: 700,
            padding: "2px 12px",
            borderRadius: 8,
            background: PARTY[p.party] ?? MUTED,
            color: ["SD", "MP", "M"].includes(p.party) ? INK : "#fff",
          },
          `${p.party} ${p.votes}`
        )
      )
    )
  )

export const og = new Hono<AppEnv>()

og.get("/:dokId", async (c) => {
  const card = await cardOf(c, c.req.param("dokId"), c.req.query("punkt"))
  const v = card?.vote
  if (!v) return c.json({ error: "Ingen omröstning att visa." }, 404)
  const image = h(
    "div",
    {
      width: 1200,
      height: 630,
      boxSizing: "border-box",
      flexDirection: "column",
      justifyContent: "space-between",
      padding: "48px 64px",
      background: "#f6f4ee",
      color: INK,
    },
    h(
      "div",
      { justifyContent: "space-between", fontSize: 26, color: MUTED },
      h("div", {}, "Omröstning i riksdagen"),
      h("div", {}, v.decided ? shortDay(v.decided) : "")
    ),
    h(
      "div",
      { fontSize: 150, fontWeight: 700, lineHeight: 1, letterSpacing: -4 },
      String(v.won.votes),
      h("span", { color: "#d92d20" }, "–"),
      String(v.lost.votes)
    ),
    h(
      "div",
      {
        fontSize: v.line.length > 60 ? 36 : 42,
        fontWeight: 700,
        lineHeight: 1.2,
      },
      v.line
    ),
    h(
      "div",
      { width: "100%", gap: 16 },
      side("Vann", v.won),
      side("Förlorade", v.lost)
    ),
    h(
      "div",
      { justifyContent: "space-between", alignItems: "flex-end" },
      h("div", { fontSize: 38, fontWeight: 700 }, "Vad hade du röstat?"),
      h(
        "div",
        { fontSize: 22, color: MUTED },
        `politikerkollen.org · Riksdagens öppna data · ${v.ref}`
      )
    )
  )
  return ImageResponse.async(image, {
    width: 1200,
    height: 630,
    executionCtx: c.executionCtx,
    headers: { "Cache-Control": `public, max-age=${TTL.day}` },
  })
})
