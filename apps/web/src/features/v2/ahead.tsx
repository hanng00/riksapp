/**
 * What is still ahead: the government's new documents and the decisions with
 * a day set, on Hem, and an ärende nobody has decided yet, on its own layer.
 */
import { useState, type ReactNode } from "react"
import { useQuery } from "@tanstack/react-query"
import {
  ActivityIcon,
  ArrowRightIcon,
  ArrowUpRightIcon,
  CalendarIcon,
  LandmarkIcon,
} from "lucide-react"
import {
  aheadLine,
  aheadStatus,
  V1Front,
  type Ahead,
  type GovernmentDoc,
  type Person,
  type Step,
} from "@workspace/shared"
import { cn } from "@workspace/ui/lib/utils"

import { Fold, Go, Section, Unfold } from "@/components/system"
import { excerpt, formatDate, initials, personName } from "@/lib/riksdag"

import { hrefOf } from "./address"
import { get, today } from "./data"
import type { Nav } from "./screens"

/** What Hem opens with besides the votes. */
export function useFront(enabled: boolean) {
  return useQuery({
    queryKey: ["flow", "front"],
    queryFn: () => get("/v1/front", (x) => V1Front.parse(x)),
    enabled,
  })
}

const atRiksdagen = (id: string) =>
  `https://www.riksdagen.se/sv/dokument-och-lagar/dokument/_${id}/`

