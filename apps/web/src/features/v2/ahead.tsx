/**
 * What is still ahead: the government's new documents and the decisions with
 * a day set, on Hem, and an ärende nobody has decided yet, on its own layer.
 */
import { useState, type ReactNode } from "react"
import { useQuery } from "@tanstack/react-query"
import {
  ActivityIcon,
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
  type Step,
} from "@workspace/shared"
import { cn } from "@workspace/ui/lib/utils"

import { Fold, Section, Unfold } from "@/components/system"
import { excerpt, formatDate, personName } from "@/lib/riksdag"

import { DateRow } from "./cards"
import { get, today } from "./data"
import { Portrait } from "./Portrait"
import type { Nav } from "./screens"

/** What Hem shows besides the week: what is coming, and a motion's odds. */
export function useFront() {
  return useQuery({
    queryKey: ["flow", "front"],
    queryFn: () => get("/v1/front", (x) => V1Front.parse(x)),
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

/** Days listed before "Visa alla". */
const DAYS = 3

/** The decisions to come, by day, and what the government has just sent. */
export function Coming({ front, nav }: { front: V1Front; nav: Nav }) {
  const [all, setAll] = useState(false)
  const { planned } = front
  const total = planned.reduce((n, d) => n + d.items.length, 0)
  const newest = front.government.find((d) => d.kind === "prop")
  const note = (i: V1Front["planned"][number]["items"][number]) =>
    i.motions > 0
      ? `${i.motions} ${i.motions === 1 ? "motion" : "motioner"}`
      : i.committee
  if (!total && !newest) return null
  return (
    <Section
      title="Kommande beslut"
      note={
        total ? `${total} ${total === 1 ? "ärende" : "ärenden"}` : undefined
      }
    >
      {all
        ? planned.flatMap((d) =>
            d.items.map((i) => (
              <DateRow
                key={i.id}
                date={d.date}
                title={i.title}
                note={note(i)}
                to={{ kind: "arende", id: i.id }}
                nav={nav}
              />
            ))
          )
        : planned.slice(0, DAYS).map((d) => {
            // The one most members had a say on speaks for its day.
            const top = d.items.reduce((a, b) =>
              b.motions > a.motions ? b : a
            )
            const more = d.items.length - 1
            return (
              <DateRow
                key={d.date}
                date={d.date}
                title={top.title}
                note={
                  more
                    ? `${note(top)}, och ${more} ${more === 1 ? "ärende" : "ärenden"} till`
                    : note(top)
                }
                to={{ kind: "arende", id: top.id }}
                nav={nav}
              />
            )
          })}
      {newest && (
        <DateRow
          date={null}
          title={newest.title}
          note={`Proposition ${dayMonth(newest.date)}`}
          to={{ kind: "arende", id: newest.id }}
          nav={nav}
        />
      )}
      {total > Math.min(DAYS, planned.length) && (
        <Fold
          label={all ? "Visa färre" : `Visa alla ${total} ärenden`}
          open={all}
          onToggle={() => setAll(!all)}
        />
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
