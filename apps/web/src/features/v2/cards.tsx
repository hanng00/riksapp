/**
 * The cards Hem and Sök share: a motion, a vote, a law, and a row with a
 * day. Hem picks what they show and says why (`why`); Sök shows what the
 * reader asked for, so there it needs no reason.
 */
import { createContext, use, useState, type ReactNode } from "react"
import {
  andList,
  canSwitch,
  closeCall,
  countWord,
  isShortWord,
  demandsSent,
  ifSwitched,
  margin,
  marginLine,
  partiesVoting,
  whatChanges,
  whoAsked,
  type Asked,
  type Burst,
  type Case,
  type MotionOdds,
  type Picked,
} from "@workspace/shared"
import { cn } from "@workspace/ui/lib/utils"

import { Go, OpenItem, Section } from "@/components/system"
import {
  formatDate,
  formatNumber,
  formatShortDate,
  party,
  personName,
} from "@/lib/riksdag"

import { hrefOf } from "./address"
import { today } from "./data"
import { Hemicycle } from "./Hemicycle"
import { Portrait } from "./Portrait"
import type { Nav, Screen } from "./screens"

/** The case open beside the list on a wide screen, so the list can mark it. */
export const OpenCase = createContext<string | null>(null)

/** One card: what kind of thing it is, what happened, and where to read on. */
function Card({
  kind,
  title,
  to,
  caseId,
  action,
  why,
  nav,
  children,
}: {
  kind: string
  title: string
  to: Screen
  caseId: string
  action: string
  why?: string
  nav: Nav
  children: ReactNode
}) {
  return (
    <Section title={kind}>
      <OpenItem
        current={use(OpenCase) === caseId}
        href={hrefOf(to)}
        onOpen={() => nav.push(to)}
        action={action}
      >
        <h3 className="-mt-2 font-heading text-title1 font-bold text-balance">
          {title}
        </h3>
        {children}
        {why && (
          <p className="mt-4 border-t border-hairline pt-3.5 text-subhead">
            <strong>Därför:</strong> {why}
          </p>
        )}
      </OpenItem>
    </Section>
  )
}

const voteOf = ({ c, d }: Picked): Screen => ({
  kind: "omrostning",
  id: c.id,
  punkt: d.point.punkt,
})

/**
 * Where the quote comes from, said plainly: whose motion, and that it is one
 * demand of several when the side asked for more than one.
 */
export function quotedFrom(d: Asked): string {
  const whose =
    d.from && (d.askers.length > 1 || d.from !== d.askers[0])
      ? `Ur ${d.from}:s motion`
      : "Ur deras motion"
  return d.of > 1
    ? `${whose}, ordagrant: ett av ${d.of} krav i samma omröstning`
    : `${whose}, ordagrant`
}

/** The two totals of a vote, the demand's side to the left. */
function Totals({ d }: { d: Asked }) {
  const yes = partiesVoting(d.point, d.side)
  const no = partiesVoting(d.point, d.side === "Ja" ? "Nej" : "Ja")
  const { Avstår: held = 0, Frånvarande: away = 0 } = d.point.totals
  return (
    <div className="mt-1 flex items-end justify-between gap-3">
      <p>
        <strong className="block text-title1 leading-tight tabular-nums">
          {d.votesFor}
        </strong>
        <span className="text-footnote">för: {andList(yes)}</span>
      </p>
      <p className="pb-px text-center text-caption text-muted-foreground">
        {held > 0 && (
          <>
            {held} avstod
            <br />
          </>
        )}
        {away > 0 && `${away} borta`}
      </p>
      <p className="text-right">
        <strong className="block text-title1 leading-tight tabular-nums">
          {d.votesAgainst}
        </strong>
        <span className="text-footnote">emot: {andList(no)}</span>
      </p>
    </div>
  )
}

