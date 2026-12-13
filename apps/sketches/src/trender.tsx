/**
 * Trender: four ways to show how much the Riksdag talks about a matter, and
 * who raises it, on live data (/api/trends). A trend counts documents that
 * use the word: motions, questions, interpellations, bills and reports. That
 * is attention, not opinion; where a party stands shows in its votes, so
 * every trend leads to its decisions.
 */
import { useState, type ReactNode } from "react"
import { useQuery } from "@tanstack/react-query"
import { GavelIcon } from "lucide-react"
import { Case, type TrendItem, type TrendSummary } from "@workspace/shared"
import { cn } from "@workspace/ui/lib/utils"

import { LayerHeader, OpenRow, PartyChip, Section } from "@/components/system"
import { votedPoints } from "@/features/v2/model"
import { formatShortDate, party, PARTY_ORDER } from "@/lib/riksdag"

/* ---------- Data ---------- */

type Overview = { terms: TrendSummary[]; partyTotals: Record<string, number> }
type Detail = { summary: TrendSummary; items: TrendItem[] }

async function get<T>(path: string): Promise<T> {
  const res = await fetch(`/api${path}`)
  if (!res.ok) throw new Error(`${path}: ${res.status}. Kör appen (pnpm dev).`)
  return (await res.json()) as T
}
const useOverview = () =>
  useQuery({
    queryKey: ["trends"],
    queryFn: () => get<Overview>("/trends"),
    staleTime: Infinity,
  })
const useDetail = (id: string) =>
  useQuery({
    queryKey: ["trends", id],
    queryFn: () => get<Detail>(`/trends/${id}`),
    staleTime: Infinity,
  })
const useCase = (id: string) =>
  useQuery({
    queryKey: ["flow", "case", id],
    queryFn: async () => Case.parse(await get(`/cases/${id}`)),
    staleTime: Infinity,
  })

const PARTIES = PARTY_ORDER.filter((p) => p !== "-")

/** The last n months' mentions. */
const lastMonths = (s: TrendSummary, n: number, skip = 0) =>
  s.months
    .slice(Math.max(0, s.months.length - n - skip), s.months.length - skip)
    .reduce((a, m) => a + m.n, 0)

/** Mentions per quarter: months are too thin to read at this width. */
function quarters(s: TrendSummary) {
  const out: {
    q: string
    n: number
    byKind: Partial<Record<TrendItem["kind"], number>>
  }[] = []
  for (const m of s.months) {
    const [y, mo] = m.month.split("-").map(Number) as [number, number]
    const q = `${y} K${Math.ceil(mo / 3)}`
    let row = out.at(-1)
    if (!row || row.q !== q) out.push((row = { q, n: 0, byKind: {} }))
    row.n += m.n
    for (const [k, v] of Object.entries(m.byKind) as [
      TrendItem["kind"],
      number,
    ][])
      row.byKind[k] = (row.byKind[k] ?? 0) + v
  }
  return out
}

/** A party's share of its own documents, in per mille: priorities, not size. */
const perMille = (n: number, total: number | undefined) =>
  total ? (1000 * n) / total : 0

const KIND_NAME: Record<TrendItem["kind"], string> = {
  mot: "Motion",
  fr: "Skriftlig fråga",
  ip: "Interpellation",
  prop: "Proposition",
  bet: "Beslut",
}
const KIND_TONE: Record<TrendItem["kind"], string> = {
  mot: "var(--foreground)",
  fr: "color-mix(in oklab, var(--foreground) 45%, transparent)",
  ip: "color-mix(in oklab, var(--foreground) 70%, transparent)",
  prop: "var(--vote-ja)",
  bet: "var(--vote-nej)",
}

const Truth = () => (
  <p className="mx-5 mt-6 border-t border-hairline pt-2 text-caption text-muted-foreground">
    Räknar motioner, skriftliga frågor, interpellationer, propositioner och
    betänkanden som använder ordet, sedan hösten 2022. Det visar hur mycket det
    pratas om, inte vad partierna tycker: det syns i hur de röstar.
  </p>
)

function Waiting<T>({
  q,
  children,
}: {
  q: { isPending: boolean; isError: boolean; error: Error | null; data?: T }
  children: (d: T) => ReactNode
}) {
  if (q.isPending) return <p className="p-5 text-muted-foreground">Hämtar …</p>
  if (q.isError) return <p className="p-5 text-vote-nej">{q.error?.message}</p>
  return <>{children(q.data as T)}</>
}

