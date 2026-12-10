import { bindings, defineConfig, exports } from "cf/config"
import * as entrypoint from "./src/index.ts" with { type: "cf-worker" }

export default defineConfig({
  worker: {
    name: "riksapp-pipeline",
    compatibilityDate: "2026-12-07",
    entrypoint,
    observability: { enabled: true },
    // Loading a 135 MB document zip parses thousands of files in one step.
    limits: { cpuMs: 300_000 },
    exports: {
      // 04:30 Swedish winter time, after Riksdagen rebuilds its zips.
      // Loads every changed bulk zip into D1 (from 2022/23), then builds the
      // debates, filling in the two previous riksmöten by itself. For older
      // debates, start it from the dashboard with {"rms": ["2023/24"]}.
      Ingest: exports.workflow({
        name: "riksapp-ingest",
        schedules: "30 3 * * *",
      }),
      // One per changed zip, started by Ingest.
      LoadFile: exports.workflow({ name: "riksapp-load-file" }),
    },
    env: {
      DATA: bindings.r2({ name: "riksapp-data" }), // = BUCKET in @workspace/shared
      // The model, its facts and the search index. `cf deploy` creates it.
      DB: bindings.d1({ name: "riksapp" }),
    },
  },
})
