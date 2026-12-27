import { bindings, defineConfig } from "cf/config"
import * as entrypoint from "./worker/index.ts" with { type: "cf-worker" }

export default defineConfig({
  worker: {
    name: "riksapp",
    compatibilityDate: "2026-12-07",
    entrypoint,
    observability: { enabled: true },
    // Custom domains. Both are attached in the dashboard too; declaring them
    // here keeps a config-managed deploy from dropping them.
    domains: ["politikerkollen.org", "www.politikerkollen.org"],
    // The built web app. /api/* goes to the Worker, and so do the
    // pages, to get their own title, text and share card (worker/page.ts),
    // the sitemap, and /mcp, for AI apps; every other path that is not a file
    // gets index.html, so client-side routes work on reload.
    assets: {
      notFoundHandling: "single-page-application",
      runWorkerFirst: [
        "/api/*",
        "/mcp",
        "/sitemap.xml",
        "/",
        "/arende/*",
        "/vecka/*",
        "/parti/*",
        "/trender",
        "/trender/*",
        "/sok",
        "/om",
        "/ai",
      ],
    },
    env: {
      ASSETS: bindings.assets(),
      // Whole debates, written nightly by apps/pipeline. `cf deploy`
      // creates the bucket if it doesn't exist.
      DATA: bindings.r2({ name: "riksapp-data" }), // = BUCKET in @workspace/shared
      // The model, its facts and the search index, filled nightly by
      // apps/pipeline. Read-only here.
      DB: bindings.d1({ name: "riksapp" }),
      DEFAULT_RM: bindings.text(""),
    },
  },
})