/** A motion and how it went, with who wrote it and the chamber by party. */
export function MotionCard({
  picked,
  kind,
  odds,
  nav,
}: {
  picked: Picked
  kind: string
  /** On Hem: what a motion's chances are, which is why it leads. */
  odds?: MotionOdds
  nav: Nav
}) {
  const { c, d } = picked
  const signers = d.point.issue?.motion?.signers ?? []
  const told = /tillkännager detta för regeringen/.test(d.point.proposal)
  return (
    <Card
      kind={kind}
      title={`${whoAsked(d)} fick riksdagen att säga ${!d.got ? "nej" : d.partial ? "delvis ja" : "ja"}`}
      to={voteOf(picked)}
      caseId={c.id}
      action="Se hur alla röstade"
      why={
        odds &&
        `sedan 2022 har riksdagen sagt ja, helt eller delvis, till ${formatNumber(odds.granted)} av ${formatNumber(odds.handled)} motioner, budgeten borträknad.`
      }
      nav={nav}
    >
      <p className="mt-2 text-reading">{d.text}</p>
      <p className="mt-1 text-footnote text-muted-foreground">
        {quotedFrom(d)}.
        {d.got && told && " Nu uppmanar riksdagen regeringen att ordna det."}
      </p>
      {signers.length > 0 && signers.length <= 3 && (
        <ul className="mt-4 flex flex-col gap-2">
          {signers.map((s) => (
            <li key={s.id} className="flex items-center gap-3">
              <Portrait p={s} className="size-11 rounded-full" />
              <span className="text-subhead font-semibold">
                {personName(s.name)}
                <span className="block text-footnote font-normal text-muted-foreground">
                  {party(s.party).name}
                </span>
              </span>
            </li>
          ))}
        </ul>
      )}
      <div className="mx-auto mt-4 max-w-md [&_svg]:h-auto [&_svg]:w-full">
        <Hemicycle point={d.point} left={d.side} labels={false} />
        <Totals d={d} />
      </div>
    </Card>
  )
}

/** A vote, and what one party changing sides would have done to it. */
export function VoteCard({
  picked,
  kind,
  why = false,
  nav,
}: {
  picked: Picked
  kind: string
  why?: boolean
  nav: Nav
}) {
  const { c, d } = picked
  const [switched, setSwitched] = useState<string | null>(null)
  const now = switched ? ifSwitched(d, switched) : d
  const won = now.votesFor > now.votesAgainst
  const thing = d.government ? "Förslaget" : d.fromMotion ? "Kravet" : "Frågan"
  const by = margin(d)
  const wrong = closeCall(d.point).wrong.length
  const reason = [
    by === 1
      ? "en enda röst skilde."
      : marginLine(by)
        ? `bara ${countWord(by)} röster skilde.`
        : "det var veckans jämnaste omröstning.",
    wrong === 1
      ? "En ledamot anmälde efteråt att rösten blev fel."
      : wrong > 1
        ? `${countWord(wrong).replace(/^./, (x) => x.toUpperCase())} ledamöter anmälde efteråt att deras röst blev fel.`
        : "",
  ]
  return (
    <Card
      kind={kind}
      title={marginLine(by) ?? c.headline ?? c.title}
      to={voteOf(picked)}
      caseId={c.id}
      action="Se hur alla röstade"
      why={why ? reason.filter(Boolean).join(" ") : undefined}
      nav={nav}
    >
      <p className="mt-2 line-clamp-5 text-callout">
        {thing}: {d.text}
      </p>
      {d.partial && (
        <p className="mt-1 text-footnote text-muted-foreground">
          Omröstningen gällde om riksdagen skulle gå med på en del av det.
        </p>
      )}
      <div className="mt-3 flex justify-between text-title1 leading-tight font-bold tabular-nums">
        <span>{now.votesFor}</span>
        <span>{now.votesAgainst}</span>
      </div>
      <div aria-hidden className="mt-1 flex h-2.5 gap-0.5">
        <span
          style={{ flexGrow: now.votesFor }}
          className={cn(
            "basis-0 transition-[flex-grow] duration-300 motion-reduce:transition-none",
            won ? "bg-foreground" : "bg-foreground/30"
          )}
        />
        <span
          style={{ flexGrow: now.votesAgainst }}
          className={cn(
            "basis-0 transition-[flex-grow] duration-300 motion-reduce:transition-none",
            won ? "bg-foreground/30" : "bg-foreground"
          )}
        />
      </div>
      <div className="mt-1 flex justify-between text-footnote text-muted-foreground">
        <span>för</span>
        <span>emot</span>
      </div>
      <p className="mt-4 text-subhead font-bold">
        Vad händer om ett parti byter sida?
      </p>
      <div className="mt-2 grid grid-cols-4 gap-1.5">
        {canSwitch(d).map((p) => (
          <button
            key={p}
            type="button"
            aria-pressed={switched === p}
            aria-label={party(p).name}
            onClick={() => setSwitched(switched === p ? null : p)}
            className="relative z-10 flex min-h-11 items-center justify-center gap-1.5 rounded-sm bg-background text-subhead font-semibold transition-colors hover:bg-border aria-pressed:bg-foreground aria-pressed:text-card"
          >
            <span
              aria-hidden
              className="size-2 rounded-full"
              style={{ backgroundColor: party(p).color }}
            />
            {p}
          </button>
        ))}
      </div>
      <p className="mt-2.5 min-h-[2lh] text-subhead" aria-live="polite">
        {!switched
          ? `Det blev ${d.votesFor}–${d.votesAgainst}. Tryck på ett parti.`
          : `Om ${switched} hade röstat tvärtom: ${now.votesFor}–${now.votesAgainst}. ${
              now.votesFor === now.votesAgainst
                ? "Lika, och då röstar riksdagen om."
                : won === d.got
                  ? "Samma resultat."
                  : `Det hade ${won ? "gått igenom" : "fallit"}.`
            }`}
      </p>
    </Card>
  )
}

