/**
 * The layout of the `riksapp-data` R2 bucket. apps/pipeline writes these keys
 * and apps/web reads the debates, so both import this one module.
 */
export const BUCKET = "riksapp-data"

const slug = (rm: string) => rm.replace("/", "")

/** Bronze: Riksdagen's speech zip for a riksmöte, as downloaded. */
export const rawZipKey = (rm: string) => `raw/anforande-${slug(rm)}.json.zip`

/** Silver: one gzipped NDJSON file of speech rows per protocol (chamber day). */
export const silverSpeechesKey = (rm: string, protocol: string) =>
  `silver/speeches/rm=${slug(rm)}/${protocol}.ndjson.gz`

/** Gold: one debate as the app reads it. `id` is `chatId()`. */
export const debateKey = (rm: string, id: string) =>
  `debates/${slug(rm)}/${id}.json`

/** Gold: a summary of every debate in a riksmöte, for chat lists. */
export const debateIndexKey = (rm: string) => `debates/${slug(rm)}/index.json`

/**
 * Gold: which debates were about which document, e.g. a report or an
 * interpellation (`Debate.bet`, Riksdagen's `rel_dok_id`) → debate ids.
 */
export const debatesByDocKey = (rm: string) => `debates/${slug(rm)}/by-doc.json`

/** Gold: Trender's overview, every term's summary, built nightly. */
export const trendsIndexKey = "trends/index.json"

/** Gold: one trend's summary and documents, built nightly. */
export const trendKey = (id: string) => `trends/${id}.json`
