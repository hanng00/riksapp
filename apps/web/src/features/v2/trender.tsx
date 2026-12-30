/**
 * Trender: what the Riksdag talks about right now, more and less. It only
 * points: every topic opens its search, where what was decided is.
 */
import { useState } from "react"
import { useQuery } from "@tanstack/react-query"
import { burst, V1Trends, type Mover } from "@workspace/shared"

import { Fold, Go, Section, Unfold } from "@/components/system"

import { hrefOf } from "./address"
import { QuestionsCard } from "./cards"
import { get, today } from "./data"
import type { Nav } from "./screens"

/** A topic's motions each autumn, as its share of them all; the last in ink. */
function Autumns({ n, motions }: { n: number[]; motions: number[] }) {
  const share = n.map((x, i) => x / motions[i]!)
  const max = Math.max(...share)
  return (
    <span aria-hidden className="flex h-9 shrink-0 items-end gap-[3px]">
      {share.map((s, i) => (
        <span
          key={i}
          style={{ height: s ? `${Math.max(4, (100 * s) / max)}%` : 1 }}
          className={
            i === share.length - 1
              ? "w-2.5 rounded-t-[2px] bg-foreground"
              : "w-2.5 rounded-t-[2px] bg-foreground/30"
          }
        />
      ))}
    </span>
  )
}

function Movers({
  title,
  rows,
  trends,
  nav,
}: {
  title: string
  rows: Mover[]
  trends: V1Trends
  nav: Nav
}) {
  if (!rows.length) return null
  const [before, last] = trends.autumns.slice(-2)
  return (
    <Section title={title} note={`Motioner per höst, ${before} till ${last}`}>
      {rows.map(({ topic, n }) => {
        const to = { kind: "sok", q: topic } as const
        const [a, b] = n.slice(-2)
        return (
          <Go
            key={topic}
            href={hrefOf(to)}
            onOpen={() => nav.push(to)}
            className="group flex min-h-15 items-center gap-3 border-t border-hairline py-2.5 text-left"
          >
            <span className="min-w-0 flex-1 text-callout font-semibold">
              {topic}
            </span>
            <Autumns n={n} motions={trends.motions} />
            <span className="w-19 text-right text-callout whitespace-nowrap tabular-nums">
              <span className="text-muted-foreground">{a} till</span>{" "}
              <strong>{b}</strong>
            </span>
            <span
              aria-hidden
              className="transition duration-fast group-hover:translate-x-0.5"
            >
              →
            </span>
          </Go>
        )
      })}
    </Section>
  )
}

/** What is counted, and what it does not say. */
function HowWeCount({ topics }: { topics: number }) {
  const [open, setOpen] = useState(false)
  return (
    <section className="mt-2 bg-card px-5 py-2">
      <Fold label="Så räknar vi" open={open} onToggle={() => setOpen(!open)} />
      {open && (
        <Unfold className="flex flex-col gap-2 pb-3 text-subhead">
          <p>
            <strong>Just nu:</strong> ordet som ökat mest i rubrikerna på
            ledamöternas frågor till ministrarna, de senaste fyra veckorna
            jämfört med alla frågor sedan 2022.
          </p>
          <p>
            <strong>Ökar och minskar:</strong> vi följer {topics} ämnen och
            räknar hur många motioner som har ordet i rubriken varje höst, då
            ledamöterna får skriva om vad de vill. Ordningen följer ämnets andel
            av höstens motioner, för antalet skiljer sig mellan åren.
          </p>
          <p>
            Det visar vad ledamöterna tar upp, inte vad partierna tycker. Det
            syns i hur de röstar.
          </p>
        </Unfold>
      )}
    </section>
  )
}

export function Trender({
  nav,
  columns = false,
}: {
  nav: Nav
  columns?: boolean
}) {
  const q = useQuery({
    queryKey: ["flow", "trends"],
    queryFn: () => get("/trends", (x) => V1Trends.parse(x)),
    staleTime: Infinity,
  })
  if (q.isPending)
    return <p className="p-5 text-subhead text-muted-foreground">Hämtar …</p>
  if (q.isError)
    return <p className="p-5 text-subhead text-vote-nej">{q.error.message}</p>
  const t = q.data
  const b = t.now && burst(t.now.questions, today())
  const now = b && (
    <QuestionsCard kind="Just nu" topic={t.now!.topic} b={b} why nav={nav} />
  )
  const up = <Movers title="Ökar" rows={t.up} trends={t} nav={nav} />
  const down = <Movers title="Minskar" rows={t.down} trends={t} nav={nav} />
  const rest = (
    <>
      <HowWeCount topics={t.topics} />
      <p className="mx-5 mt-4 text-caption text-muted-foreground">
        Källa:{" "}
        <a
          href="https://data.riksdagen.se"
          target="_blank"
          rel="noreferrer"
          className="link"
        >
          Riksdagens öppna data
        </a>
        , hämtas varje natt.
      </p>
    </>
  )
  return (
    <div className="pb-4">
      <h1 className="sr-only">Vad riksdagen pratar om</h1>
      {columns ? (
        <div className="grid grid-cols-2 items-start gap-x-3">
          <div className="min-w-0">
            {now}
            {rest}
          </div>
          <div className="min-w-0">
            {up}
            {down}
          </div>
        </div>
      ) : (
        <>
          {now}
          {up}
          {down}
          {rest}
        </>
      )}
    </div>
  )
}
