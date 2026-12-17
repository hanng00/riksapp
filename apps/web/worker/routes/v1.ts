/**
 * v1, tried out beside the current app: the home list as what changed in the
 * week, and a party beside the others with the votes behind each share.
 * Worked out from the pipeline's D1 facts on each read.
 */
import { Hono } from "hono"
import {
  committeeName,
  pairHistory,
  parseWeek,
  weekOf,
  weekRange,
  weeksBetween,
  partyContext,
  reportId,
  reportKey,
  reportState,
  utskottOf,
  stateLine,
  voteOutcome,
  winningSide,
  type V1Constituency,
  type V1Home,
  type V1PointLines,
} from "@workspace/shared"
import {
  changedReports,
  decidedDays,
  constituencies,
  constituencyMembers,
  pointLines,
  datedPartyLines,
  latestVoteDay,
  nextDecisionDay,
  reportTitles,
  reportVotes,
  voteFacts,
  votesBuiltOn,
} from "@workspace/store"
import type { AppEnv } from "../env.ts"
import { cases } from "./cases.ts"

export const v1 = new Hono<AppEnv>()

/** YYYY-MM-DD in Stockholm, the Riksdag's clock. */
const stockholmDay = (d = new Date()) =>
  new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Stockholm" }).format(d)
const addDays = (iso: string, n: number) =>
  new Date(Date.parse(`${iso}T00:00:00Z`) + n * 86_400_000)
    .toISOString()
    .slice(0, 10)

/**
 * The days a `?vecka=` names: a week, "2026-50", Monday to Sunday; or, from
 * links made before weeks had addresses, a count back from today ("1": the
 * seven days before the last seven).
 */
function daysOf(q: string | undefined, today: string) {
  if (q && parseWeek(q))
    return { ...weekRange(q), current: q === weekOf(today) }
  const back = Math.max(0, Math.min(52, Number(q ?? 0) || 0))
  const to = addDays(today, -7 * back)
  return { from: addDays(to, -6), to, current: back === 0 }
}

