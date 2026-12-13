/**
 * Three ways to show how an ärende hangs together:
 * ärende → punkter → alternativ → partier → röster.
 * Each is a whole phone screen built from the same real case.
 */
import { useState, type ReactNode } from "react"
import {
  CheckIcon,
  ChevronDownIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  CornerDownRightIcon,
  GavelIcon,
  MegaphoneIcon,
} from "lucide-react"
import type { Case, CasePoint } from "@workspace/shared"
import { outcomeSentence } from "@workspace/shared"
import { cn } from "@workspace/ui/lib/utils"

import { MessageBubble } from "@/components/MessageBubble"
import { Divider, Note } from "@/components/ChatLines"
import { PartyFaces } from "@/components/PartyFaces"
import { Term } from "@/components/Term"
import { formatDate, formatNumber } from "@/lib/riksdag"

import { PartyChip, PartyChips, partiesVoting, seated } from "./kit"
import { lead, parseProposal } from "./text"
import { MotionVerdicts, PartyQuote, trimQuote } from "./text-parts"

/* ---------- Shared ---------- */

export const votedPoints = (c: Case) =>
  c.points.filter((p) => p.voted && (p.totals.Ja ?? 0) + (p.totals.Nej ?? 0) > 0)

/** The point worth opening first: the closest vote that had a reservation. */
export function focusPoint(c: Case): CasePoint | undefined {
  return [...votedPoints(c)].sort(
    (a, b) => (a.margin?.margin ?? 999) - (b.margin?.margin ?? 999)
  )[0]
}

const reservationsFor = (c: Case, p: CasePoint) =>
  c.report.reservations.filter((r) => r.punkt === p.punkt)

/** What the committee's side stands for, in one line. */
function committeeLine(p: CasePoint) {
  const { prose, yes, no, government } = parseProposal(p.proposal)
  if (prose[0]) return lead(prose[0])[0]
  if (government) return "Ja till regeringens förslag."
  if (yes.length) return `Ja, delvis, till motioner från ${seated(yes.flatMap((r) => r.parties)).join(", ")}.`
  if (no.length) return `Nej till ${no.length === 1 ? "motionen" : `${no.length} motioner`} från ${seated(no.flatMap((r) => r.parties)).join(", ")}.`
  return lead(p.proposal)[0]
}

export function AppHeader({ c }: { c: Case }) {
  return (
    <header className="sticky top-0 z-10 flex min-h-[56px] items-center gap-2 border-b bg-card/95 py-1.5 pr-3 pl-1 backdrop-blur">
      <ChevronLeftIcon className="size-7 shrink-0 text-primary" />
      <span className="grid size-9 shrink-0 place-items-center rounded-full bg-[#6b4fbb] text-white">
        <GavelIcon className="size-4" />
      </span>
      <div className="min-w-0">
        <p className="truncate text-[15px] font-semibold">{c.headline ?? c.title}</p>
        <p className="truncate text-xs text-muted-foreground">
          Ärende {c.bet} · {c.committee}
        </p>
      </div>
    </header>
  )
}

/** Headline and the decision's first sentence: the same top for every direction. */
function Top({ c, children }: { c: Case; children?: ReactNode }) {
  return (
    <section className="bg-card px-4 pt-4 pb-4">
      <p className="text-xs text-muted-foreground">
        {c.decided ? `Beslutat ${formatDate(c.decided)}` : "Kammaren har inte röstat än"}
      </p>
      <h1 className="mt-1 text-[21px] leading-[1.25] font-bold tracking-[-0.01em] text-balance">
        {c.headline ?? c.title}
      </h1>
      <p className="mt-2.5 text-[15px] leading-[1.55] text-foreground/80">
        {lead(c.summary[0] ?? "")[0]}
      </p>
      <p className="mt-1 text-sm text-primary">Läs hela beslutet</p>
      {children}
    </section>
  )
}

const score = (p: CasePoint) =>
  `${formatNumber(p.totals.Ja ?? 0)}–${formatNumber(p.totals.Nej ?? 0)}`

function WinnerTag({ p }: { p: CasePoint }) {
  const committee = p.winner === "utskottet"
  return (
    <span
      className={cn(
        "inline-flex h-5 items-center rounded-full px-1.5 text-[11px] font-semibold",
        committee ? "bg-muted text-foreground/70" : "bg-highlight text-foreground"
      )}
    >
      {committee ? "Utskottet vann" : "Reservationen vann"}
    </span>
  )
}

/* =====================================================================
 * D1 · Karta: an outline. Indentation and one rail carry the hierarchy.
 * ===================================================================== */