/** A bill that changes a law: what is different, and from when. */
export function LawCard({
  c,
  kind,
  why = false,
  nav,
}: {
  c: Case
  kind: string
  why?: boolean
  nav: Nav
}) {
  const w = whatChanges(c)
  if (!w) return null
  const sent = demandsSent(c)
  const n = c.motionParties.length
  const reasons = [
    "den ändrar en lag",
    n > 0 &&
      (n === 1
        ? "ett parti lämnade ett eget förslag"
        : `${countWord(n)} partier lämnade egna förslag`),
    sent > 0 &&
      `riksdagen la till ${sent === 1 ? "ett eget krav" : `${countWord(sent)} egna krav`}`,
  ].filter((x) => x !== false)
  return (
    <Card
      kind={kind}
      title={c.headline ?? c.title}
      to={{ kind: "arende", id: c.id }}
      caseId={c.id}
      action="Vem ville vad"
      why={why ? `${andList(reasons)}.` : undefined}
      nav={nav}
    >
      {w.points.length ? (
        <ul className="mt-2 flex list-disc flex-col gap-1 pl-5 text-reading">
          {w.points.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
      ) : (
        <p className="mt-2 line-clamp-6 text-reading">{w.lead}</p>
      )}
      {w.from && (
        <p className="mt-3 text-subhead font-bold">Gäller från {w.from}.</p>
      )}
    </Card>
  )
}

const partyIn = (name: string) => name.match(/\(([^)]+)\)\s*$/)?.[1] ?? ""
const DAY = 86_400_000
const nth = (iso: string, from: string) =>
  Math.round((Date.parse(iso) - Date.parse(from)) / DAY)

/** Members' questions day by day, one dot each, and the day of the answers. */
function QuestionDots({ b }: { b: Burst }) {
  const span = Math.max(1, nth(b.to, b.from))
  const [W, H, R] = [350, 128, 6]
  // The days take the left part, the answers stand past a break in the line.
  const right = b.answers ? W - 92 : W
  const x = (iso: string) => R + (nth(iso, b.from) / span) * (right - 2 * R)
  const base = H - 24
  const stacks = Map.groupBy(b.questions, (q) => q.date)
  const step = Math.min(
    2 * R + 2,
    (base - 8) / Math.max(...[...stacks.values()].map((s) => s.length))
  )
  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className="mt-4 block w-full"
      role="img"
      aria-label={`${b.questions.length} frågor mellan ${dayOf(b.from)} och ${dayOf(b.to)}${b.answers ? `, ${b.answers.n} svar väntas ${dayOf(b.answers.date)}` : ""}`}
    >
      <line
        x1={0}
        x2={right}
        y1={base}
        y2={base}
        className="stroke-foreground"
      />
      {[...stacks].map(([date, qs]) =>
        [...qs]
          .sort((m, n) => partyIn(m.from).localeCompare(partyIn(n.from)))
          .map((q, i) => (
            <circle
              key={q.id}
              cx={x(date)}
              cy={base - R - 2 - i * step}
              r={R}
              fill={party(partyIn(q.from)).color}
            />
          ))
      )}
      <g className="fill-muted-foreground text-[13px]">
        <text x={0} y={H - 5}>
          {dayOf(b.from)}
        </text>
        {b.to !== b.from && (
          <text x={right} y={H - 5} textAnchor="end">
            {dayOf(b.to)}
          </text>
        )}
      </g>
      {b.answers && (
        <g className="fill-foreground text-[13px]">
          <line
            x1={right + 4}
            x2={W - 60}
            y1={base}
            y2={base}
            strokeDasharray="2 5"
            className="stroke-foreground"
          />
          <line
            x1={W - 60}
            x2={W}
            y1={base}
            y2={base}
            className="stroke-foreground"
          />
          <rect x={W - 27} y={26} width={4} height={base - 26} />
          <text x={W - 25} y={17} textAnchor="middle">
            {b.answers.n} svar
          </text>
          <text x={W} y={H - 5} textAnchor="end" className="font-bold">
            {dayOf(b.answers.date)}
          </text>
        </g>
      )}
    </svg>
  )
}

