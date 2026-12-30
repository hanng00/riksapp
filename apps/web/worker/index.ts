/**
 * Politikerkollen's Worker. It serves the web app's static files and owns every /api
 * route, each assembled live from data.riksdagen.se and edge-cached, or read
 * from what apps/pipeline stores nightly (debates in R2; the model, its vote
 * facts and the search index in D1). It also sees each page first, to give it
 * its own title, text and share card, and answers AI apps at /mcp.
 */
import { Hono } from "hono"
import { ZodError } from "zod"
import type { AppEnv } from "./env.ts"
import { cases } from "./routes/cases.ts"
import { feed } from "./routes/feed.ts"
import { health } from "./routes/health.ts"
import { photo } from "./routes/photo.ts"
import { mcp } from "./routes/mcp.ts"
import { pages } from "./routes/pages.ts"
import { casePage, og } from "./routes/share.ts"
import { v1 } from "./routes/v1.ts"
import { trends } from "./routes/trends.ts"
import { votes } from "./routes/votes.ts"
import { UpstreamError } from "./upstream.ts"

const app = new Hono<AppEnv>().basePath("/api")

app.get("/health", (c) => c.json({ ok: true }))
app.route("/health", health)
app.route("/cases", cases)
app.route("/votes", votes)
app.route("/v1", v1)
app.route("/trends", trends)
app.route("/og", og)
app.route("/photo", photo)
app.route("/", feed)

/** Pages the Worker writes before the app takes over: see page.ts. */
const site = new Hono<AppEnv>()
site.get("/arende/:dokId", casePage)
site.get("/arende/:dokId/punkt/:punkt", casePage)
site.get("/arende/:dokId/kallor", casePage)
site.get("/arende/*", (c) => c.env.ASSETS.fetch(c.req.raw))
site.route("/", pages)
site.route("/mcp", mcp)
site.route("/", app)

site.notFound((c) => c.json({ error: "No such API route" }, 404))

site.onError((err, c) => {
  if (err instanceof UpstreamError) {
    console.warn(err.message)
    return c.json(
      { error: "Riksdagen's API is not answering. Try again soon." },
      502
    )
  }
  if (err instanceof ZodError) {
    console.error("Unexpected data shape", err.issues)
    return c.json({ error: "Riksdagen sent data in an unexpected shape." }, 502)
  }
  console.error(err)
  return c.json({ error: "Something broke on our side." }, 500)
})

export default site satisfies ExportedHandler<AppEnv["Bindings"]>
