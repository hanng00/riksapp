/**
 * The app's page as the Worker sends it: index.html with this address's own
 * title, description, canonical link and og: tags, and its text inside
 * #root. Search engines and AI apps that run no scripts read that text; a
 * person sees it until the app has loaded and draws the same in its place.
 */
import { SITE, type PageHead } from "@workspace/shared"
import type { AppContext } from "./env.ts"

export type Page = PageHead & {
  /** The address search engines should keep; null: none, leave it out. */
  path: string | null
  /** The page's text, already escaped (see text.ts). */
  html: string
  /** What the app opens with instead of fetching it: see src/lib/seed.ts. */
  data?: unknown
  /** The share card, where it says something else than the page's head. */
  og?: {
    type: string
    title: string
    description: string
    url: string
    image?: string
  }
  status?: number
  /** Seconds a browser may keep the page. */
  maxAge?: number
}

export const escape = (s: string) =>
  s.replace(/[&<>"]/g, (ch) => `&#${ch.charCodeAt(0)};`)

/** index.html as it was built. */
export const appPage = (c: AppContext) =>
  c.env.ASSETS.fetch(new Request(new URL("/", c.req.url)))

export async function writePage(c: AppContext, p: Page): Promise<Response> {
  const page = await appPage(c)
  if (!page.ok) return page
  const og = p.og ?? {
    type: "website",
    title: p.title,
    description: p.description,
    url: SITE + (p.path ?? "/"),
    image: undefined,
  }
  const meta = (key: "name" | "property", k: string, v: string) =>
    `<meta ${key}="${k}" content="${escape(v)}">`
  const tags = [
    p.path === null
      ? meta("name", "robots", "noindex")
      : `<link rel="canonical" href="${escape(SITE + p.path)}">`,
    meta("name", "description", p.description),
    meta("property", "og:type", og.type),
    meta("property", "og:site_name", "Politikerkollen"),
    meta("property", "og:locale", "sv_SE"),
    meta("property", "og:title", og.title),
    meta("property", "og:description", og.description),
    meta("property", "og:url", og.url),
    ...(og.image
      ? [
          meta("property", "og:image", og.image),
          meta("property", "og:image:width", "1200"),
          meta("property", "og:image:height", "630"),
        ]
      : []),
    meta("name", "twitter:card", og.image ? "summary_large_image" : "summary"),
  ]
  // JSON in a script ends at the first "</script": no "<" gets through.
  const data =
    p.data === undefined
      ? ""
      : `<script type="application/json" id="page-data">${JSON.stringify(p.data).replace(/</g, "\\u003c")}</script>`
  const out = new HTMLRewriter()
    // The app's own tags say "Politikerkollen"; this page's say what it is.
    .on('meta[property^="og:"], meta[name="description"]', {
      element: (e) => void e.remove(),
    })
    .on("title", { element: (e) => void e.setInnerContent(p.title) })
    .on("head", {
      element: (e) => void e.append(tags.join(""), { html: true }),
    })
    .on("#root", {
      element: (e) => {
        e.setInnerContent(p.html, { html: true })
        if (data) e.after(data, { html: true })
      },
    })
    .transform(page)
  const res = new Response(out.body, { status: p.status, headers: out.headers })
  res.headers.delete("ETag") // not the asset's bytes any more
  if (p.maxAge) res.headers.set("Cache-Control", `public, max-age=${p.maxAge}`)
  return res
}

/** An address with nothing behind it. The app still opens, and says so. */
export const notFoundPage = (c: AppContext) =>
  writePage(c, {
    title: "Sidan finns inte · Politikerkollen",
    description: "Länken kan vara fel eller gammal.",
    path: null,
    html: "",
    status: 404,
  })
