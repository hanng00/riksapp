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
      // Whole debates, written nightly by packages/ingest. `cf deploy`
      // creates the bucket if it doesn't exist.
      DATA: bindings.r2({
        name: "riksapp-data", // = BUCKET in @workspace/shared/storage
        // Local-only S3 endpoint (experimental) so `pnpm ingest:local` can
        // fill the dev bucket. These are not real credentials.
        dev: {
          experimentalS3Credentials: {
            accessKeyId: "local",
            secretAccessKey: "local",
          },
        },
      }),
      DEFAULT_RM: bindings.text(""),
    },
  },
})
