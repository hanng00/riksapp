/**
 * v1, tried out beside the current app: the home list as what changed in the
 * week, and a party beside the others with the votes behind each share.
 * Worked out from the pipeline's D1 facts on each read.
 */
import { Hono } from "hono"
import {
  committeeName,
  partyContext,
  utskottOf,
  stateLine,
  voteOutcome,
  winningSide,
  type V1Home,
} from "@workspace/shared"
import {
  changedReports,
  datedPartyLines,
  nextDecisionDay,
  reportTitles,
  reportVotes,
  voteFacts,
} from "@workspace/store"
import type { AppEnv } from "../env.ts"
import { TTL } from "../upstream.ts"

export const v1 = new Hono<AppEnv>()

/** YYYY-MM-DD in Stockholm, the Riksdag's clock. */
const stockholmDay = (d = new Date()) =>
  new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Stockholm" }).format(d)
const addDays = (iso: string, n: number) =>
  new Date(Date.parse(`${iso}T00:00:00Z`) + n * 86_400_000)
    .toISOString()
    .slice(0, 10)

/** The home list: `?vecka=0` is the seven days up to today, 1 the seven before. */
v1.get("/home", async (c) => {
  const db = c.env.DB
  const today = stockholmDay()
  const back = Math.max(0, Math.min(52, Number(c.req.query("vecka") ?? 0) || 0))
  const to = addDays(today, -7 * back)
  const from = addDays(to, -6)

  const [reports, next] = await Promise.all([
    changedReports(db, from, to),
    back === 0 ? nextDecisionDay(db, today) : null,
  ])
  const decided = reports.filter(
    (r) => r.done && r.done >= from && r.done <= to
  )
  const votesBy = await reportVotes(
    db,
    decided.map((r) => ({ rm: r.rm, beteckning: r.id.slice(4) }))
  )
  const ids = [...votesBy.values()].flat()
  const facts = new Map()
  for (let i = 0; i < ids.length; i += 90)
    for (const [k, v] of await voteFacts(db, ids.slice(i, i + 90)))
      facts.set(k, v)

  let votes = 0
  let close = 0
  const items = reports
    .map((r) => {
      const isDecided = decided.includes(r)
      const vs = (votesBy.get(`${r.rm}|${r.id.slice(4)}`) ?? [])
        .map((id) => facts.get(id))
        .filter((f) => f !== undefined)
        .map((f) => ({
          ja: f.fact.Ja as number,
          nej: f.fact.Nej as number,
          outcome: f.parties.length ? voteOutcome(f.parties) : null,
        }))
      if (isDecided) {
        votes += vs.length
        close += vs.filter(
          (v) =>
            winningSide({ Ja: v.ja, Nej: v.nej }) && Math.abs(v.ja - v.nej) < 10
        ).length
      }
      return {
        id: r.id,
        title: r.preview || r.title,
        beteckning: r.id.slice(4),
        changed: isDecided ? r.done! : r.date,
        decided: isDecided,
        scheduled: !isDecided && r.done && r.done > today ? r.done : null,
        committee: committeeName(utskottOf(r.id.slice(4)) ?? ""),
        line: stateLine({
          date: r.date,
          done: isDecided ? r.done : r.done && r.done > today ? r.done : null,
          today,
          votes: vs,
        }),
      }
    })
    .sort(
      (a, b) =>
        b.changed.localeCompare(a.changed) || a.title.localeCompare(b.title)
    )

  const body: V1Home = {
    from,
    to,
    signal: {
      decided: decided.length,
      published: reports.length - decided.length,
      votes,
      close,
      next,
    },
    items,
  }
  c.header("Cache-Control", "public, max-age=600")
  return c.json(body)
})

/**
 * One party beside every other: `?utskott=SoU` counts that committee's
 * contested votes, else all of them. Each share comes with its latest votes.
 */
v1.get("/party/:parti", async (c) => {
  const parti = c.req.param("parti")
  const utskott = c.req.query("utskott")?.match(/^\p{Lu}\p{L}*$/u)?.[0] ?? null
  const lines = await datedPartyLines(c.env.DB, utskott ?? undefined)
  // "SoU" must not count "SoUxx"-like neighbours: keep the committee exact.
  const scoped = utskott
    ? lines.filter(
        (l) => l.beteckning.match(/^\p{Lu}\p{L}*?(?=\d)/u)?.[0] === utskott
      )
    : lines
  const ctx = partyContext(scoped, parti, utskott)
  const titles = await reportTitles(
    c.env.DB,
    ctx.partners.flatMap((p) => p.recent.map((r) => r.dokId))
  )
  for (const p of ctx.partners)
    for (const r of p.recent) r.title = titles.get(r.dokId) ?? null
  c.header("Cache-Control", `public, max-age=${TTL.hour}`)
  return c.json(ctx)
})
