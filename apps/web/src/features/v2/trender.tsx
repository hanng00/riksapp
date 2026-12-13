/**
 * Trender, in the app: Pulsen (every trend) and Tidslinje (one, with its
 * milestones). VemDriver and Berattelse are the sketches' other directions.
 *
 * Four ways to show how much the Riksdag talks about a matter, and
 * who raises it, on live data (/api/trends). A trend counts documents that
 * use the word: motions, questions, interpellations, bills and reports. That
 * is attention, not opinion; where a party stands shows in its votes, so
 * every trend leads to its decisions.
 */
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react"
import { useQuery } from "@tanstack/react-query"
import { GavelIcon } from "lucide-react"
import {
  Case,
  partyLine,
  type TrendItem,
  type TrendSummary,
} from "@workspace/shared"
import { cn } from "@workspace/ui/lib/utils"

import {
  LayerHeader,
  OpenItem,
  OpenRow,
  PartyChip,
  Section,
  ShowMore,
} from "@/components/system"
import { votedPoints } from "./model"
import { formatShortDate, party, PARTY_ORDER } from "@/lib/riksdag"

/* ---------- Data ---------- */

type Overview = { terms: TrendSummary[]; partyTotals: Record<string, number> }
type Detail = { summary: TrendSummary; items: TrendItem[] }