export function Karta({ c }: { c: Case }) {
  const voted = votedPoints(c)
  const quiet = c.points.filter((p) => !voted.includes(p))
  const focus = focusPoint(c)
  return (
    <>
      <AppHeader c={c} />
      <Top c={c} />
      <section className="px-3 pt-4 pb-8">
        <h2 className="px-1 text-[13px] font-semibold text-muted-foreground">
          Det här röstade de om
        </h2>
        <ol className="mt-2 overflow-hidden rounded-2xl bg-card">
          {voted.map((p) => (
            <KartaPoint key={p.punkt} c={c} p={p} initiallyOpen={p === focus} />
          ))}
          {quiet.length > 0 && (
            <li className="flex items-center gap-3 border-t px-3.5 py-3 text-sm text-muted-foreground">
              <span className="grid size-7 place-items-center rounded-full bg-muted text-xs font-semibold">
                +{quiet.length}
              </span>
              <span className="flex-1">
                {quiet.length === 1 ? "punkt" : "punkter"} utan omröstning{" "}(
                <Term word="acklamation">acklamation</Term>)
              </span>
              <ChevronRightIcon className="size-4" />
            </li>
          )}
        </ol>
      </section>
    </>
  )
}

function KartaPoint({
  c,
  p,
  initiallyOpen,
}: {
  c: Case
  p: CasePoint
  initiallyOpen: boolean
}) {
  const [open, setOpen] = useState(initiallyOpen)
  const res = reservationsFor(c, p)
  const outcome = outcomeSentence(p.outcome)
  return (
    <li className="border-t first:border-t-0">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        className="flex w-full items-start gap-3 px-3.5 py-3 text-left"
      >
        <span className="grid size-7 shrink-0 place-items-center rounded-full bg-foreground text-xs font-bold text-background">
          {p.punkt}
        </span>
        <span className="min-w-0 flex-1">
          <span className="line-clamp-2 text-[15px] leading-snug font-semibold">
            {p.title}
          </span>
          <span className="mt-1 flex items-center gap-2">
            <WinnerTag p={p} />
            <b className="text-xs tabular-nums">{score(p)}</b>
          </span>
        </span>
        <ChevronDownIcon
          className={cn("mt-1 size-4 text-muted-foreground transition-transform", open && "rotate-180")}
        />
      </button>
      {open && (
        <div className="relative ml-[27px] border-l-2 pr-3.5 pb-3 pl-5">
          <Branch
            choice="Ja"
            won={p.winner === "utskottet"}
            title="Utskottets förslag"
            parties={partiesVoting(p, "Ja")}
            votes={p.totals.Ja ?? 0}
          >
            <MotionVerdicts text={p.proposal} compact />
          </Branch>
          {res.map((r) => (
            <Branch
              key={r.nr}
              choice={r.nr === p.against?.nr ? "Nej" : null}
              won={p.winner !== "utskottet" && r.nr === p.against?.nr}
              title={`Reservation ${r.nr}`}
              parties={r.nr === p.against?.nr ? partiesVoting(p, "Nej") : r.parties}
              votes={r.nr === p.against?.nr ? (p.totals.Nej ?? 0) : null}
              note={r.nr === p.against?.nr ? undefined : "Föll i förberedande votering"}
            >
              {r.quote && <PartyQuote parties={r.parties} text={r.quote} />}
            </Branch>
          ))}
          {partiesVoting(p, "Avstår").length > 0 && (
            <Branch
              choice="Avstår"
              won={false}
              title="Lade ned sina röster"
              parties={partiesVoting(p, "Avstår")}
              votes={p.totals.Avstår ?? 0}
            />
          )}
          {outcome && <p className="mt-2 text-[13px] text-muted-foreground">{outcome}</p>}
        </div>
      )}
    </li>
  )
}

/** One alternative under a point: a node on the rail, its parties, its votes. */
function Branch({
  choice,
  won,
  title,
  parties,
  votes,
  note,
  children,
}: {
  choice: "Ja" | "Nej" | "Avstår" | null
  won: boolean
  title: string
  parties: string[]
  votes: number | null
  note?: string
  children?: ReactNode
}) {
  return (
    <div className="relative mt-3 first:mt-1">
      <span
        className={cn(
          "absolute top-1 -left-[27px] grid size-3 place-items-center rounded-full ring-4 ring-card",
          choice === "Ja" ? "bg-vote-ja" : choice === "Nej" ? "bg-vote-nej" : choice === "Avstår" ? "bg-vote-avstar" : "bg-muted-foreground/40"
        )}
      />
      <p className="flex items-center gap-2 text-sm">
        {choice && <span className="text-xs font-bold text-muted-foreground">{choice}</span>}
        <span className="flex-1 font-semibold">{title}</span>
        {won && <CheckIcon className="size-4 text-vote-ja" strokeWidth={3} />}
        {votes !== null && <b className="tabular-nums">{formatNumber(votes)}</b>}
      </p>
      <div className="mt-1 flex items-center gap-2">
        <PartyChips parties={parties} size="sm" />
        {note && <span className="text-xs text-muted-foreground">{note}</span>}
      </div>
      {children && <div className="mt-2">{children}</div>}
    </div>
  )
}

