/**
 * riksapp-pipeline: runs the `Ingest` Workflow nightly (see
 * cloudflare.config.ts). In local dev, GET /run?rm=2024/25&rm=2025/26[&force] starts
 * one by hand; deployed, start it from the dashboard with {"rms": [...]}.
 */
import type { IngestParams } from "./ingest.ts"
export { Ingest } from "./ingest.ts"
export { LoadFile } from "./model.ts"

export default {
  async fetch(req, _env, ctx): Promise<Response> {
    const url = new URL(req.url)
    if (url.hostname !== "localhost" || url.pathname !== "/run") {
      return new Response("Not found", { status: 404 })
    }
    const params: IngestParams = {
      rms: url.searchParams.getAll("rm"),
      force: url.searchParams.has("force"),
    }
    const instance: WorkflowInstance = await ctx.exports.Ingest.create({
      params,
    })
    return Response.json({ id: instance.id })
  },
} satisfies ExportedHandler<Env>