async function get<T>(path: string): Promise<T> {
  const res = await fetch(`/api${path}`)
  if (!res.ok) throw new Error(`Kunde inte hämta ${path} (${res.status}).`)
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

/* ---------- Motion ---------- */

/**
 * Small motion, all of it saying something: bars grow from the baseline
 * (the count is building up), rows rise in one after another (a list, read
 * top down), dots swell (a share), the timeline draws downwards (time goes
 * on). Ease-out, under 700 ms, staggered by a few ms; none of it when the
 * reader asks for reduced motion.
 */
const MOTION_CSS = `
@keyframes tr-grow-y { from { transform: scaleY(0) } }
@keyframes tr-grow-x { from { transform: scaleX(0) } }
@keyframes tr-rise { from { opacity: 0; transform: translateY(8px) } }
@keyframes tr-pop { 0% { opacity: 0; transform: scale(.2) } 70% { transform: scale(1.12) } }
@keyframes tr-draw { from { transform: scaleY(0) } }
.tr-grow-y { transform-origin: bottom; transform-box: fill-box; animation: tr-grow-y 650ms cubic-bezier(.22,1,.36,1) both }
.tr-grow-x { transform-origin: left; animation: tr-grow-x 600ms cubic-bezier(.22,1,.36,1) both }
.tr-rise { animation: tr-rise 420ms cubic-bezier(.22,1,.36,1) both }
.tr-pop { animation: tr-pop 420ms cubic-bezier(.22,1,.36,1) both }
.tr-draw { transform-origin: top; animation: tr-draw 900ms cubic-bezier(.22,1,.36,1) both }
.tr-width { transition: width 500ms cubic-bezier(.22,1,.36,1) }
@media (prefers-reduced-motion: reduce) {
  .tr-grow-y, .tr-grow-x, .tr-rise, .tr-pop, .tr-draw { animation: none }
  .tr-width { transition: none }
}`
const Motion = () => <style>{MOTION_CSS}</style>
const delay = (ms: number) => ({ animationDelay: `${Math.round(ms)}ms` })

/** A number that counts up to itself once, as the chart grows. */
function useCountUp(to: number, ms = 700) {
  const [n, setN] = useState(to)
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return
    let raf = 0
    const t0 = performance.now()
    const tick = (t: number) => {
      const k = Math.min(1, (t - t0) / ms)
      setN(Math.round(to * (1 - (1 - k) ** 3)))
      if (k < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [to, ms])
  return n
}
const CountUp = ({ to }: { to: number }) => <>{useCountUp(to)}</>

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
            className="tr-grow-y"
            style={delay(120 + i * 7)}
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
  // One underline that slides to the chosen option, so the eye follows it.
  const refs = useRef(new Map<T, HTMLButtonElement>())
  const [bar, setBar] = useState<{ left: number; width: number } | null>(null)
  useLayoutEffect(() => {
    const el = refs.current.get(value)
    if (el) setBar({ left: el.offsetLeft, width: el.offsetWidth })
  }, [value])
  return (
    <div className="relative flex gap-3 text-footnote">
      {options.map(([v, label]) => (
        <button
          key={v}
          ref={(el) => {
            if (el) refs.current.set(v, el)
          }}
          type="button"
          onClick={() => onChange(v)}
          className={cn(
            "min-h-9 transition-colors duration-200",
            v === value
              ? "font-semibold text-foreground"
              : "text-muted-foreground hover:text-foreground"
          )}
        >
          {label}
        </button>
      ))}
      {bar && (
        <span
          aria-hidden
          className="absolute bottom-0 h-0.5 bg-foreground transition-[left,width] duration-300 ease-out motion-reduce:transition-none"
          style={bar}
        />
      )}
    </div>
  )
}

/* =====================================================================
 * A · Pulsen: every trend as a line, sorted by what moves now.
 * ===================================================================== */

export function Pulsen({
  onOpen,
  current = null,
}: {
  onOpen?: (id: string) => void
  /** The trend open beside the list on a wide screen; "lead": TrendLead's. */
  current?: string | null
}) {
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
            <Motion />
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
              {sorted.map((s, i) => {
                const c = change(s)
                return (
                  <div
                    key={`${sort}-${s.id}`}
                    className="tr-rise"
                    style={delay(i * 35)}
                  >
                    <OpenRow
                      current={
                        current === s.id ||
                        (current === "lead" && s.id === leadOf(terms))
                      }
                      onOpen={() => onOpen?.(s.id)}
                    >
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
                              <PartyChip
                                key={p.party}
                                code={p.party}
                                size="sm"
                              />
                            ))}
                        </span>
                      </span>
                      <Spark s={s} />
                    </OpenRow>
                  </div>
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

export function Tidslinje({
  id,
  onOpen,
}: {
  id: string
  /** Open a decision: its case. */
  onOpen?: (caseId: string) => void
}) {
  const q = useDetail(id)
  const o = useOverview()
  const [by, setBy] = useState<"andel" | "antal">("andel")
  const [hover, setHover] = useState<string | null>(null)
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
            <Motion />
            <LayerHeader question="Hur mycket pratas det om?" title={s.label}>
              <p className="mt-2 text-callout text-muted-foreground">
                <CountUp to={s.total} /> dokument sedan hösten 2022, varav{" "}
                {decisions.length} beslut.
              </p>
            </LayerHeader>

            <Section title="Över tid" note="Dokument per kvartal">
              <div
                className="mt-3 flex items-end gap-[3px]"
                style={{ height: 144 }}
                onMouseLeave={() => setHover(null)}
              >
                {qs.map((x, i) => (
                  <div
                    key={x.q}
                    onMouseEnter={() => setHover(x.q)}
                    className="tr-grow-y flex h-full flex-1 cursor-default flex-col justify-end transition-opacity duration-200"
                    style={{
                      ...delay(i * 30),
                      opacity: hover && hover !== x.q ? 0.3 : 1,
                    }}
                  >
                    <div
                      className="flex flex-col-reverse"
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
                          className="tr-pop size-3 text-vote-nej"
                          style={delay(200 + qs.length * 30)}
                          aria-label={`${d.length} beslut`}
                        />
                      )}
                    </div>
                  )
                })}
              </div>
              <div className="mt-1 flex justify-between text-caption text-muted-foreground tabular-nums">
                {hover ? (
                  <span key={hover} className="tr-rise text-foreground">
                    {(() => {
                      const x = qs.find((y) => y.q === hover)!
                      const kinds = (
                        ["mot", "fr", "ip", "prop", "bet"] as const
                      )
                        .filter((k) => x.byKind[k])
                        .map(
                          (k) => `${x.byKind[k]} ${KIND_NAME[k].toLowerCase()}`
                        )
                      return `${x.q}: ${x.n} dokument${kinds.length ? ` (${kinds.join(", ")})` : ""}`
                    })()}
                  </span>
                ) : (
                  <>
                    <span>{qs[0]?.q}</span>
                    <span>{qs.at(-1)?.q}</span>
                  </>
                )}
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
                  .map((x, i) => (
                    <li
                      key={x.p}
                      className="tr-rise flex min-h-9 items-center gap-2 text-subhead"
                      style={delay(i * 40)}
                    >
                      <span className="w-10">
                        <PartyChip code={x.p} size="sm" />
                      </span>
                      <span className="h-2.5 flex-1">
                        <span
                          className="tr-grow-x tr-width block h-full"
                          style={{
                            ...delay(150 + i * 40),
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

            <Section
              className="mt-14 pt-3"
              title="Från första motionen till beslut"
              note={decisions.length ? `${decisions.length} beslut` : undefined}
            >
              <Milestones s={s} items={items} onOpen={onOpen} />
            </Section>

            <Section className="mt-14 pt-3" title="Senast">
              <Latest items={items.filter((i) => i.kind !== "bet")} />
            </Section>
            <Truth />
          </div>
        )
      }}
    </Waiting>
  )
}