/* =====================================================================
 * D2 · Matchen: every point is a face-off. Left against right, parties
 * stand on the side they voted for, the score sits between them.
 * ===================================================================== */

export function Matchen({ c }: { c: Case }) {
  const voted = votedPoints(c)
  const focus = focusPoint(c)
  const rest = voted.filter((p) => p !== focus)
  const quiet = c.points.length - voted.length
  return (
    <>
      <AppHeader c={c} />
      <Top c={c} />
      <div className="px-3 pt-4 pb-8">
        {focus && <Face c={c} p={focus} />}
        {rest.length + quiet > 0 && (
          <section className="mt-3 overflow-hidden rounded-2xl bg-card">
            {rest.map((p) => (
              <div key={p.punkt} className="flex items-center gap-3 border-b px-3.5 py-2.5 last:border-b-0">
                <span className="w-6 text-xs font-semibold text-muted-foreground tabular-nums">
                  {p.punkt}
                </span>
                <span className="min-w-0 flex-1 truncate text-sm font-medium">{p.title}</span>
                <MiniScore p={p} />
              </div>
            ))}
            {quiet > 0 && (
              <p className="border-t px-3.5 py-2.5 text-sm text-muted-foreground">
                {quiet} {quiet === 1 ? "punkt" : "punkter"} till, utan omröstning
              </p>
            )}
          </section>
        )}
      </div>
    </>
  )
}

function MiniScore({ p }: { p: CasePoint }) {
  const ja = p.totals.Ja ?? 0
  const nej = p.totals.Nej ?? 0
  return (
    <span className="flex items-center gap-1.5 text-xs tabular-nums">
      <PartyChips parties={partiesVoting(p, "Ja").slice(0, 4)} size="sm" />
      <b className={cn(ja > nej && "text-vote-ja")}>{ja}</b>
      <span className="text-muted-foreground">–</span>
      <b className={cn(nej > ja && "text-vote-nej")}>{nej}</b>
    </span>
  )
}

function Face({ c, p }: { c: Case; p: CasePoint }) {
  const res = reservationsFor(c, p).find((r) => r.nr === p.against?.nr)
  const committeeWon = p.winner === "utskottet"
  const abstain = partiesVoting(p, "Avstår")
  return (
    <article className="overflow-hidden rounded-2xl bg-card">
      <header className="px-4 pt-3.5">
        <p className="text-xs font-semibold text-muted-foreground">
          <Term word="punkt">Punkt</Term> {p.punkt} av {c.points.length} · jämnast
        </p>
        <h3 className="mt-0.5 text-[17px] leading-snug font-semibold">{p.title}</h3>
      </header>

      <div className="mt-3 grid grid-cols-[1fr_auto_1fr] items-stretch">
        <Side
          align="left"
          won={committeeWon}
          votes={p.totals.Ja ?? 0}
          choice="Ja"
          title="Utskottets förslag"
          parties={partiesVoting(p, "Ja")}
        />
        <div className="flex flex-col items-center justify-center px-1 text-[11px] font-semibold text-muted-foreground">
          mot
        </div>
        <Side
          align="right"
          won={!committeeWon}
          votes={p.totals.Nej ?? 0}
          choice="Nej"
          title={res ? `Reservation ${res.nr}` : "Nej"}
          parties={partiesVoting(p, "Nej")}
        />
      </div>

      <div className="grid grid-cols-2 gap-px border-t bg-border">
        <p className="line-clamp-6 bg-card px-3.5 py-3 text-[13px] leading-[1.45]">{committeeLine(p)}</p>
        <p className="line-clamp-6 bg-card px-3.5 py-3 text-[13px] leading-[1.45]">
          {res?.quote ? trimQuote(res.quote) : "Mot utskottets förslag."}
        </p>
      </div>

      <footer className="flex flex-wrap items-center gap-x-2 gap-y-1 border-t bg-muted/60 px-3.5 py-2.5 text-xs text-muted-foreground">
        {p.margin && (
          <b className="font-semibold text-foreground">
            {p.margin.margin} {p.margin.margin === 1 ? "rösts" : "rösters"} marginal
          </b>
        )}
        {abstain.length > 0 && (
          <span className="flex items-center gap-1">
            · avstod <PartyChips parties={abstain} size="sm" />
          </span>
        )}
        <span>· {p.totals.Frånvarande ?? 0} frånvarande</span>
      </footer>
    </article>
  )
}