/* ---------- Pieces ---------- */

/** Bars per month, thin: the shape is the point, not the numbers. */
function Spark({
  s,
  width = 120,
  height = 28,
}: {
  s: TrendSummary
  width?: number
  height?: number
}) {
  const max = Math.max(1, ...s.months.map((m) => m.n))
  const w = width / s.months.length
  return (
    <svg width={width} height={height} aria-hidden className="shrink-0">
      {s.months.map((m, i) => {
        const h = m.n ? Math.max(1.5, (height * m.n) / max) : 0
        return (
          <rect
            key={m.month}
            x={i * w}
            y={height - h}
            width={Math.max(1, w - 0.6)}
            height={h}
            fill={
              i >= s.months.length - 12
                ? "var(--foreground)"
                : "color-mix(in oklab, var(--foreground) 35%, transparent)"
            }
          />
        )
      })}
    </svg>
  )
}

function Toggle<T extends string>({
  options,
  value,
  onChange,
}: {
  options: [T, string][]
  value: T
  onChange: (v: T) => void
}) {
  return (
    <div className="flex gap-3 text-footnote">
      {options.map(([v, label]) => (
        <button
          key={v}
          type="button"
          onClick={() => onChange(v)}
          className={cn(
            "min-h-9 border-b-2",
            v === value
              ? "border-foreground font-semibold"
              : "border-transparent text-muted-foreground"
          )}
        >
          {label}
        </button>
      ))}
    </div>
  )
}

/* =====================================================================
 * A · Pulsen: every trend as a line, sorted by what moves now.
 * ===================================================================== */

export function Pulsen({ onOpen }: { onOpen?: (id: string) => void }) {
  const q = useOverview()
  const [sort, setSort] = useState<"nu" | "okar" | "totalt">("nu")
  return (
    <Waiting q={q}>
      {({ terms }) => {
        const year = (s: TrendSummary) => lastMonths(s, 12)
        const before = (s: TrendSummary) => lastMonths(s, 12, 12)
        const change = (s: TrendSummary) =>
          before(s) ? year(s) / before(s) - 1 : year(s) ? 1 : 0
        const sorted = [...terms].sort((a, b) =>
          sort === "nu"
            ? year(b) - year(a)
            : sort === "okar"
              ? change(b) - change(a)
              : b.total - a.total
        )
        return (
          <div className="pb-10">
            <LayerHeader question="Vad pratar riksdagen om?" title="Trender">
              <div className="mt-3">
                <Toggle
                  value={sort}
                  onChange={setSort}
                  options={[
                    ["nu", "Mest senaste året"],
                    ["okar", "Ökar mest"],
                    ["totalt", "Sedan 2022"],
                  ]}
                />
              </div>
            </LayerHeader>
            <Section title="Ämnen" note="Staplar per månad, 2022 → nu">
              {sorted.map((s) => {
                const c = change(s)
                return (
                  <OpenRow key={s.id} onOpen={() => onOpen?.(s.id)}>
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="font-heading text-headline">
                        {s.label}
                      </span>
                      <span className="text-caption text-muted-foreground tabular-nums">
                        {year(s)} senaste året
                        {before(s) > 0 && (
                          <>
                            {" · "}
                            <span
                              className={cn(
                                Math.abs(c) >= 0.25 && "font-semibold",
                                Math.abs(c) >= 0.25 &&
                                  (c > 0 ? "text-foreground" : "")
                              )}
                            >
                              {c > 0 ? "↑" : "↓"}{" "}
                              {Math.abs(Math.round(c * 100))} %
                            </span>
                          </>
                        )}
                      </span>
                      <span className="mt-1 flex gap-1">
                        {s.byParty
                          .filter((p) => p.party !== "Regeringen")
                          .slice(0, 3)
                          .map((p) => (
                            <PartyChip key={p.party} code={p.party} size="sm" />
                          ))}
                      </span>
                    </span>
                    <Spark s={s} />
                  </OpenRow>
                )
              })}
            </Section>
            <Truth />
          </div>
        )
      }}
    </Waiting>
  )
}

