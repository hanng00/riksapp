import { bindings, defineConfig, exports } from "cf/config"
import * as entrypoint from "./src/index.ts" with { type: "cf-worker" }

export default defineConfig({
  worker: {
    name: "riksapp-pipeline",
    compatibilityDate: "2026-12-07",
    entrypoint,
    observability: { enabled: true },
    exports: {
      // 04:30 Swedish winter time, after Riksdagen rebuilds its zips.
      // Fills in the two previous riksmöten by itself. For older years, start
      // it by hand from the dashboard with {"rms": ["2023/24"]}.
      Ingest: exports.workflow({
        name: "riksapp-ingest",
        schedules: "30 3 * * *",
      }),
    },
    env: {
      DATA: bindings.r2({ name: "riksapp-data" }), // = BUCKET in @workspace/shared
      // The search index the Workflow fills. `cf deploy` creates it.
      SEARCH: bindings.d1({ name: "riksapp-search" }), // = SEARCH_DB in @workspace/shared
    },
  },
})