function Side({
  align,
  won,
  votes,
  choice,
  title,
  parties,
}: {
  align: "left" | "right"
  won: boolean
  votes: number
  choice: "Ja" | "Nej"
  title: string
  parties: string[]
}) {
  return (
    <div
      className={cn(
        "flex flex-col gap-1.5 px-3.5 py-3",
        align === "right" && "items-end text-right",
        won && (choice === "Ja" ? "bg-vote-ja/8" : "bg-vote-nej/8")
      )}
    >
      <p className="flex items-center gap-1 text-xs font-semibold text-muted-foreground">
        {won && align === "left" && <CheckIcon className="size-3.5 text-vote-ja" strokeWidth={3} />}
        {choice} · {title}
        {won && align === "right" && <CheckIcon className="size-3.5 text-vote-ja" strokeWidth={3} />}
      </p>
      <p
        className="text-[34px] leading-none font-bold tabular-nums"
        style={{ color: `var(--vote-${choice.toLowerCase()})` }}
      >
        {votes}
      </p>
      <span className={cn("flex flex-wrap gap-1", align === "right" && "justify-end")}>
        {parties.map((x) => (
          <PartyChip key={x} code={x} />
        ))}
      </span>
    </div>
  )
}

/* =====================================================================
 * D3 · Trådar: the chat stays, but each point is its own thread.
 * Replies show who answered whom; reactions show who voted for what.
 * ===================================================================== */

export function TradarList({ c }: { c: Case }) {
  const voted = votedPoints(c)
  const quiet = c.points.length - voted.length
  return (
    <>
      <AppHeader c={c} />
      <Top c={c} />
      <section className="bg-card">
        <h2 className="border-t px-4 pt-3 pb-1 text-[13px] font-semibold text-muted-foreground">
          {c.points.length} trådar, en per <Term word="punkt">punkt</Term>
        </h2>
        {voted.map((p) => {
          const res = reservationsFor(c, p)
          return (
            <div key={p.punkt} className="flex items-center gap-3 px-4 py-2.5">
              <span className="grid size-11 shrink-0 place-items-center rounded-full bg-muted text-sm font-bold">
                #{p.punkt}
              </span>
              <span className="min-w-0 flex-1 border-b pb-2.5">
                <span className="flex items-baseline gap-2">
                  <b className="min-w-0 flex-1 truncate text-[15px] font-semibold">{p.title}</b>
                  <span className="text-xs text-muted-foreground tabular-nums">{score(p)}</span>
                </span>
                <span className="mt-0.5 flex items-center gap-1.5 text-sm text-muted-foreground">
                  <PartyFaces parties={seated(res.flatMap((r) => r.parties))} />
                  <span className="truncate">
                    {res.length} {res.length === 1 ? "reservation" : "reservationer"} ·{" "}
                    {p.winner === "utskottet" ? "utskottet vann" : "reservationen vann"}
                  </span>
                </span>
              </span>
            </div>
          )
        })}
        {quiet > 0 && (
          <p className="px-4 py-3 text-sm text-muted-foreground">
            + {quiet} trådar utan omröstning
          </p>
        )}
        <div className="flex items-center gap-3 border-t px-4 py-3">
          <span className="grid size-11 shrink-0 place-items-center rounded-full bg-[#1f2933] text-white">
            <MegaphoneIcon className="size-5" />
          </span>
          <span className="text-[15px]">
            <b className="block font-semibold">Debatten</b>
            <span className="text-sm text-muted-foreground">
              {c.debate ? `${c.debate.messages.length} anföranden` : "Ingen debatt"}
            </span>
          </span>
        </div>
      </section>
    </>
  )
}