/* =====================================================================
 * B · Tidslinje: one trend over time, who raises it, what was decided.
 * ===================================================================== */

export function Tidslinje({ id }: { id: string }) {
  const q = useDetail(id)
  const o = useOverview()
  const [by, setBy] = useState<"andel" | "antal">("andel")
  return (
    <Waiting q={q}>
      {({ summary: s, items }) => {
        const qs = quarters(s)
        const max = Math.max(1, ...qs.map((x) => x.n))
        const decisions = items.filter((i) => i.kind === "bet")
        const totals = o.data?.partyTotals ?? {}
        const parties = PARTIES.map((p) => {
          const n = s.byParty.find((x) => x.party === p)?.n ?? 0
          return { p, n, share: perMille(n, totals[p]) }
        }).filter((x) => x.n > 0)
        const val = (x: (typeof parties)[number]) =>
          by === "andel" ? x.share : x.n
        const top = Math.max(1e-9, ...parties.map(val))
        return (
          <div className="pb-10">
            <LayerHeader question="Hur mycket pratas det om?" title={s.label}>
              <p className="mt-2 text-callout text-muted-foreground">
                {s.total} dokument sedan hösten 2022, varav {decisions.length}{" "}
                beslut.
              </p>
            </LayerHeader>

            <Section title="Över tid" note="Dokument per kvartal">
              <div
                className="mt-3 flex items-end gap-[3px]"
                style={{ height: 144 }}
              >
                {qs.map((x) => (
                  <div
                    key={x.q}
                    title={`${x.q}: ${x.n}`}
                    className="flex flex-1 flex-col-reverse"
                    style={{ height: `${(100 * x.n) / max}%` }}
                  >
                    {(["mot", "fr", "ip", "prop", "bet"] as const).map((k) =>
                      x.byKind[k] ? (
                        <div
                          key={k}
                          style={{
                            flexGrow: x.byKind[k],
                            background: KIND_TONE[k],
                          }}
                        />
                      ) : null
                    )}
                  </div>
                ))}
              </div>
              <div className="flex gap-[3px] border-t border-foreground pt-1">
                {qs.map((x) => {
                  const d = decisions.filter(
                    (i) =>
                      `${i.date.slice(0, 4)} K${Math.ceil(Number(i.date.slice(5, 7)) / 3)}` ===
                      x.q
                  )
                  return (
                    <div key={x.q} className="flex flex-1 justify-center">
                      {d.length > 0 && (
                        <GavelIcon
                          className="size-3 text-vote-nej"
                          aria-label={`${d.length} beslut`}
                        />
                      )}
                    </div>
                  )
                })}
              </div>
              <div className="mt-1 flex justify-between text-caption text-muted-foreground tabular-nums">
                <span>{qs[0]?.q}</span>
                <span>{qs.at(-1)?.q}</span>
              </div>
              <ul className="mt-3 flex flex-wrap gap-x-3 gap-y-1 text-caption text-muted-foreground">
                {(["mot", "fr", "ip", "prop", "bet"] as const).map((k) => (
                  <li key={k} className="flex items-center gap-1">
                    <span
                      className="inline-block size-2.5"
                      style={{ background: KIND_TONE[k] }}
                    />
                    {KIND_NAME[k]}
                  </li>
                ))}
              </ul>
            </Section>

            <Section title="Vem tar upp det">
              <div className="pt-1">
                <Toggle
                  value={by}
                  onChange={setBy}
                  options={[
                    ["andel", "Andel av partiets egna"],
                    ["antal", "Antal"],
                  ]}
                />
                <p className="mt-1 text-caption text-muted-foreground">
                  {by === "andel"
                    ? "Hur stor del av partiets motioner och frågor som handlar om det: vad partiet prioriterar, oavsett storlek."
                    : "Motioner och frågor. Stora partier och oppositionen skriver mest."}
                </p>
              </div>
              <ul className="mt-2">
                {[...parties]
                  .sort((a, b) => val(b) - val(a))
                  .map((x) => (
                    <li
                      key={x.p}
                      className="flex min-h-9 items-center gap-2 text-subhead"
                    >
                      <span className="w-10">
                        <PartyChip code={x.p} size="sm" />
                      </span>
                      <span className="h-2.5 flex-1">
                        <span
                          className="block h-full"
                          style={{
                            width: `${(100 * val(x)) / top}%`,
                            background: party(x.p).color,
                          }}
                        />
                      </span>
                      <span className="w-14 text-right text-caption text-muted-foreground tabular-nums">
                        {by === "andel" ? `${x.share.toFixed(1)} ‰` : x.n}
                      </span>
                    </li>
                  ))}
              </ul>
            </Section>

            {decisions.length > 0 && (
              <Section title="Besluten" note="Där partierna visade var de står">
                {decisions.slice(0, 5).map((d) => (
                  <Decision key={d.id} item={d} />
                ))}
              </Section>
            )}

            <Section title="Senast">
              {items
                .filter((i) => i.kind !== "bet")
                .slice(0, 6)
                .map((i) => (
                  <Doc key={i.id} i={i} />
                ))}
            </Section>
            <Truth />
          </div>
        )
      }}
    </Waiting>
  )
}