const dayOf = (iso: string) => formatShortDate(iso).replace(/\.$/, "")

/** Many questions on one matter in a few weeks: who asks, and when they get answers. */
export function QuestionsCard({
  topic,
  b,
  kind,
  why = false,
  nav,
}: {
  topic: string
  b: Burst
  kind: string
  /** On Trender: why it leads, and the way to all there is on it. */
  why?: boolean
  nav: Nav
}) {
  const n = b.questions.length
  // "fjärrvärme" inside a sentence, but "AI" and "EU" as they are written.
  const word = isShortWord(topic) ? topic.toUpperCase() : topic.toLowerCase()
  const by = [...Map.groupBy(b.questions, (q) => partyIn(q.from))].sort(
    (x, y) => y[1].length - x[1].length
  )
  const latest = b.questions.at(-1)!
  const ministers = [...new Set(b.questions.map((q) => q.to))]
  const body = (
    <>
      <h3 className="-mt-2 font-heading text-title1 font-bold text-balance">
        {countWord(n).replace(/^./, (c) => c.toUpperCase())} frågor om{" "}
        {word}
      </h3>
      <p className="mt-2 text-reading">
        Ledamöterna frågar{" "}
        {ministers.length === 1
          ? personName(ministers[0]!)
          : `${countWord(ministers.length)} ministrar`}
        . Senast: ”{latest.title.trim()}”.
      </p>
      <QuestionDots b={b} />
      <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-footnote">
        {by.map(([p, qs]) => (
          <li key={p} className="flex items-center gap-1.5">
            <span
              aria-hidden
              className="size-2.5 rounded-full"
              style={{ backgroundColor: party(p).color }}
            />
            {party(p).name} {qs.length}
          </li>
        ))}
      </ul>
    </>
  )
  if (!why)
    return (
      <Section title={kind}>
        <div className="pt-4">{body}</div>
      </Section>
    )
  const to: Screen = { kind: "sok", q: word }
  return (
    <Section title={kind}>
      <OpenItem
        href={hrefOf(to)}
        onOpen={() => nav.push(to)}
        action={`Allt om ${word}`}
      >
        {body}
        <p className="mt-4 border-t border-hairline pt-3.5 text-subhead">
          <strong>Därför:</strong> inget annat ämne har ökat så mycket bland
          frågorna till ministrarna de senaste fyra veckorna.
        </p>
      </OpenItem>
    </Section>
  )
}

/** Something with a day: to come, decided, or waiting. */
export function DateRow({
  date,
  title,
  note,
  to,
  href,
  nav,
}: {
  /** ISO; null: no day set yet. */
  date: string | null
  title: string
  note?: ReactNode
  /** A screen here, or an address at Riksdagen. */
  to?: Screen
  href?: string
  nav: Nav
}) {
  const year = date?.slice(0, 4)
  const day = !date
    ? "Ny"
    : year === String(new Date().getFullYear()) || date > today()
      ? formatShortDate(date).replace(/\.$/, "")
      : formatDate(date).replace(/\./, "")
  const caseId = to && "id" in to ? to.id : null
  const openCase = use(OpenCase)
  const body = (
    <>
      <span className="w-14 shrink-0 text-footnote font-bold">{day}</span>
      <span className="min-w-0 flex-1">
        <span className="block text-callout">{title}</span>
        {note && (
          <span className="mt-0.5 block text-footnote text-muted-foreground">
            {note}
          </span>
        )}
      </span>
      <span
        aria-hidden
        className="shrink-0 transition duration-fast group-hover:translate-x-0.5"
      >
        {to ? "→" : "↗"}
      </span>
    </>
  )
  const className =
    "group flex min-h-14 items-center gap-3 border-t border-hairline py-3 text-left"
  return to ? (
    <Go
      href={hrefOf(to)}
      onOpen={() => nav.push(to)}
      aria-current={(!!caseId && caseId === openCase) || undefined}
      className={cn(className, "aria-[current=true]:font-semibold")}
    >
      {body}
    </Go>
  ) : (
    <a href={href} target="_blank" rel="noreferrer" className={className}>
      {body}
    </a>
  )
}
