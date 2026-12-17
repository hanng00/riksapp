import type { Context } from "hono"
import { Riksmote, riksmoteFor } from "@workspace/shared"

export interface Bindings {
  /** The built web app; /arende/… pages are read from it to add share tags. */
  ASSETS: Fetcher
  /** Whole debates written nightly by apps/pipeline. */
  DATA: R2Bucket
  /** The model, its facts and the search index; filled nightly by apps/pipeline. */
  DB: D1Database
  /** Riksmöte used when a request names none. Empty means the current one. */
  DEFAULT_RM: string
}

export type AppEnv = { Bindings: Bindings }
export type AppContext = Context<AppEnv>

/** `?rm=2024/25`, else DEFAULT_RM, else the riksmöte running today. */
export function riksmoteOf(c: AppContext): string {
  const asked = Riksmote.safeParse(c.req.query("rm") || c.env.DEFAULT_RM)
  return asked.success ? asked.data : riksmoteFor(new Date())
}