function Doc({ i }: { i: TrendItem }) {
  return (
    <div className="border-b border-hairline py-2.5 last:border-0">
      <p className="text-caption font-semibold tracking-[0.06em] text-muted-foreground uppercase">
        {KIND_NAME[i.kind]} · {formatShortDate(i.date)} {i.date.slice(0, 4)}
      </p>
      <p className="mt-0.5 flex items-start gap-2 text-subhead">
        <span className="flex-1">{i.title}</span>
        <span className="flex gap-1">
          {i.parties
            .filter((p) => p !== "Regeringen")
            .slice(0, 3)
            .map((p) => (
              <PartyChip key={p} code={p} size="sm" />
            ))}
        </span>
      </p>
    </div>
  )
}

/** A decision on the trend: what the chamber did, and the closest vote. */
function Decision({ item }: { item: TrendItem }) {
  const q = useCase(item.id)
  const c = q.data
  const closest = c
    ? [...votedPoints(c)].sort(
        (a, b) => (a.margin?.margin ?? 999) - (b.margin?.margin ?? 999)
      )[0]
    : undefined
  return (
    <div className="border-b border-hairline py-3 last:border-0">
      <p className="text-caption font-semibold tracking-[0.06em] text-muted-foreground uppercase">
        Beslut · {formatShortDate(item.date)} {item.date.slice(0, 4)}
      </p>
      <p className="mt-0.5 font-heading text-headline">
        {c?.headline ?? item.title}
      </p>
      {closest ? (
        <p className="mt-1 text-subhead">
          Omröstning om {closest.title.toLowerCase()}:{" "}
          <span className="font-semibold tabular-nums">
            {closest.totals.Ja ?? 0}–{closest.totals.Nej ?? 0}
          </span>
          . För:{" "}
          {closest.byParty
            .filter((b) => b.Ja > b.Nej && b.party !== "-")
            .map((b) => b.party)
            .join(", ") || "—"}
          .
        </p>
      ) : (
        c && (
          <p className="mt-1 text-subhead text-muted-foreground">
            Alla var överens.
          </p>
        )
      )}
    </div>
  )
}

/* =====================================================================
 * C · Vem driver vad: every trend against every party.
 * ===================================================================== */

export function VemDriver() {
  const q = useOverview()
  return (
    <Waiting q={q}>
      {({ terms, partyTotals }) => {
        const rows = [...terms].sort((a, b) => b.total - a.total)
        return (
          <div className="pb-10">
            <LayerHeader question="Vem driver vad?" title="Partiernas ämnen">
              <p className="mt-2 text-callout text-muted-foreground">
                Ju större prick, desto större del av partiets egna motioner och
                frågor handlar om ämnet. Raden jämförs med sig själv.
              </p>
            </LayerHeader>
            <section className="mx-3 mt-6">
              <div
                className="grid items-stretch"
                style={{ gridTemplateColumns: "1fr repeat(8, 28px)" }}
              >
                <span />
                {PARTIES.map((p) => (
                  <span
                    key={p}
                    className="pb-1 text-center text-caption font-semibold"
                    style={{ color: party(p).ink }}
                  >
                    {p}
                  </span>
                ))}
                {rows.map((s) => {
                  const share = PARTIES.map((p) =>
                    perMille(
                      s.byParty.find((x) => x.party === p)?.n ?? 0,
                      partyTotals[p]
                    )
                  )
                  const max = Math.max(1e-9, ...share)
                  return [
                    <span
                      key={s.id}
                      className="truncate border-t border-hairline py-2 pr-2 text-footnote"
                    >
                      {s.label}
                    </span>,
                    ...PARTIES.map((p, i) => {
                      const r = share[i]! / max
                      return (
                        <span
                          key={`${s.id}-${p}`}
                          title={`${p}: ${share[i]!.toFixed(1)} ‰`}
                          className="flex h-full items-center justify-center border-t border-hairline"
                        >
                          {r > 0 && (
                            <span
                              className="rounded-full"
                              style={{
                                width: `${4 + 16 * Math.sqrt(r)}px`,
                                height: `${4 + 16 * Math.sqrt(r)}px`,
                                background: party(p).color,
                                opacity: r === 1 ? 1 : 0.75,
                              }}
                            />
                          )}
                        </span>
                      )
                    }),
                  ]
                })}
              </div>
            </section>
            <Truth />
          </div>
        )
      }}
    </Waiting>
  )
}

