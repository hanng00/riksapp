/**
 * The one place the Worker talks to data.riksdagen.se. Upstream says
 * `Cache-Control: private` and returns HTTP 500 pages under parallel load, so
 * every call goes through the Cache API with our own TTLs, a small
 * concurrency limit and retries. Responses are validated with zod.
 */
import type { z } from "zod"

/** How long a response stays fresh, by kind of data. */
export const TTL = {
  /** Speeches, closed votes and photos never change. */
  forever: 60 * 60 * 24 * 365,
  /** The full MP list. */
  day: 60 * 60 * 24,
  /** Per-MP lists (speeches, votes, motions) and document links. */
  hour: 60 * 60,
  /** What happened in the chamber today. */
  minutes: 60 * 10,
} as const

/** The part of ExecutionContext we use; Hono's and workerd's types differ. */
export type Background = { waitUntil(promise: Promise<unknown>): void }

export class UpstreamError extends Error {
  constructor(
    readonly url: string,
    readonly status: number
  ) {
    super(`Riksdagen returned ${status} for ${url}`)
  }
}

const MAX_PARALLEL = 6
const RETRIES = 3

/**
 * Each request keeps its own count: a Worker cannot resolve one request's
 * promise from another, so a queue they shared would leave some hanging.
 */
type Queue = { active: number; waiting: Array<() => void> }
const queues = new WeakMap<Background, Queue>()

async function limited<T>(ctx: Background, fn: () => Promise<T>): Promise<T> {
  const q = queues.get(ctx) ?? { active: 0, waiting: [] }
  queues.set(ctx, q)
  if (q.active >= MAX_PARALLEL)
    await new Promise<void>((r) => q.waiting.push(r))
  q.active++
  try {
    return await fn()
  } finally {
    q.active--
    q.waiting.shift()?.()
  }
}

async function fetchWithRetry(url: string, ctx: Background): Promise<Response> {
  let status = 0
  for (let attempt = 0; attempt < RETRIES; attempt++) {
    const res = await limited(ctx, () =>
      fetch(url, { headers: { "User-Agent": "riksapp" } })
    ).catch(() => null)
    if (res?.ok) return res
    status = res?.status ?? 0
    if (status >= 400 && status < 500) break
    await new Promise((r) => setTimeout(r, 300 * 2 ** attempt))
  }
  throw new UpstreamError(url, status)
}

/** GET through the edge cache. */
export async function cachedFetch(
  url: string,
  ttl: number,
  ctx: Background
): Promise<Response> {
  const cache = caches.default
  const hit = await cache.match(url)
  if (hit) return hit

  const res = await fetchWithRetry(url, ctx)
  const stored = new Response(res.body, res)
  stored.headers.set("Cache-Control", `public, max-age=${ttl}`)
  stored.headers.delete("Set-Cookie")
  ctx.waitUntil(cache.put(url, stored.clone()))
  return stored
}

/** GET a body as text through the edge cache. */
export async function fetchText(
  url: string,
  ttl: number,
  ctx: Background
): Promise<string> {
  return (await cachedFetch(url, ttl, ctx)).text()
}

/** GET, parse and validate upstream JSON. Riksdagen sometimes adds a BOM. */
export async function fetchJson<S extends z.ZodType>(
  url: string,
  schema: S,
  ttl: number,
  ctx: Background
): Promise<z.infer<S>> {
  const text = await fetchText(url, ttl, ctx)
  return schema.parse(JSON.parse(text.replace(/^\uFEFF/, "")))
}

/**
 * Answer with JSON we assembled, through the edge cache: the same URL gets
 * the same answer for `ttl` seconds without asking Riksdagen again.
 */
export async function cachedJson(
  url: string,
  ttl: number,
  ctx: Background,
  build: () => Promise<unknown>
): Promise<Response> {
  const cache = caches.default
  const hit = await cache.match(url)
  if (hit) return hit
  const res = Response.json(await build(), {
    headers: { "Cache-Control": `public, max-age=${ttl}` },
  })
  ctx.waitUntil(cache.put(url, res.clone()))
  return res
}
