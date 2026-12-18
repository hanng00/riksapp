/**
 * Is the model keeping up with Riksdagen? `/api/health/data` answers 503 when
 * a file Riksdagen rebuilt over a day and a half ago is still not loaded, so
 * an uptime monitor pointed at it alerts when the nightly load stalls.
 */
import { Hono } from "hono"
import {
  behind,
  DATA_HOST,
  MODEL_FROM,
  modelFiles,
  parseCatalog,
} from "@workspace/riksdagen"
import { loadedFiles } from "@workspace/store"
import type { AppEnv } from "../env.ts"
import { UpstreamError } from "../upstream.ts"

/** Riksdagen rebuilds in the day; the load runs at 04:30. 36 h leaves a night to spare. */
const GRACE_HOURS = 36

export const health = new Hono<AppEnv>()

health.get("/data", async (c) => {
  const res = await fetch(`${DATA_HOST}/dataset/katalog/dataset.xml`)
  if (!res.ok)
    throw new UpstreamError(
      `${DATA_HOST}/dataset/katalog/dataset.xml`,
      res.status
    )
  const wanted = modelFiles(parseCatalog(await res.text()), MODEL_FROM)
  const late = behind(
    wanted,
    await loadedFiles(c.env.DB),
    new Date(),
    GRACE_HOURS
  )
  if (late.length) console.error("Model is behind Riksdagen", late)
  c.header("Cache-Control", "no-store")
  return c.json(
    { ok: late.length === 0, behind: late },
    late.length ? 503 : 200
  )
})