/* =====================================================================
 * D · Från fråga till beslut: a trend told as its milestones.
 * ===================================================================== */

export function Berattelse({ id }: { id: string }) {
  const q = useDetail(id)
  return (
    <Waiting q={q}>
      {({ summary: s, items }) => {
        const asc = [...items].reverse()
        const first = asc[0]
        // The two busiest months, as "the debate flared" beats.
        const peaks = [...s.months]
          .sort((a, b) => b.n - a.n)
          .slice(0, 2)
          .filter((m) => m.n >= 3)
        type Beat = { date: string; node: ReactNode; strong?: boolean }
        const beats: Beat[] = []
        if (first)
          beats.push({
            date: first.date,
            node: (
              <>
                <p className="text-subhead">
                  Första {KIND_NAME[first.kind].toLowerCase()}en i vår data
                  {first.parties[0] && first.parties[0] !== "Regeringen"
                    ? `, från ${first.parties.join(", ")}`
                    : ""}
                  :
                </p>
                <p className="font-heading text-headline">{first.title}</p>
              </>
            ),
          })
        for (const m of peaks) {
          const inMonth = items.filter((i) => i.date.startsWith(m.month))
          const who = [
            ...new Set(
              inMonth
                .flatMap((i) => i.parties)
                .filter((p) => p !== "Regeringen")
            ),
          ]
          beats.push({
            date: `${m.month}-28`,
            node: (
              <p className="text-subhead">
                <span className="font-semibold">{m.n} dokument</span> på en
                månad
                {m.byKind.mot ? `, ${m.byKind.mot} av dem motioner` : ""}
                {who.length ? ` (${who.slice(0, 4).join(", ")})` : ""}.
              </p>
            ),
          })
        }
        for (const i of items.filter((i) => i.kind === "prop"))
          beats.push({
            date: i.date,
            node: (
              <>
                <p className="text-subhead">Regeringen lade fram:</p>
                <p className="font-heading text-headline">{i.title}</p>
              </>
            ),
          })
        for (const i of items.filter((i) => i.kind === "bet"))
          beats.push({
            date: i.date,
            strong: true,
            node: <Decision item={i} />,
          })
        beats.sort((a, b) => a.date.localeCompare(b.date))
        return (
          <div className="pb-10">
            <LayerHeader question="Hur har det gått?" title={s.label}>
              <p className="mt-2 text-callout text-muted-foreground">
                Från första motionen till besluten, i ordning.
              </p>
            </LayerHeader>
            <ol className="mx-5 mt-6 border-l border-foreground">
              {beats.map((b, i) => (
                <li key={i} className="relative pb-5 pl-4">
                  <span
                    className={cn(
                      "absolute top-1.5 -left-[5px] size-2.5 rounded-full",
                      b.strong ? "bg-vote-nej" : "bg-foreground"
                    )}
                  />
                  <p className="text-caption font-semibold tracking-[0.06em] text-muted-foreground uppercase tabular-nums">
                    {b.date.slice(0, 7)}
                  </p>
                  <div className={b.strong ? "-mt-3" : "mt-0.5"}>{b.node}</div>
                </li>
              ))}
            </ol>
            <Truth />
          </div>
        )
      }}
    </Waiting>
  )
}
