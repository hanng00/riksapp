/**
 * RiksApp's Worker. It serves the web app's static files and owns every /api
 * route, each assembled live from data.riksdagen.se and edge-cached, or read
 * from what apps/pipeline stores nightly (debates in R2; the model, its vote
 * facts and the search index in D1).
 */
import { Hono } from "hono"
import { ZodError } from "zod"
import type { AppEnv } from "./env.ts"
import { accounts } from "./routes/accounts.ts"
import { cases } from "./routes/cases.ts"
import { chats } from "./routes/chats.ts"
import { dms } from "./routes/dms.ts"
import { feed } from "./routes/feed.ts"
import { parties } from "./routes/parties.ts"
import { photos } from "./routes/photos.ts"
import { v1 } from "./routes/v1.ts"
import { trends } from "./routes/trends.ts"
import { votes } from "./routes/votes.ts"
import { UpstreamError } from "./upstream.ts"

const app = new Hono<AppEnv>().basePath("/api")

app.get("/health", (c) => c.json({ ok: true }))
app.route("/accounts", accounts)
app.route("/accounts", chats)
app.route("/photo", photos)
app.route("/cases", cases)
app.route("/dms", dms)
app.route("/votes", votes)
app.route("/parties", parties)
app.route("/v1", v1)
app.route("/trends", trends)
app.route("/", feed)

app.notFound((c) => c.json({ error: "No such API route" }, 404))

app.onError((err, c) => {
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

export default app satisfies ExportedHandler<AppEnv["Bindings"]>