/**
 * An item's own tag: what it is and when. Sentence case and untracked, so it
 * never reads as a section header (those are caps, tracked, under a rule).
 */
function Tag({ kind, date }: { kind: string; date: string }) {
  return (
    <p className="text-footnote leading-tight text-muted-foreground tabular-nums">
      <span className="font-semibold text-foreground">{kind}</span> ·{" "}
      {formatShortDate(date)} {date.slice(0, 4)}
    </p>
  )
}

/** The latest documents, six at first and more on request, newest first. */
function Latest({ items }: { items: TrendItem[] }) {
  const [shown, setShown] = useState(6)
  return (
    <>
      {items.slice(0, shown).map((i, n) => (
        <div
          key={i.id}
          className="tr-rise"
          style={delay(Math.max(0, n - (shown - 6)) * 40)}
        >
          <Doc i={i} />
        </div>
      ))}
      {shown < items.length && (
        <ShowMore
          shown={shown}
          total={items.length}
          onMore={() => setShown((n) => n + 20)}
        />
      )}
    </>
  )
}

function Doc({ i }: { i: TrendItem }) {
  return (
    <div className="border-b border-hairline py-4 first:pt-2 last:border-0">
      <Tag kind={KIND_NAME[i.kind]} date={i.date} />
      <p className="mt-1 flex items-start gap-2 text-subhead leading-snug">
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

/**
 * A decision on the trend: what the chamber did, and its closest vote, with
 * who pressed Ja (the committee's proposal) and who pressed Nej.
 */
function Decision({
  item,
  onOpen,
}: {
  item: TrendItem
  onOpen?: (id: string) => void
}) {
  const q = useCase(item.id)
  const c = q.data
  const closest = c
    ? [...votedPoints(c)].sort(
        (a, b) => (a.margin?.margin ?? 999) - (b.margin?.margin ?? 999)
      )[0]
    : undefined
  const line = (choice: "Ja" | "Nej") =>
    closest?.byParty
      .filter((b) => b.party !== "-" && partyLine(b) === choice)
      .map((b) => b.party)
      .join(", ") || "—"
  const body = (
    <>
      <Tag kind="Beslut" date={item.date} />
      <p className="mt-1 font-heading text-headline leading-snug">
        {c?.headline ?? item.title}
      </p>
      {closest ? (
        <p className="mt-1 text-subhead">
          {closest.title}:{" "}
          <span className="font-semibold tabular-nums">
            {closest.totals.Ja ?? 0}–{closest.totals.Nej ?? 0}
          </span>
          ,{" "}
          {closest.winner === "utskottet"
            ? "utskottets förslag vann"
            : "motförslaget vann"}
          . Ja: {line("Ja")}. Nej: {line("Nej")}.
        </p>
      ) : (
        c && (
          <p className="mt-1 text-subhead text-muted-foreground">
            Alla var överens.
          </p>
        )
      )}
    </>
  )
  return onOpen ? (
    <OpenItem onOpen={() => onOpen(item.id)} action="Vem ville vad, och varför">
      {body}
    </OpenItem>
  ) : (
    <div className="border-b border-hairline py-4 last:border-0">{body}</div>
  )
}

/* =====================================================================
 * C · Vem driver vad: every trend against every party.
 * ===================================================================== */

export function VemDriver() {
  const q = useOverview()
  // The row under the pointer stays; the others step back.
  const [row, setRow] = useState<string | null>(null)
  return (
    <Waiting q={q}>
      {({ terms, partyTotals }) => {
        const rows = [...terms].sort((a, b) => b.total - a.total)
        return (
          <div className="pb-10">
            <Motion />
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
                {rows.map((s, ri) => {
                  const dim = row && row !== s.id ? "opacity-30" : ""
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
                      onMouseEnter={() => setRow(s.id)}
                      onMouseLeave={() => setRow(null)}
                      className={cn(
                        "truncate border-t border-hairline py-2 pr-2 text-footnote transition-opacity duration-200",
                        dim
                      )}
                    >
                      {s.label}
                    </span>,
                    ...PARTIES.map((p, i) => {
                      const r = share[i]! / max
                      return (
                        <span
                          key={`${s.id}-${p}`}
                          title={`${p}: ${share[i]!.toFixed(1)} ‰`}
                          onMouseEnter={() => setRow(s.id)}
                          onMouseLeave={() => setRow(null)}
                          className={cn(
                            "flex h-full items-center justify-center border-t border-hairline transition-opacity duration-200",
                            dim
                          )}
                        >
                          {r > 0 && (
                            <span
                              className="tr-pop rounded-full"
                              style={{
                                ...delay(ri * 35 + i * 20),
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

const month = (d: string) =>
  new Intl.DateTimeFormat("sv-SE", { month: "long", year: "numeric" }).format(
    new Date(`${d.slice(0, 7)}-15`)
  )

/** A trend as its beats: first motion, busiest months, bills, decisions. */
function Milestones({
  s,
  items,
  onOpen,
}: {
  s: TrendSummary
  items: TrendItem[]
  onOpen?: (id: string) => void
}) {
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
        inMonth.flatMap((i) => i.parties).filter((p) => p !== "Regeringen")
      ),
    ]
    beats.push({
      date: `${m.month}-28`,
      node: (
        <p className="text-subhead">
          <span className="font-semibold">{m.n} dokument</span> på en månad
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
      node: <Decision item={i} onOpen={onOpen} />,
    })
  beats.sort((a, b) => a.date.localeCompare(b.date))
  return (
    <ol className="relative mt-4">
      {/* Time goes on: the line draws down as the beats arrive. */}
      <span
        aria-hidden
        className="tr-draw absolute inset-y-0 left-0 w-px bg-foreground"
        style={{ animationDuration: `${300 + beats.length * 160}ms` }}
      />
      {beats.map((b, i) => (
        <li
          key={i}
          className={cn(
            "tr-rise relative pl-4 last:pb-2",
            b.strong ? "pb-6" : "pb-10"
          )}
          style={delay(120 + i * 160)}
        >
          <span
            className={cn(
              "tr-pop absolute top-1.5 -left-[4.5px] size-2.5 rounded-full",
              b.strong ? "bg-vote-nej" : "bg-foreground"
            )}
            style={delay(120 + i * 160)}
          />
          {b.strong ? (
            <div className="-mt-4">{b.node}</div>
          ) : (
            <>
              <p className="text-footnote leading-tight text-muted-foreground tabular-nums">
                {month(b.date)}
              </p>
              <div className="mt-1 leading-snug">{b.node}</div>
            </>
          )}
        </li>
      ))}
    </ol>
  )
}

export function Berattelse({ id }: { id: string }) {
  const q = useDetail(id)
  return (
    <Waiting q={q}>
      {({ summary: s, items }) => (
        <div className="pb-10">
          <Motion />
          <LayerHeader question="Hur har det gått?" title={s.label}>
            <p className="mt-2 text-callout text-muted-foreground">
              Från första motionen till besluten, i ordning.
            </p>
          </LayerHeader>
          <div className="mx-5 mt-2">
            <Milestones s={s} items={items} />
          </div>
          <Truth />
        </div>
      )}
    </Waiting>
  )
}

/** The most talked-about trend of the last year. */
const leadOf = (terms: TrendSummary[]) =>
  [...terms].sort((a, b) => lastMonths(b, 12) - lastMonths(a, 12))[0]?.id

/** The trend a wide screen opens beside the list: the most talked about now. */
export function TrendLead({ onOpen }: { onOpen?: (caseId: string) => void }) {
  const q = useOverview()
  const id = leadOf(q.data?.terms ?? [])
  if (!id) return null
  return <Tidslinje id={id} onOpen={onOpen} />
}