const format = (iso: string, o: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("sv-SE", { ...o, timeZone: "UTC" })
    .format(new Date(`${iso}T00:00:00Z`))
    .replace(/\.$/, "")
const dayMonth = (iso: string) => format(iso, { day: "numeric", month: "long" })
const dayShort = (iso: string) =>
  format(iso, { day: "numeric", month: "short" })

const KIND = { skr: "Skrivelse", prop: "Proposition" }
const THE = { skr: "skrivelsen", prop: "propositionen" }

/** The words that say what is new, in the one colour for status. */
const Lead = ({ d }: { d: GovernmentDoc }) => (
  <span className="text-status">Ny {KIND[d.kind].toLowerCase()}:</span>
)

/* ---------- Pictures ---------- */

/** A portrait from Riksdagen, on a warm ground; initials where there is none. */
function Portrait({
  p,
  size = 192,
  className,
}: {
  p: Person
  size?: 192 | "max"
  className?: string
}) {
  const [missing, setMissing] = useState(!p.id)
  return (
    <span
      className={cn(
        "grid shrink-0 place-items-center overflow-hidden bg-tint text-footnote font-semibold",
        className
      )}
    >
      {missing ? (
        <span aria-hidden>{initials(p.name)}</span>
      ) : (
        <img
          src={`/api/photo/${p.id}/${size}`}
          alt={personName(p.name)}
          onError={() => setMissing(true)}
          className="size-full object-cover object-[50%_12%] mix-blend-multiply"
        />
      )}
    </span>
  )
}

/**
 * The document's first page, set from its own text: what it is called, who
 * signed it and how it begins. A picture, so hidden from screen readers.
 */
function Paper({
  d,
  content = [],
  className,
}: {
  d: GovernmentDoc
  content?: string[]
  className?: string
}) {
  return (
    <span
      aria-hidden
      className={cn(
        "@container block aspect-[1/1.41] overflow-hidden border border-border bg-white font-serif text-foreground select-none",
        className
      )}
    >
      <span className="block px-[11cqw] pt-[10cqw] text-[3.1cqw] leading-[1.35]">
        <span className="block text-[5.4cqw] leading-[1.2]">
          Regeringens {KIND[d.kind].toLowerCase()}
          <br />
          {d.ref.replace(/^\S+ /, "")}
        </span>
        <span className="mt-[5cqw] block text-[4.6cqw] leading-[1.2] font-bold">
          {d.title}
        </span>
        <span className="mt-[4cqw] block">
          Regeringen överlämnar denna {KIND[d.kind].toLowerCase()} till
          riksdagen.
        </span>
        {d.signers.map((s, i) => (
          <span
            key={s.name}
            className={cn("mt-[3cqw] block italic", i > 0 && "pl-[35cqw]")}
          >
            {personName(s.name)}
          </span>
        ))}
        {content.length > 0 && (
          <span className="mt-[6cqw] block text-[4.2cqw] font-bold">
            {d.kind === "skr" ? "Skrivelsens" : "Propositionens"} huvudsakliga
            innehåll
          </span>
        )}
        {content.map((p) => (
          <span key={p} className="mt-[2cqw] block">
            {p}
          </span>
        ))}
      </span>
    </span>
  )
}

/* ---------- Hem ---------- */

/** The government's newest document, told as the first thing on Hem. */
export function GovernmentLead({
  d,
  content,
  large,
  nav,
}: {
  d: GovernmentDoc
  content: string[]
  /** Hem has the whole width: a headline to match. */
  large: boolean
  nav: Nav
}) {
  const minister = d.signers.at(-1)
  return (
    <section className="mt-2 bg-card">
      <Go
        href={hrefOf({ kind: "arende", id: d.id })}
        onOpen={() => nav.push({ kind: "arende", id: d.id })}
        className="block text-left"
      >
        <span className="block px-5 pt-5 pb-[18px]">
          <h2
            className={cn(
              "font-heading font-bold text-balance",
              large ? "text-large" : "text-title1"
            )}
          >
            <Lead d={d} /> {d.title}
          </h2>
          {content[0] && (
            <span className="mt-2.5 block text-reading">
              {excerpt(content[0], 220)}
            </span>
          )}
          <span className="mt-3.5 flex items-center gap-2.5">
            <span className="flex -space-x-2">
              {d.signers.map((s) => (
                <Portrait
                  key={s.name}
                  p={s}
                  className="size-9 rounded-full outline-2 outline-card"
                />
              ))}
            </span>
            <span className="text-footnote text-muted-foreground">
              {d.department}, {dayMonth(d.date)}
              <br />
              {d.ref}
            </span>
          </span>
        </span>
        <span
          className={cn(
            "flex items-end justify-between overflow-hidden bg-tint",
            large ? "aspect-[2/1]" : "aspect-[16/10]"
          )}
        >
          <Paper
            d={d}
            content={content}
            className="mt-[6%] ml-[7%] w-[43%] self-start"
          />
          {minister && (
            <Portrait
              p={minister}
              size="max"
              className="h-[92%] w-[44%] text-title1"
            />
          )}
        </span>
      </Go>
      {minister && (
        <p className="px-5 pt-2 pb-3 text-footnote text-muted-foreground">
          {personName(minister.name)} ({minister.party}). Foto: Sveriges riksdag
        </p>
      )}
    </section>
  )
}

/** The government's documents before that one. */
export function GovernmentMore({
  docs,
  shown,
  nav,
}: {
  docs: GovernmentDoc[]
  /** Ministers already pictured above: a second portrait says nothing new. */
  shown: string[]
  nav: Nav
}) {
  const seen = new Set(shown)
  const rows = docs.map((d) => {
    const minister = d.signers.at(-1)
    const face = minister && !seen.has(minister.id) ? minister : null
    if (minister) seen.add(minister.id)
    return { d, face }
  })
  return (
    <Section title="Mer från regeringen">
      {rows.map(({ d, face }) => (
        <Go
          key={d.id}
          href={hrefOf({ kind: "arende", id: d.id })}
          onOpen={() => nav.push({ kind: "arende", id: d.id })}
          className="flex justify-between gap-3.5 border-t border-hairline py-3.5 text-left last:pb-0"
        >
          <span className="min-w-0">
            <span className="block font-heading text-headline font-bold">
              <Lead d={d} /> {d.title}
            </span>
            <span className="mt-1 block text-footnote text-muted-foreground">
              {dayShort(d.date)}, {d.department}
            </span>
          </span>
          {face ? (
            <Portrait p={face} className="size-[76px]" />
          ) : (
            <span className="flex size-[76px] shrink-0 justify-center overflow-hidden bg-tint pt-2">
              <Paper d={d} className="h-fit w-12" />
            </span>
          )}
        </Go>
      ))}
    </Section>
  )
}

/** Decisions listed for a day before "Visa alla". */
const FIRST = 3

/** The days the chamber is to decide, and what: one day at a time. */
export function Planned({ days, nav }: { days: V1Front["planned"]; nav: Nav }) {
  const [picked, setPicked] = useState(days[0]!.date)
  const [all, setAll] = useState(false)
  const day = days.find((d) => d.date === picked) ?? days[0]!
  const left = Math.round(
    (Date.parse(day.date) - Date.parse(today())) / 86_400_000
  )
  const total = days.reduce((n, d) => n + d.items.length, 0)
  return (
    <Section
      title="Kommande beslut"
      note={`${total} ${total === 1 ? "ärende" : "ärenden"}`}
    >
      <div
        role="group"
        aria-label="Välj dag"
        className="mt-2 flex gap-1.5 overflow-x-auto"
      >
        {days.map((d) => (
          <button
            key={d.date}
            type="button"
            aria-pressed={d === day}
            aria-label={dayMonth(d.date)}
            onClick={() => {
              setPicked(d.date)
              setAll(false)
            }}
            className="min-h-16 min-w-14 flex-1 rounded-md bg-background transition-colors hover:bg-border aria-pressed:bg-foreground aria-pressed:text-card"
          >
            <span className="block text-title2 leading-tight font-bold tabular-nums">
              {Number(d.date.slice(8))}
            </span>
            <span className="block text-footnote">
              {format(d.date, { month: "short" })}
            </span>
          </button>
        ))}
      </div>
      <p className="mt-3.5 mb-1.5 text-subhead" aria-live="polite">
        <strong className="inline-block first-letter:uppercase">
          {format(day.date, { weekday: "long", day: "numeric", month: "long" })}
        </strong>{" "}
        <span className="text-muted-foreground">
          {left === 1 ? "i morgon" : `om ${left} dagar`}
        </span>
      </p>
      {(all ? day.items : day.items.slice(0, FIRST)).map((i) => (
        <Go
          key={i.id}
          href={hrefOf({ kind: "arende", id: i.id })}
          onOpen={() => nav.push({ kind: "arende", id: i.id })}
          className="group flex items-center justify-between gap-3 border-t border-hairline py-2.5 text-left"
        >
          <span className="min-w-0">
            <span className="block text-callout font-semibold">{i.title}</span>
            <span className="mt-0.5 block text-footnote text-muted-foreground">
              {i.committee}
            </span>
          </span>
          <ArrowRightIcon className="size-4 shrink-0 transition duration-fast group-hover:translate-x-0.5" />
        </Go>
      ))}
      {day.items.length > FIRST && (
        <button
          type="button"
          aria-expanded={all}
          onClick={() => setAll(!all)}
          className="mt-2 min-h-11 w-full rounded-full bg-background text-subhead font-semibold transition-colors hover:bg-border"
        >
          {all ? "Visa färre" : `Visa alla ${day.items.length}`}
        </button>
      )}
    </Section>
  )
}

/* ---------- An ärende still ahead ---------- */

/** Where the ärende is, of the steps to a decision, with their days. */
export function Steps({ steps }: { steps: Step[] }) {
  const at = steps.findIndex((s) => s.state === "now")
  return (
    <Section
      title="Var är ärendet nu?"
      note={at < 0 ? undefined : `Steg ${at + 1} av ${steps.length}`}
    >
      <ol className="mt-2">
        {steps.map((s, i) => (
          <li
            key={s.label}
            aria-current={s.state === "now" ? "step" : undefined}
            className="flex gap-3.5"
          >
            <span aria-hidden className="flex flex-col items-center gap-1 pt-1">
              <span
                className={cn(
                  "size-3.5 shrink-0 rounded-full",
                  s.state === "now" && "bg-status",
                  s.state === "done" && "bg-foreground",
                  s.state === "next" && "border-2 border-muted-foreground"
                )}
              />
              {i < steps.length - 1 && (
                <span
                  className={cn(
                    "w-0.5 flex-1",
                    s.state === "done" ? "bg-foreground" : "bg-border"
                  )}
                />
              )}
            </span>
            <span
              className={cn(
                "flex flex-1 justify-between gap-3 text-callout",
                i < steps.length - 1 && "pb-[18px]",
                s.state === "now" && "font-bold text-status",
                s.state === "next" && "text-muted-foreground"
              )}
            >
              <span>{s.label}</span>
              <span className="whitespace-nowrap tabular-nums">
                {!s.date
                  ? "Inte satt"
                  : `${s.since ? "sedan " : ""}${dayShort(s.date)}`}
              </span>
            </span>
          </li>
        ))}
      </ol>
    </Section>
  )
}

function Fact({
  icon,
  name,
  status = false,
  children,
}: {
  icon: ReactNode
  name: string
  status?: boolean
  children: ReactNode
}) {
  return (
    <div>
      <dt
        className={cn(
          "flex items-center gap-1.5 text-footnote text-muted-foreground [&_svg]:size-[15px]",
          status && "[&_svg]:text-status"
        )}
      >
        {icon}
        {name}
      </dt>
      <dd
        className={cn(
          "mt-0.5 text-subhead font-semibold",
          status && "text-status"
        )}
      >
        {children}
      </dd>
    </div>
  )
}

/** How much of the document's own summary shows before it is unfolded. */
const QUOTE = 420

/** An ärende before there is a decision, or a proposal, to tell of. */
export function AheadView({ a, follow }: { a: Ahead; follow: ReactNode }) {
  const [more, setMore] = useState(false)
  const { doc } = a
  const decision = a.steps.at(-1)!.date
  const referred = a.steps.find((s) => s.label.startsWith("Till "))?.date
  const first = a.content[0] && excerpt(a.content[0], QUOTE)
  const rest = a.content.length > 1 || first !== a.content[0]
  return (
    <div className="pb-2">
      <header className="bg-card p-5">
        <p className="flex flex-wrap items-center gap-2.5 text-footnote text-muted-foreground">
          <span className="bg-background px-2 py-1 font-bold text-foreground">
            {doc ? KIND[doc.kind] : "Betänkande"}
          </span>
          {doc?.department ?? a.committee}
        </p>
        <h1 className="mt-3 font-heading text-title1 font-bold text-balance">
          {a.title}
        </h1>
        <p className="mt-2.5 text-reading">{aheadLine(a, today())}</p>
        <dl className="mt-5 grid grid-cols-2 gap-x-5 gap-y-3.5 border-t border-hairline pt-4 sm:grid-cols-4">
          {doc && (
            <Fact icon={<CalendarIcon />} name="Inkom">
              {formatDate(doc.date)}
            </Fact>
          )}
          {decision ? (
            <Fact icon={<CalendarIcon />} name="Beslut">
              {formatDate(decision)}
            </Fact>
          ) : (
            referred && (
              <Fact icon={<CalendarIcon />} name="Till utskott">
                {formatDate(referred)}
              </Fact>
            )
          )}
          {a.committee && (
            <Fact icon={<LandmarkIcon />} name="Utskott">
              {a.committee}
            </Fact>
          )}
          <Fact icon={<ActivityIcon />} name="Status" status>
            {aheadStatus(a.steps)}
          </Fact>
        </dl>
        {doc && doc.signers.length > 0 && (
          <>
            <p className="mt-5 mb-2.5 text-footnote text-muted-foreground">
              Undertecknad av
            </p>
            <ul className="flex flex-wrap gap-x-6 gap-y-2.5">
              {doc.signers.map((s) => (
                <li
                  key={s.name}
                  className="flex items-center gap-2.5 text-subhead font-semibold"
                >
                  <Portrait p={s} className="size-11 rounded-full" />
                  <span>
                    {personName(s.name)}{" "}
                    <span className="font-normal text-muted-foreground">
                      ({s.party})
                    </span>
                  </span>
                </li>
              ))}
            </ul>
            <p className="mt-2 text-footnote text-muted-foreground">
              Foto: Sveriges riksdag
            </p>
          </>
        )}
        {a.report && <div className="mt-3 -mb-2">{follow}</div>}
      </header>

      <Steps steps={a.steps} />

      <Section title={doc ? `Ur ${THE[doc.kind]}` : "Vad det handlar om"}>
        {first && (
          <>
            <blockquote className="mt-2 font-quote text-title3 leading-normal font-normal">
              ”{first}”
            </blockquote>
            {rest && (
              <Fold
                label={more ? "Visa mindre" : "Hela sammanfattningen"}
                open={more}
                onToggle={() => setMore(!more)}
              />
            )}
            {more && (
              <Unfold className="flex flex-col gap-2 text-callout">
                {a.content.map((p) => (
                  <p key={p}>{p}</p>
                ))}
              </Unfold>
            )}
          </>
        )}
        {!doc && (
          <p className="mt-1 text-callout">
            {a.motionCount
              ? `${a.motionCount} motioner från riksdagens ledamöter.`
              : "Utskottet har inte publicerat något än."}
          </p>
        )}
        {doc && (
          <a
            href={atRiksdagen(doc.id)}
            target="_blank"
            rel="noreferrer"
            className="mt-4 flex items-center gap-3.5 rounded-md bg-background p-3 transition-colors hover:bg-border"
          >
            <Paper d={doc} content={a.content} className="w-16 shrink-0" />
            <span className="flex-1 text-callout font-semibold">
              Läs hela {THE[doc.kind]}
              <span className="mt-0.5 block text-footnote font-normal text-muted-foreground">
                {doc.ref} på riksdagen.se
              </span>
            </span>
            <ArrowUpRightIcon className="size-4" />
          </a>
        )}
        {a.report && (
          <a
            href={atRiksdagen(a.report.id)}
            target="_blank"
            rel="noreferrer"
            className="mt-1.5 flex min-h-11 items-center justify-between text-subhead"
          >
            Betänkande {a.report.nr}
            <ArrowUpRightIcon className="size-4" />
          </a>
        )}
      </Section>
    </div>
  )
}
