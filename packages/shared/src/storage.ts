/**
 * Where whole debates live in R2. The nightly job writes these keys and the
 * Worker reads them, so both import this one module.
 */
export const BUCKET = "riksapp-data"

/** `id` is `chatId()`. */
export const debateKey = (rm: string, id: string) =>
  `debates/${rm.replace("/", "")}/${id}.json`