export function TradarThread({ c }: { c: Case }) {
  const p = focusPoint(c)
  if (!p) return null
  const res = reservationsFor(c, p)
  const firstSpeech = c.debate?.messages.find((m) => c.debate!.highlights.includes(m.nr))
  return (
    <>
      <header className="sticky top-0 z-10 flex min-h-[56px] items-center gap-2 border-b bg-card/95 py-1.5 pr-3 pl-1 backdrop-blur">
        <ChevronLeftIcon className="size-7 shrink-0 text-primary" />
        <span className="grid size-9 shrink-0 place-items-center rounded-full bg-muted text-sm font-bold">
          #{p.punkt}
        </span>
        <div className="min-w-0">
          <p className="truncate text-[15px] font-semibold">{p.title}</p>
          <p className="truncate text-xs text-muted-foreground">i {c.headline}</p>
        </div>
      </header>
      <div className="bg-wallpaper px-3 pb-8">
        <Divider>{formatDate(c.report.date)} · i utskottet</Divider>
        <ThreadBubble
          from={c.committee}
          avatar={<GavelIcon className="size-4" />}
          reactions={partiesVoting(p, "Ja")}
          choice="Ja"
          id="u"
        >
          <MotionVerdicts text={p.proposal} compact />
        </ThreadBubble>
        {res.map((r) => (
          <ThreadBubble
            key={r.nr}
            from={`Reservation ${r.nr}`}
            parties={r.parties}
            replyTo={committeeLine(p)}
            reactions={r.nr === p.against?.nr ? partiesVoting(p, "Nej") : []}
            choice="Nej"
            id={r.nr}
          >
            {r.quote ? trimQuote(r.quote) : "Ville något annat."}
          </ThreadBubble>
        ))}
        {firstSpeech && (
          <>
            <Divider>{c.debate && formatDate(c.debate.date)} · debatt</Divider>
            <MessageBubble message={firstSpeech} mine={false} first last onJumpTo={() => {}} />
          </>
        )}
        <Divider>{c.decided && formatDate(c.decided)} · omröstning</Divider>
        <div className="mx-auto mt-1 w-fit rounded-2xl bg-card px-4 py-2.5 text-center shadow-[0_1px_0.5px_rgb(0_0_0/0.08)]">
          <p className="text-xs text-muted-foreground">Talmannen</p>
          <p className="text-[22px] font-bold tabular-nums">{score(p)}</p>
          <p className="text-sm font-semibold">
            {p.winner === "utskottet" ? "Utskottets förslag vann" : "Reservationen vann"}
          </p>
          {p.margin && (
            <p className="text-xs text-muted-foreground">
              {p.margin.margin} rösters marginal · {p.totals.Avstår ?? 0} avstod
            </p>
          )}
        </div>
        <Note>Reaktionerna är partiernas röster.</Note>
      </div>
    </>
  )
}

function ThreadBubble({
  from,
  avatar,
  parties,
  replyTo,
  reactions,
  choice,
  children,
}: {
  from: string
  avatar?: ReactNode
  parties?: string[]
  replyTo?: string
  reactions: string[]
  choice: "Ja" | "Nej"
  id: string
  children: ReactNode
}) {
  return (
    <div className="mt-2.5 flex items-end gap-2">
      {parties ? (
        <PartyFaces parties={parties.slice(0, 1)} className="mb-5" />
      ) : (
        <span className="mb-5 grid size-7 shrink-0 place-items-center rounded-full bg-[#6b4fbb] text-white">
          {avatar}
        </span>
      )}
      <div className="max-w-[86%]">
        <article className="rounded-2xl rounded-bl-md bg-card px-3 py-2 shadow-[0_1px_0.5px_rgb(0_0_0/0.08)]">
          <p className="flex items-center gap-1.5 text-xs font-semibold">
            {from}
            {parties && <PartyChips parties={parties} size="sm" />}
          </p>
          {replyTo && (
            <p className="mt-1 flex gap-1 rounded-lg border-l-[3px] border-[#6b4fbb] bg-muted px-2 py-1 text-xs text-muted-foreground">
              <CornerDownRightIcon className="size-3 shrink-0 translate-y-0.5" />
              <span className="line-clamp-2">Svar på utskottet: {replyTo}</span>
            </p>
          )}
          <div className="mt-1.5 text-[15px] leading-[1.45]">{children}</div>
        </article>
        {reactions.length > 0 && (
          <p className="-mt-2 ml-3 flex w-fit items-center gap-1 rounded-full border-2 border-wallpaper bg-card px-1.5 py-0.5 shadow-sm">
            <span
              className={cn(
                "grid size-4 place-items-center rounded-full text-white",
                choice === "Ja" ? "bg-vote-ja" : "bg-vote-nej"
              )}
            >
              <CheckIcon className="size-3" strokeWidth={3} />
            </span>
            {reactions.map((r) => (
              <PartyChip key={r} code={r} size="sm" />
            ))}
          </p>
        )}
      </div>
    </div>
  )
}
