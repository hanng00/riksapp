import { bindings, defineConfig } from "cf/config"
import * as entrypoint from "./worker/index.ts" with { type: "cf-worker" }

export default defineConfig({
  worker: {
    name: "riksapp",
    compatibilityDate: "2026-12-07",
    entrypoint,
    observability: { enabled: true },
    // The built web app. /api/* goes to the Worker; every other path that is
    // not a file gets index.html, so client-side routes work on reload.
    assets: {
      notFoundHandling: "single-page-application",
      runWorkerFirst: ["/api/*"],
    },
    env: {
      // Whole debates, written nightly by apps/pipeline. `cf deploy`
      // creates the bucket if it doesn't exist.
      DATA: bindings.r2({ name: "riksapp-data" }), // = BUCKET in @workspace/shared
      // Lists and full-text search, filled nightly by apps/pipeline.
      SEARCH: bindings.d1({ name: "riksapp-search" }), // = SEARCH_DB in @workspace/shared
      DEFAULT_RM: bindings.text(""),
    },
  },
})
