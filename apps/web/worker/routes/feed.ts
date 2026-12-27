/** Full-text search over the D1 index of reports, bills and questions. */
import { Hono } from "hono"
import { DocKind, ftsQuery, toFeedItem, type IndexRow } from "@workspace/shared"
import type { AppContext, AppEnv } from "../env.ts"

export const feed = new Hono<AppEnv>()

/** Our own table, written by apps/pipeline: rows are IndexRows. */
async function rows(c: AppContext, sql: string, ...params: unknown[]) {
  try {
    const { results } = await c.env.DB.prepare(sql)
      .bind(...params)
      .all()
    return results as IndexRow[]
  } catch (e) {
    // No index before the first nightly run: an empty list, not an error.
    console.warn("search index unavailable", e)
    return []
  }
}

/**
 * Full-text search, e.g. ?q=gårdsförsäljning. Words of three letters or more.
 * A page at a time: `&offset=40&limit=41` (asking one more than it shows
 * tells the reader whether there is more). `&beslut=forst` puts decisions
 * first, so the pages keep their order as more are fetched. `&typ=fr` keeps
 * one kind of document.
 */
feed.get("/search", async (c) => {
  const match = ftsQuery(c.req.query("q") ?? "")
  if (!match) return c.json([])
  const limit = Math.max(1, Math.min(100, Number(c.req.query("limit")) || 40))
  const offset = Math.max(0, Math.min(2000, Number(c.req.query("offset")) || 0))
  const decisionsFirst = c.req.query("beslut") === "forst"
  const kind = DocKind.safeParse(c.req.query("typ")).data ?? null
  const hits = await rows(
    c,
    `SELECT d.*, snippet(docs_fts, -1, '«', '»', '…', 40) AS snippet
     FROM docs_fts JOIN docs d ON d.rowid = docs_fts.rowid
     WHERE docs_fts MATCH ?1 AND (?4 IS NULL OR d.kind = ?4)
     ORDER BY ${decisionsFirst ? "(d.kind = 'bet') DESC, " : ""}bm25(docs_fts, 10, 5, 1, 2)
     LIMIT ?2 OFFSET ?3`,
    match,
    limit,
    offset,
    kind
  )
  c.header("Cache-Control", "public, max-age=600")
  return c.json(hits.map(toFeedItem))
})