/** The home list for a week: `?vecka=2026-50`. */
v1.get("/home", async (c) => {
  const db = c.env.DB
  const today = stockholmDay()
  const { from, to, current } = daysOf(c.req.query("vecka"), today)

  const [reports, next, updated, votesIn] = await Promise.all([
    changedReports(db, from, to),
    current ? nextDecisionDay(db, today) : null,
    latestVoteDay(db),
    votesBuiltOn(db),
  ])
  const state = (r: (typeof reports)[number]) =>
    reportState(r.done, today, votesIn)
  // Decided this week: on or before today. A later day is only planned.
  const decided = reports.filter(
    (r) =>
      (state(r) === "decided" || state(r) === "awaiting") &&
      r.done! >= from &&
      r.done! <= to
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
        pending: isDecided && state(r) === "awaiting",
        scheduled: state(r) === "scheduled" ? r.done : null,
        committee: committeeName(utskottOf(r.id.slice(4)) ?? ""),
        line: stateLine({
          date: r.date,
          done: isDecided || state(r) === "scheduled" ? r.done : null,
          today,
          votesIn,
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
      pending: decided.filter((r) => state(r) === "awaiting").length,
      published: reports.length - decided.length,
      votes,
      close,
      next,
    },
    items,
    updated,
  }
  // Short while v1 changes shape often: a stale body would not parse.
  c.header("Cache-Control", `public, max-age=${current ? 60 : 3600}`)
  return c.json(body)
})

/**
 * Every week Hem can show, newest first, from the first in the data to this
 * one: how many reports were decided in each, how many of them went to a
 * vote (contested), and how many votes. The calendar and the week strip
 * draw from it, so a reader sees where there is something before going.
 */
v1.get("/weeks", async (c) => {
  const today = stockholmDay()
  const [days, votesIn] = await Promise.all([
    decidedDays(c.env.DB, today),
    votesBuiltOn(c.env.DB),
  ])
  const none = { decided: 0, contested: 0, votes: 0, pending: 0 }
  const byWeek = new Map<string, typeof none>()
  for (const d of days) {
    const k = weekOf(d.day)
    const w = byWeek.get(k) ?? { ...none }
    w.decided += d.decided
    w.contested += d.contested
    w.votes += d.votes
    // Decided after the vote file we hold was built: its votes may be on
    // their way, so "no vote" there is not yet a fact.
    if (reportState(d.day, today, votesIn) === "awaiting")
      w.pending += d.decided
    byWeek.set(k, w)
  }
  const first = days[0] ? weekOf(days[0].day) : weekOf(today)
  const weeks = weeksBetween(first, weekOf(today))
    .reverse()
    .map((k) => ({
      week: k,
      ...weekRange(k),
      ...(byWeek.get(k) ?? none),
    }))
  c.header("Cache-Control", "public, max-age=300")
  return c.json(weeks)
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
  c.header("Cache-Control", "public, max-age=60")
  return c.json(ctx)
})

/**
 * Every contested vote two parties both took part in, newest first, a page
 * at a time: `?offset=8&limit=20`, `&utskott=SoU` as for /party.
 */
v1.get("/party/:parti/med/:other", async (c) => {
  const parti = c.req.param("parti")
  const other = c.req.param("other")
  const utskott = c.req.query("utskott")?.match(/^\p{Lu}\p{L}*$/u)?.[0] ?? null
  const limit = Math.max(1, Math.min(50, Number(c.req.query("limit")) || 20))
  const offset = Math.max(0, Number(c.req.query("offset")) || 0)
  const lines = await datedPartyLines(c.env.DB, utskott ?? undefined)
  const scoped = utskott
    ? lines.filter(
        (l) => l.beteckning.match(/^\p{Lu}\p{L}*?(?=\d)/u)?.[0] === utskott
      )
    : lines
  const all = pairHistory(scoped, parti, other)
  const items = all.slice(offset, offset + limit)
  const titles = await reportTitles(
    c.env.DB,
    items.map((r) => r.dokId)
  )
  for (const r of items) r.title = titles.get(r.dokId) ?? null
  c.header("Cache-Control", "public, max-age=300")
  return c.json({ total: all.length, items })
})

/** The constituencies of the members sitting now, for "Dina ledamöter". */
v1.get("/valkretsar", async (c) => {
  c.header("Cache-Control", "public, max-age=60")
  return c.json(await constituencies(c.env.DB))
})

/**
 * Dina ledamöter: the members sitting for `valkrets`, and each vote in the
 * last year where one voted otherwise than their party, with its ärende.
 */
v1.get("/valkrets/:namn", async (c) => {
  const valkrets = c.req.param("namn")
  const since = addDays(stockholmDay(), -365)
  const { members, breaks } = await constituencyMembers(
    c.env.DB,
    valkrets,
    since
  )
  const titles = await reportTitles(
    c.env.DB,
    breaks.map((b) => reportId(b.rm, b.beteckning))
  )
  const body: V1Constituency = {
    valkrets,
    since,
    members: members.map((m) => ({
      id: m.intressent_id,
      name: m.namn,
      party: m.parti,
      present: m.present,
      breaks: breaks
        .filter((b) => b.intressent_id === m.intressent_id)
        .map((b) => {
          const dokId = reportId(b.rm, b.beteckning)
          return {
            dokId,
            title: titles.get(dokId) ?? null,
            punkt: b.punkt,
            date: b.datum,
            vote: b.rost,
            line: b.line,
          }
        }),
    })),
  }
  c.header("Cache-Control", "public, max-age=60")
  return c.json(body)
})

/**
 * Each party's line on the points you answered: `?p=HC01SoU24:2,HD01AU6:1`.
 * The answers themselves stay on the device; only which points travel.
 */
v1.get("/lines", async (c) => {
  const points = (c.req.query("p") ?? "")
    .split(",")
    .slice(0, 200)
    .map((s) => {
      const [dokId = "", punkt = ""] = s.split(":")
      const key = reportKey(dokId)
      return key && /^\d+$/.test(punkt) ? { dokId, punkt, ...key } : null
    })
    .filter((p) => p !== null)
  const [lines, titles] = await Promise.all([
    pointLines(c.env.DB, points),
    reportTitles(
      c.env.DB,
      points.map((p) => p.dokId)
    ),
  ])
  const body: V1PointLines = points
    .map((p) => {
      const mine = lines.filter(
        (l) =>
          l.rm === p.rm &&
          l.beteckning === p.beteckning &&
          l.punkt === p.punkt &&
          l.line
      )
      return {
        dokId: p.dokId,
        punkt: p.punkt,
        title: titles.get(p.dokId) ?? null,
        date: mine[0]?.datum ?? null,
        lines: Object.fromEntries(mine.map((l) => [l.parti, l.line!])),
      }
    })
    .filter((p) => Object.keys(p.lines).length > 0)
  c.header("Cache-Control", "public, max-age=60")
  return c.json(body)
})

/**
 * Experiment: the week in one request. The home list plus every decided
 * report's case, so a front page is one round trip, not one per report.
 * The cases are worked out here exactly as /cases/:dokId does.
 */
v1.get("/week", async (c) => {
  const q = c.req.query("vecka") ?? "0"
  const home = await (
    await v1.request(
      `/home?vecka=${encodeURIComponent(q)}`,
      {},
      c.env,
      c.executionCtx
    )
  ).json<V1Home>()
  const ids = home.items.filter((i) => i.decided).map((i) => i.id)
  const bodies = await Promise.all(
    ids.map(async (id) => {
      const r = await cases.request(`/${id}`, {}, c.env, c.executionCtx)
      return r.ok ? r.json() : null
    })
  )
  // A week that is over does not change, short of a correction overnight.
  const past = !daysOf(q, stockholmDay()).current
  c.header("Cache-Control", `public, max-age=${past ? 3600 : 60}`)
  return c.json({
    home,
    cases: Object.fromEntries(ids.map((id, i) => [id, bodies[i]])),
  })
})
