/**
 * Flows, not screens: one phone you can click through, on live data from the
 * app's dev server (/api is proxied to localhost:5173). The questions the
 * flows answer, in order: what was decided, who wanted what, why, can I
 * trust it. No polls, no chat: the log is a list of sources at the end.
 */
import {
  createContext,
  use,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react"
import {
  useInfiniteQuery,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query"
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  BellIcon,
  BellRingIcon,
  CheckIcon,
  CalendarDaysIcon,
  SearchIcon,
  XIcon,
  ShareIcon,
  ArrowUpRightIcon,
  GavelIcon,
  MinusIcon,
  PlusIcon,
} from "lucide-react"
import {
  aheadLine,
  Case,
  caseAnswer,
  isAhead,
  Matter,
  closeCall,
  type CasePoint,
  committeeName,
  partyLine,
  shortDay,
  utskottOf,
  V1Home,
  V1Party,
  addWeeks,
  weekNumber,
  weekOf,
  weekRange,
  type WeekKey,
  decisionText,
  lead,
  parseProposal,
  partiesVoting,
  seated,
  type Demand,
  andList,
  asked,
  byMargin,
  gotWord,
  type Asked,
  shareLine,
  voteCard,
} from "@workspace/shared"
import { cn } from "@workspace/ui/lib/utils"

import {
  BarAction,
  ShowMore,
  Fold,
  Go,
  LayerHeader,
  OpenItem,
  OpenList,
  OpenRow,
  Outcome,
  PartyChip,
  Quote,
  Section,
  Sides,
  Unfold,
} from "@/components/system"
import { VoteMembers } from "./VoteMembers"
import {
  formatDate,
  formatShortDate,
  party,
  PARTY_ORDER,
  reportUrl,
} from "@/lib/riksdag"

import { Hemicycle } from "./Hemicycle"
import { hrefOf } from "./address"
import {
  AheadView,
  GovernmentLead,
  GovernmentMore,
  Planned,
  Steps,
  useFront,
} from "./ahead"
import { get, today } from "./data"
import { Ai, Om } from "./about"
import { Pulsen, Tidslinje } from "./trender"

/* ---------- Data: the same endpoints the app uses ---------- */

/** "28 feb.", with the year when it is not this year's: search spans years. */
const dated = (d: string) =>
  d.slice(0, 4) === String(new Date().getFullYear())
    ? formatShortDate(d)
    : `${formatShortDate(d)} ${d.slice(0, 4)}`

export const caseQuery = (id: string) => ({
  queryKey: ["flow", "case", id],
  queryFn: () => get(`/cases/${id}`, (x) => Matter.parse(x)),
  staleTime: Infinity,
})

export type RelatedCase = { id: string; title: string; done: string }
const relatedQueryOf = (id: string) => ({
  queryKey: ["flow", "related", id],
  queryFn: () => get(`/cases/${id}/related`, (x) => x as RelatedCase[]),
  staleTime: Infinity,
})

/* ---------- Layers: the grammar is in @/components/system ---------- */

export type Screen =
  /** A week by its address, "2026-50"; null: this week. */
  | { kind: "hem"; week: WeekKey | null }
  | { kind: "arende"; id: string }
  | { kind: "omrostning"; id: string; punkt: string }
  | {
      kind: "parti"
      parti: string
      utskott: string | null
      med?: string
      from: string
    }
  | { kind: "kallor"; id: string }
  /** What was searched for, so back to Sök finds the same hits. */
  | { kind: "sok"; q?: string }
  | { kind: "trender" }
  | { kind: "trend"; id: string }
  | { kind: "om" }
  | { kind: "ai" }

export const LAYER: Record<Screen["kind"], string> = {
  hem: "Hem",
  arende: "Ärende",
  omrostning: "Omröstning",
  parti: "Parti",
  kallor: "Källor",
  sok: "Sök",
  trender: "Trender",
  trend: "Trend",
  om: "Om",
  ai: "I din AI-app",
}
export const BACK: Record<Screen["kind"], string> = {
  hem: "Hem",
  arende: "Ärendet",
  omrostning: "Omröstningen",
  parti: "Partiet",
  kallor: "Källor",
  sok: "Sökningen",
  trender: "Trender",
  trend: "Trenden",
  om: "Om",
  ai: "I din AI-app",
}

export type Nav = {
  push: (s: Screen) => void
  /** Swap this screen for another without a step back (a week for a week). */
  replace?: (s: Screen) => void
}

/** One phone you click through. Starts at `start`; back pops. */
export function ScreenView({ s, nav }: { s: Screen; nav: Nav }) {
  if (s.kind === "hem") return <Hem week={s.week ?? thisWeek()} nav={nav} />
  if (s.kind === "arende")
    return <WithCase id={s.id}>{(c) => <Arende c={c} nav={nav} />}</WithCase>
  if (s.kind === "omrostning")
    return (
      <WithCase id={s.id}>
        {(c) => <Omrostning c={c} punkt={s.punkt} nav={nav} />}
      </WithCase>
    )
  if (s.kind === "kallor")
    return <WithCase id={s.id}>{(c) => <Kallor c={c} />}</WithCase>
  if (s.kind === "sok") return <Sok q0={s.q ?? ""} nav={nav} />
  if (s.kind === "trender")
    return <Pulsen onOpen={(id) => nav.push({ kind: "trend", id })} />
  if (s.kind === "trend")
    return (
      <Tidslinje
        key={s.id}
        id={s.id}
        onOpen={(id) => nav.push({ kind: "arende", id })}
      />
    )
  if (s.kind === "om") return <Om nav={nav} />
  if (s.kind === "ai") return <Ai />
  return <Parti s={s} nav={nav} />
}

function WithCase({
  id,
  children,
}: {
  id: string
  children: (c: Case) => ReactNode
}) {
  const q = useQuery(caseQuery(id))
  if (q.isPending) return <Wait />
  if (q.isError) return <Oops error={q.error} />
  if (isAhead(q.data)) {
    const a = q.data
    return (
      <AheadView
        a={a}
        follow={a.report && <Follow key={a.report.id} id={a.report.id} />}
      />
    )
  }
  return children(q.data)
}
const Wait = () => (
  <p className="p-5 text-subhead text-muted-foreground">Hämtar …</p>
)
const Oops = ({ error }: { error: Error }) => (
  <p className="p-5 text-subhead text-vote-nej">{error.message}</p>
)

/** Who asked: the government, or the reservation's parties. */
function Askers({ d }: { d: Demand }) {
  return d.government ? (
    <span className="inline-flex h-6 items-center gap-1 rounded-sm bg-foreground px-1.5 text-caption font-semibold text-background">
      <GavelIcon className="size-3" /> Regeringen
    </span>
  ) : (
    <span className="inline-flex flex-wrap gap-1">
      {d.askers.map((p) => (
        <PartyChip key={p} code={p} />
      ))}
    </span>
  )
}

/** The outcome with its subject: "L, KD, M och SD fick inte igenom det 155–156". */
function Who({ d, score = true }: { d: Asked; score?: boolean }) {
  return (
    <p className="text-subhead">
      {d.government ? "Regeringen" : andList(d.askers)}{" "}
      <span
        className={cn(
          "font-semibold",
          d.got ? "text-vote-ja" : "text-vote-nej"
        )}
      >
        {gotWord(d)}
      </span>{" "}
      sitt förslag
      {score && (
        <>
          ,{" "}
          <span className="font-semibold tabular-nums">
            {d.votesFor}–{d.votesAgainst}
          </span>
        </>
      )}
      {Math.abs(d.votesFor - d.votesAgainst) <= 5 && (
        <span className="text-muted-foreground"> (knappt)</span>
      )}
      .
    </p>
  )
}

const Verdict = ({ d }: { d: Asked }) => (
  <Outcome
    got={d.got}
    partial={d.partial}
    votesFor={d.votesFor}
    votesAgainst={d.votesAgainst}
  />
)

/**
 * Where the quote comes from, said plainly: whose motion, and that it is one
 * demand of several when the side asked for more than one.
 */
function quotedFrom(d: Asked): string {
  const whose =
    d.from && (d.askers.length > 1 || d.from !== d.askers[0])
      ? `Ur ${d.from}:s motion`
      : "Ur deras motion"
  return d.of > 1
    ? `${whose}, ordagrant: ett av ${d.of} krav i samma omröstning`
    : `${whose}, ordagrant`
}

/** A first-round vote between reservations, with each reservation's parties. */
type Round = {
  options: { label: string; votes: number; parties: string[] }[]
  winner: string | null
  abstained: number
}
function roundsOf(c: Case, p: CasePoint): Round[] {
  const partiesOf = (label: string) => {
    const nr = label.match(/res\. (\d+)/)?.[1]
    const r = nr
      ? c.report.reservations.find((x) => x.nr === nr && x.punkt === p.punkt)
      : undefined
    return r?.parties ?? []
  }
  return p.preliminary.map((r) => ({
    options: r.options.map((o) => ({ ...o, parties: partiesOf(o.label) })),
    winner: r.winner,
    abstained: r.abstained,
  }))
}

/** Parties whose own reservation fell in a first round: why they sat out the last. */
function fellFirst(c: Case, p: CasePoint): Map<string, string> {
  const out = new Map<string, string>()
  for (const r of roundsOf(c, p))
    for (const o of r.options)
      if (o.label !== r.winner) for (const x of o.parties) out.set(x, o.label)
  return out
}

/**
 * Said vs did: a party behind a reservation that did not vote for it when
 * it was put to the chamber. Ja is the committee, so its own side is Nej.
 */
function saidVsDid(d: Asked): string[] {
  if (d.government) return []
  return d.askers.flatMap((p) => {
    const line = partyLine(
      d.point.byParty.find((b) => b.party === p) ?? { Ja: 0, Nej: 0, Avstår: 0 }
    )
    if (line === d.side || line === null) return []
    return [
      line === "Avstår"
        ? `${p} stod bakom förslaget men lade ned sina röster när det gällde.`
        : `${p} stod bakom förslaget men röstade emot det när det gällde.`,
    ]
  })
}

/** A party tag's tap: the party, in the committee this case came from. */
const partyFrom = (nav: Nav, c: Case) => (parti: string) =>
  nav.push({ kind: "parti", parti, utskott: utskottOf(c.bet), from: c.id })

/** Which parties stood behind the demand, and which against it. */
function sides(d: Asked) {
  const ja = partiesVoting(d.point, "Ja")
  const nej = partiesVoting(d.point, "Nej")
  const abstained = {
    parties: partiesVoting(d.point, "Avstår"),
    count: d.point.totals.Avstår ?? 0,
  }
  // Ja is the committee's side; the demand may be on either.
  return d.side === "Ja"
    ? { forParties: ja, against: nej, abstained }
    : { forParties: nej, against: ja, abstained }
}

/**
 * "Vad ändras": the decision's effect, in Riksdagen's own plain words, with
 * the procedure taken out. "Riksdagen sa ja till regeringens förslag som
 * innebär att X" → "X"; a list the summary announces becomes points.
 */
export function whatChanges(c: Case): {
  lead: string
  points: string[]
  from: string | null
} | null {
  const paras = c.summary.flatMap((p) => p.split(/(?<=\.)\s+(?=[A-ZÅÄÖ])/))
  const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1)
  const rewrite = (t: string): string | null => {
    if (
      /^Riksdagen sa (?:också )?ja till (?:regeringens|utskottets) förslag\.$/.test(
        t
      )
    )
      return null
    let m = t.match(
      /^Riksdagen sa ja till regeringens förslag som innebär att (.+)$/
    )
    if (m) return cap(m[1]!)
    m = t.match(
      /^Riksdagen riktar (?:ett|flera) tillkännagivanden?, (?:en|flera) uppmaning(?:ar)?, till regeringen om att (.+)$/
    )
    if (m) return `Regeringen uppmanas att ${m[1]}`

    if (/^Riksdagen sa nej till/.test(t))
      return "Inget ändras: riksdagen sa nej till förslagen."
    return t
  }
  let lead: string | null = null
  let i = 0
  for (; i < paras.length && !lead; i++) lead = rewrite(paras[i]!)
  if (!lead) return null
  // "Riksdagen sa ja till regeringens förslag till ändringar i abortlagen."
  // names the law, not the change: the next sentence says what it does.
  if (lead.length < 90 && paras[i] && !/(?:\batt|:)$/.test(paras[i]!))
    lead = `${lead} ${paras[i++]}`
  // "Lagändringarna innebär bland annat att" / "…följande krav:" announce a list.
  const points: string[] = []
  const at = paras.findIndex((p, k) => k >= i && /(?:\batt|:)$/.test(p))
  if (at >= 0)
    for (const p of paras.slice(at + 1, at + 4))
      if (p.length < 220 && !/(?:\batt|:)$/.test(p))
        points.push(cap(p.replace(/[.;,]*$/, "")))
  const from =
    c.summary
      .join(" ")
      .match(
        /(?:träder i kraft|börja[r]? gälla) (?:den )?(\d{1,2} \w+ \d{4})/
      )?.[1] ?? null
  return { lead, points, from }
}

function Changes({ c }: { c: Case }) {
  const w = whatChanges(c)
  if (!w) return null
  return (
    <div className="mt-3">
      <p className="text-reading">{w.lead}</p>
      {w.points.length > 0 && (
        <ul className="mt-2 flex list-disc flex-col gap-1 pl-5 text-callout marker:text-muted-foreground">
          {w.points.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
      )}
      {w.from && (
        <p className="mt-2 text-footnote font-semibold">
          Gäller från {w.from}.
        </p>
      )}
    </div>
  )
}

/**
 * What matters most first: a government bill before a reservation on a
 * motion, then the closest vote. A 20–267 vote on film policy is not the
 * week's story; a 155–156 vote on the abortion law is.
 */
const weight = (c: Case, d: Asked) =>
  (c.propositions.length ? 0 : 1000) + Math.abs(d.votesFor - d.votesAgainst)

/* =====================================================================
 * Layer 1 · Hem: what was decided this week? The lead, the rest, the end.
 * ===================================================================== */

/**
 * One request for the week: the list and every decided case, which then
 * open without a wait (the cases go into the cache they are read from).
 */
/** The week it is now: what / shows. */
export const thisWeek = () => weekOf(today())

function useWeek(week: WeekKey) {
  const qc = useQueryClient()
  return useQuery({
    // The week shown stays while the next loads: the picker does not jump.
    placeholderData: (prev) => prev,
    queryKey: ["flow", "week", week],
    queryFn: () =>
      get(`/v1/week?vecka=${week}`, (x) => {
        const w = x as { home: unknown; cases: Record<string, unknown> }
        const cases = new Map<string, Case>()
        for (const [id, c] of Object.entries(w.cases))
          if (c) {
            const parsed = Case.parse(c)
            cases.set(id, parsed)
            qc.setQueryData(["flow", "case", id], parsed)
          }
        return { home: V1Home.parse(w.home), cases }
      }),
  })
}

type Week = NonNullable<ReturnType<typeof useWeek>["data"]>

/** The week's decisions: contested ones by weight, then the quiet ones. */
function weekRows(w: Week) {
  const decided = w.home.items.filter((i) => i.decided)
  const rows = decided.map((i) => {
    const c = w.cases.get(i.id)
    return { i, c, d: c ? byMargin(c)[0] : undefined }
  })
  const contested = rows
    .filter((r) => r.c && r.d)
    .sort((a, b) => weight(a.c!, a.d!) - weight(b.c!, b.d!))
  // No vote we hold is not "everyone agreed" while the votes may be on
  // their way.
  const unknown = (r: (typeof rows)[number]) => !r.d && r.i.pending
  return {
    decided,
    contested,
    quiet: rows.filter((r) => !r.d && !unknown(r)),
    awaiting: rows.filter(unknown),
  }
}

/** The case open beside the list on a wide screen, so the list can mark it. */
export const OpenCase = createContext<string | null>(null)
/** Decisions that went to a vote: the first in full, the rest in brief. */
function Contested({
  rows,
  title,
  nav,
}: {
  rows: ReturnType<typeof weekRows>["contested"]
  title: string
  nav: Nav
}) {
  const openCase = use(OpenCase)
  const [top, ...rest] = rows
  const open = (id: string) => nav.push({ kind: "arende", id })
  return (
    <>
      {top && (
        <Section title={title} note="Vårt urval">
          <OpenItem
            current={openCase === top.i.id}
            href={hrefOf({ kind: "arende", id: top.i.id })}
            onOpen={() => open(top.i.id)}
            action="Vem ville vad, och varför"
          >
            <h2 className="font-heading text-title2 font-semibold">
              {top.c!.headline ?? top.i.title}
            </h2>
            {top.d!.fromMotion ? (
              <>
                <p className="mt-2 text-footnote text-muted-foreground">
                  {top.d!.point.title}. {andList(top.d!.askers)} ville:
                </p>
                <Quote className="mt-1 line-clamp-3">{top.d!.text}</Quote>
              </>
            ) : (
              <p className="mt-2 line-clamp-4 text-callout">
                {whatChanges(top.c!)?.lead ?? top.d!.point.title}
              </p>
            )}
            <div className="mt-2">
              <Who d={top.d!} />
            </div>
            <CloseCall p={top.d!.point} side={top.d!.side} />
            <div className="mt-3">
              <Sides {...sides(top.d!)} onParty={partyFrom(nav, top.c!)} />
            </div>
          </OpenItem>
          <p className="mt-3 text-caption text-muted-foreground">
            Regeringens förslag först, sedan jämnast omröstning.
          </p>
        </Section>
      )}

      {rest.length > 0 && (
        <Section title="Också omröstning">
          {rest.map(({ i, c, d }) => (
            <OpenItem
              key={i.id}
              current={openCase === i.id}
              href={hrefOf({ kind: "arende", id: i.id })}
              onOpen={() => open(i.id)}
              action="Vem ville vad"
            >
              <h3 className="font-heading text-title3 font-semibold">
                {c!.headline ?? i.title}
              </h3>
              <div className="mt-1.5">
                <Who d={d!} />
              </div>
            </OpenItem>
          ))}
        </Section>
      )}
    </>
  )
}

/** A vote as one bar, the demand's side to the left; the winner in ink. */
function VoteBar({ d }: { d: Asked }) {
  const { forParties, against } = sides(d)
  const side = (
    votes: number,
    parties: string[],
    won: boolean,
    end = false
  ) => (
    <div style={{ flexGrow: votes }} className="min-w-0 basis-0">
      <strong
        className={cn("block text-title3 tabular-nums", end && "text-right")}
      >
        {votes}
      </strong>
      <span
        className={cn(
          "block h-2.5",
          won ? "bg-foreground" : "bg-foreground/30"
        )}
      />
      <span className={cn("mt-1.5 flex flex-wrap gap-1", end && "justify-end")}>
        {parties.map((p) => (
          <PartyChip key={p} code={p} size="sm" />
        ))}
      </span>
    </div>
  )
  return (
    <div className="mt-3 flex gap-1">
      {side(d.votesFor, forParties, d.got)}
      {side(d.votesAgainst, against, !d.got, true)}
    </div>
  )
}

/** Hem when this week has had no votes: the last one there was. */
function LatestVote({ week, nav }: { week: WeekKey; nav: Nav }) {
  const data = useWeek(week).data
  if (!data || data.home.from !== weekRange(week).from) return null
  // The last day's; of those, the one that would lead its week.
  const { contested } = weekRows(data)
  const last = contested
    .map((r) => r.i.changed)
    .sort()
    .at(-1)
  const top = contested.find((r) => r.i.changed === last)
  if (!top) return null
  const { i, c, d } = top
  return (
    <Section title="Senaste omröstningen" note={formatShortDate(i.changed)}>
      <Go
        href={hrefOf({ kind: "arende", id: i.id })}
        onOpen={() => nav.push({ kind: "arende", id: i.id })}
        className="block pt-1 text-left"
      >
        <h3 className="mb-1 font-heading text-title3 font-bold">
          {c!.headline ?? i.title}
        </h3>
        <Who d={d!} score={false} />
        <VoteBar d={d!} />
      </Go>
    </Section>
  )
}

/**
 * Hem: this week, what is new and what is coming; any week, what was
 * decided. On a wide screen with nothing open beside it, in two columns.
 */
export function Hem({
  week: key,
  nav,
  columns = false,
}: {
  week: WeekKey
  nav: Nav
  columns?: boolean
}) {
  const week = useWeek(key)
  const openCase = use(OpenCase)
  // Another week starts at its top, wherever the last one was read to.
  const top0 = useRef<HTMLDivElement>(null)
  useEffect(() => {
    top0.current?.closest(".overflow-y-auto")?.scrollTo({ top: 0 })
  }, [key])
  const [quietOpen, setQuietOpen] = useState(false)
  const before = useVotesBefore(key)
  const now = key === thisWeek()
  const front = useFront(now).data
  if (week.isPending) return <Wait />
  if (week.isError) return <Oops error={week.error} />
  const h = week.data.home
  const { decided, contested, quiet, awaiting } = weekRows(week.data)
  const latest = now && !contested.length ? before?.week : undefined
  const n = h.signal.decided
  const summary = !n
    ? "Inga beslut den här veckan."
    : !contested.length && !awaiting.length
      ? `${n} beslut, ${n === 1 ? "utan omröstning" : "alla utan omröstning"}.`
      : [
          contested.length
            ? `${n} beslut, ${contested.length} efter omröstning.`
            : `${n} beslut.`,
          awaiting.length === n
            ? "Röstsiffrorna har inte kommit än."
            : awaiting.length
              ? `För ${awaiting.length} har röstsiffrorna inte kommit än.`
              : "",
        ]
          .filter(Boolean)
          .join(" ")
  const open = (id: string) => nav.push({ kind: "arende", id })

  const [newest, ...older] = front?.government ?? []
  const lead = newest && (
    <GovernmentLead
      large={columns}
      d={newest}
      content={front!.content}
      nav={nav}
    />
  )
  const planned = !!front?.planned.length && (
    <Planned days={front.planned} nav={nav} />
  )
  const more = older.length > 0 && (
    <GovernmentMore
      docs={older}
      shown={[newest!.signers.at(-1)?.id ?? ""]}
      nav={nav}
    />
  )
  const vote = latest && <LatestVote week={latest} nav={nav} />
  const decisions = (
    <>
      <Contested rows={contested} title="Veckans viktigaste" nav={nav} />
      {quiet.length > 0 && (
        <Section title="Alla var överens">
          <Fold
            label={`${quiet.length} beslut utan omröstning`}
            open={quietOpen}
            onToggle={() => setQuietOpen(!quietOpen)}
          />
          {quietOpen && (
            <Unfold>
              <OpenList>
                {quiet.map(({ i, c }) => (
                  <OpenRow
                    key={i.id}
                    current={openCase === i.id}
                    href={hrefOf({ kind: "arende", id: i.id })}
                    onOpen={() => open(i.id)}
                  >
                    <span className="block text-subhead">
                      {c?.headline ?? i.title}
                    </span>
                  </OpenRow>
                ))}
              </OpenList>
            </Unfold>
          )}
        </Section>
      )}
      {awaiting.length > 0 && (
        <Section
          title="Röstsiffrorna kommer"
          note="Vi hämtar omröstningarna varje natt"
        >
          <OpenList>
            {awaiting.map(({ i, c }) => (
              <OpenRow
                key={i.id}
                current={openCase === i.id}
                href={hrefOf({ kind: "arende", id: i.id })}
                onOpen={() => open(i.id)}
              >
                <span className="block text-subhead">
                  {c?.headline ?? i.title}
                </span>
              </OpenRow>
            ))}
          </OpenList>
        </Section>
      )}
    </>
  )
  const weeks = (
    <Section
      title={now ? "Vecka för vecka" : "Fler veckor"}
      note="Mörkt: omröstning"
    >
      {now && (
        <>
          <WeekPicker week={key} nav={nav} />
          <p className="text-subhead text-muted-foreground">{summary}</p>
        </>
      )}
      <WeekStrip week={key} nav={nav} />
      <EarlierWeek week={key} nav={nav} />
    </Section>
  )
  const source = (
    <p className="mx-5 mt-4 text-caption text-muted-foreground">
      {h.updated && `Omröstningar till och med ${shortDay(h.updated)}. `}
      Hämtas varje natt från{" "}
      <a
        href="https://data.riksdagen.se"
        target="_blank"
        rel="noreferrer"
        className="link"
      >
        Riksdagens öppna data
      </a>
      .
    </p>
  )
  const top = now ? (
    <>
      <h1 className="sr-only">Vad händer i riksdagen?</h1>
      <FollowedNews decided={decided} onOpen={open} />
    </>
  ) : (
    <header className="mt-2 bg-card px-5 pt-5 pb-4">
      <h1 className="font-heading text-title1 font-bold text-balance">
        Vad riksdagen beslutade
      </h1>
      <WeekPicker week={key} nav={nav} />
      <p className="mt-1 text-callout">{summary}</p>
      <FollowedNews decided={decided} onOpen={open} />
    </header>
  )

  return (
    <div
      ref={top0}
      className={cn(
        "pb-4 transition-opacity duration-200",
        week.isPlaceholderData && "opacity-50"
      )}
    >
      {columns ? (
        <div className="grid grid-cols-[2fr_1fr] items-start gap-x-3 pt-2">
          <div className="min-w-0">
            {top}
            {decisions}
            {lead}
            {more}
          </div>
          <div className="min-w-0">
            {planned}
            {vote}
            {weeks}
            {source}
          </div>
        </div>
      ) : (
        <>
          {top}
          {decisions}
          {lead}
          {planned}
          {more}
          {vote}
          {weeks}
          {source}
        </>
      )}
    </div>
  )
}

/* ---------- Which week ---------- */

type WeekInfo = {
  week: WeekKey
  from: string
  to: string
  decided: number
  /** Decisions that went to a vote. */
  contested: number
  votes: number
  /** Decisions whose votes may not have reached us yet. */
  pending?: number
}

/** Every week since the data starts, newest first: the calendar's and strip's. */
function useWeeks() {
  return useQuery({
    queryKey: ["flow", "weeks"],
    queryFn: () => get("/v1/weeks", (x) => x as WeekInfo[]),
    staleTime: 5 * 60_000,
  })
}

const dayMonth = (d: string) => shortDay(d).replace(/^\S+ /, "")
const yearOf = (k: WeekKey) => k.slice(0, 4)

/** "Den här veckan", "Förra veckan", "Vecka 48", "Vecka 48 2024". */
function weekName(k: WeekKey) {
  const now = thisWeek()
  if (k === now) return "Den här veckan"
  if (k === addWeeks(now, -1)) return "Förra veckan"
  return `Vecka ${weekNumber(k)}${yearOf(k) === yearOf(now) ? "" : ` ${yearOf(k)}`}`
}

/** Go to a week: this week is /, any other its own address. */
const toWeek = (nav: Nav, k: WeekKey) =>
  (nav.replace ?? nav.push)({ kind: "hem", week: k === thisWeek() ? null : k })

const STRIP = 12

/**
 * Which week this is, and the way to the others: the name opens the calendar
 * of every week, and the arrows, side by side, step one at a time.
 */
function WeekPicker({ week, nav }: { week: WeekKey; nav: Nav }) {
  const weeks = useWeeks()
  const [calendar, setCalendar] = useState(false)
  const go = (k: WeekKey) => toWeek(nav, k)
  const all = [...(weeks.data ?? [])].reverse() // oldest first
  const first = all[0]?.week
  const { from, to } = weekRange(week)
  const arrow =
    "grid size-11 shrink-0 place-items-center rounded-full transition hover:bg-foreground/5 active:scale-95 disabled:opacity-25 disabled:hover:bg-transparent"
  return (
    <div className="flex items-center">
      <button
        type="button"
        onClick={() => setCalendar(true)}
        aria-haspopup="dialog"
        aria-label={`${weekName(week)}, ${dayMonth(from)} – ${dayMonth(to)}. Välj en annan vecka`}
        className="group flex min-h-11 min-w-0 flex-1 items-center gap-2 text-left text-subhead"
      >
        <CalendarDaysIcon className="size-4 shrink-0" />
        <span className="font-semibold underline decoration-foreground/30 underline-offset-[3px] group-hover:decoration-foreground">
          {weekName(week)}
        </span>
        <span className="truncate text-muted-foreground tabular-nums">
          {dayMonth(from)} – {dayMonth(to)}
        </span>
      </button>
      <button
        type="button"
        aria-label="Veckan innan"
        disabled={!!first && week <= first}
        onClick={() => go(addWeeks(week, -1))}
        className={arrow}
      >
        <ChevronLeftIcon className="size-5" />
      </button>
      <button
        type="button"
        aria-label="Veckan efter"
        disabled={week >= thisWeek()}
        onClick={() => go(addWeeks(week, 1))}
        className={cn(arrow, "-mr-3")}
      >
        <ChevronRightIcon className="size-5" />
      </button>
      {calendar && (
        <WeekCalendar
          weeks={all}
          week={week}
          onPick={(k) => {
            setCalendar(false)
            go(k)
          }}
          onClose={() => setCalendar(false)}
        />
      )}
    </div>
  )
}

/**
 * The weeks around this one, each bar how much was decided (dark: put to a
 * vote), so a quiet week is visible before you step into it.
 */
function WeekStrip({ week, nav }: { week: WeekKey; nav: Nav }) {
  const all = [...(useWeeks().data ?? [])].reverse() // oldest first
  const at = all.findIndex((w) => w.week === week)
  // The strip follows the week: up to three after it, the rest before.
  const end = at < 0 ? all.length : Math.min(all.length, at + 4)
  const strip = all.slice(Math.max(0, end - STRIP), end)
  if (!strip.length) return null
  const max = Math.max(1, ...strip.map((w) => w.decided))
  return (
    <div
      className="mt-3 flex h-16 items-end gap-1"
      role="group"
      aria-label="Veckorna runt den här"
    >
      {strip.map((w) => (
        <WeekBar
          key={w.week}
          w={w}
          max={max}
          on={w.week === week}
          onPick={() => toWeek(nav, w.week)}
          label
        />
      ))}
    </div>
  )
}

/** The nearest week before this one with a vote, once the weeks are here. */
function useVotesBefore(week: WeekKey) {
  return useWeeks().data?.find((w) => w.week < week && w.contested > 0)
}

/** One week as a bar: its height what was decided, dark what was voted on. */
function WeekBar({
  w,
  max,
  on,
  onPick,
  label = false,
}: {
  w: WeekInfo
  max: number
  on: boolean
  onPick: () => void
  /** Its number under it: the calendar's cells. */
  label?: boolean
}) {
  return (
    <button
      type="button"
      onClick={onPick}
      aria-pressed={on}
      aria-label={`Vecka ${weekNumber(w.week)} ${yearOf(w.week)}: ${w.decided} beslut, ${w.contested} gick till omröstning`}
      title={`v ${weekNumber(w.week)} · ${w.decided} beslut, ${w.contested} till omröstning`}
      data-week={w.week}
      className="group flex h-full min-w-0 flex-1 flex-col justify-end"
    >
      <span
        className={cn(
          "flex w-full flex-col justify-end overflow-hidden rounded-[2px] transition-[height,background-color] duration-300 ease-out",
          on
            ? "bg-foreground/30"
            : "bg-foreground/12 group-hover:bg-foreground/20"
        )}
        style={{ height: `${w.decided ? 12 + (88 * w.decided) / max : 6}%` }}
      >
        {w.contested > 0 && (
          <span
            className={cn(
              "block w-full",
              on ? "bg-foreground" : "bg-foreground/60"
            )}
            style={{
              height: `${(100 * w.contested) / Math.max(1, w.decided)}%`,
            }}
          />
        )}
      </span>
      <span
        className={cn(
          "mt-0.5 h-0.5 w-full transition-colors",
          on ? "bg-foreground" : "bg-transparent"
        )}
      />
      {label && (
        <span
          className={cn(
            "text-center text-[10px] leading-3 tabular-nums",
            on ? "font-semibold text-foreground" : "text-muted-foreground"
          )}
        >
          {weekNumber(w.week)}
        </span>
      )}
    </button>
  )
}

const MONTHS = [
  "januari",
  "februari",
  "mars",
  "april",
  "maj",
  "juni",
  "juli",
  "augusti",
  "september",
  "oktober",
  "november",
  "december",
]

/**
 * Every week since 2022, by riksmöte (September to August) and month, each
 * a bar as in the strip: the budget's November and the spring's votes stand
 * out, and any week is two taps away. A week belongs to the month of its
 * Thursday, as the calendar counts it.
 */
function WeekCalendar({
  weeks,
  week,
  onPick,
  onClose,
}: {
  weeks: WeekInfo[]
  week: WeekKey
  onPick: (k: WeekKey) => void
  onClose: () => void
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current
    if (!d) return
    d.showModal()
    d.querySelector<HTMLElement>(`[data-week="${week}"]`)?.scrollIntoView({
      block: "center",
    })
    d.querySelector<HTMLElement>(`[data-week="${week}"]`)?.focus()
  }, [week])
  const max = Math.max(1, ...weeks.map((w) => w.decided))
  // riksmöte → month → weeks, newest riksmöte first.
  const byRm = new Map<string, Map<string, WeekInfo[]>>()
  for (const w of weeks) {
    const thursday = new Date(
      Date.parse(`${w.from}T00:00:00Z`) + 3 * 86_400_000
    )
    const y = thursday.getUTCFullYear()
    const m = thursday.getUTCMonth()
    const rm =
      m >= 8
        ? `${y}/${String(y + 1).slice(2)}`
        : `${y - 1}/${String(y).slice(2)}`
    const month = `${y}-${String(m + 1).padStart(2, "0")}`
    const months = byRm.get(rm) ?? new Map<string, WeekInfo[]>()
    months.set(month, [...(months.get(month) ?? []), w])
    byRm.set(rm, months)
  }
  const rms = [...byRm].reverse()
  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => e.target === ref.current && onClose()}
      aria-label="Välj vecka"
      className="m-0 mt-auto max-h-[85svh] w-full max-w-none overflow-hidden rounded-t-2xl bg-background p-0 text-foreground shadow-xl backdrop:bg-black/30 open:flex open:flex-col motion-safe:open:animate-in motion-safe:open:duration-300 motion-safe:open:fade-in-0 motion-safe:open:slide-in-from-bottom-8 sm:m-auto sm:max-h-[80svh] sm:max-w-[520px] sm:rounded-2xl"
    >
      <div className="flex items-center justify-between border-b border-foreground px-5 pt-4 pb-2">
        <div>
          <p className="text-caption font-semibold tracking-[0.08em] uppercase">
            Välj vecka
          </p>
          <p className="text-caption2 text-muted-foreground">
            Stapel: beslut. Mörkt: gick till omröstning.
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Stäng"
          className="grid size-9 place-items-center rounded-full hover:bg-foreground/5"
        >
          <XIcon className="size-4" />
        </button>
      </div>
      <div className="overflow-y-auto px-5 pb-8">
        {rms.map(([rm, months]) => (
          <section key={rm} className="mt-5">
            <h3 className="font-heading text-headline font-semibold">
              Riksmötet {rm}
            </h3>
            <ul className="mt-1">
              {[...months].map(([month, ws]) => (
                <li
                  key={month}
                  className="flex items-end gap-3 border-b border-hairline py-1.5 last:border-0"
                >
                  <span className="w-20 shrink-0 pb-3 text-footnote text-muted-foreground first-letter:uppercase">
                    {MONTHS[Number(month.slice(5)) - 1]}
                  </span>
                  <span className="flex h-12 flex-1 items-end gap-1.5">
                    {ws.map((w) => (
                      <WeekBar
                        key={w.week}
                        w={w}
                        max={max}
                        on={w.week === week}
                        onPick={() => onPick(w.week)}
                        label
                      />
                    ))}
                    {/* Months are four or five weeks: keep bars one width. */}
                    {Array.from({ length: 5 - ws.length }, (_, i) => (
                      <span key={i} className="flex-1" />
                    ))}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </dialog>
  )
}

/**
 * The end of a week leads on: to the nearest week before it that had votes,
 * saying how many quiet weeks it skips, so reading back is never a hunt.
 */
function EarlierWeek({ week, nav }: { week: WeekKey; nav: Nav }) {
  const weeks = useWeeks()
  const before = (weeks.data ?? []).filter((w) => w.week < week)
  const target = before.find((w) => w.contested > 0)
  if (!target) return null
  const skipped = before.indexOf(target)
  return (
    <Go
      href={hrefOf({ kind: "hem", week: target.week })}
      onOpen={() => nav.push({ kind: "hem", week: target.week })}
      className="group mt-3 flex items-center gap-3 border-t border-hairline py-3 text-left"
    >
      <ChevronLeftIcon className="size-5 shrink-0 transition-transform group-hover:-translate-x-0.5" />
      <span className="min-w-0 flex-1">
        <span className="block text-subhead font-semibold underline decoration-foreground/30 underline-offset-[3px] group-hover:decoration-foreground">
          {weekName(target.week)} · {dayMonth(target.from)} –{" "}
          {dayMonth(target.to)}
        </span>
        <span className="block text-footnote text-muted-foreground">
          {target.contested} av {target.decided} beslut gick till omröstning
          {skipped > 0 &&
            `. Hoppar över ${skipped} ${skipped === 1 ? "vecka" : "veckor"} utan omröstningar`}
          .
        </span>
      </span>
    </Go>
  )
}

/* =====================================================================
 * Sök: Hem suggests the week; a reader may want something else.
 * ===================================================================== */

type Hit = {
  id: string
  kind: string
  title: string
  date: string | null
  done: string | null
  from: string | null
  snippet?: string
}
const KIND: Record<string, string> = {
  bet: "Beslut",
  prop: "Regeringens förslag",
  mot: "Motion",
  ip: "Interpellation",
  fr: "Skriftlig fråga",
}
/** Kinds that lead to a decision in the app; questions live at Riksdagen. */
const DECIDES = new Set(["bet", "prop", "mot"])
const when = (h: Hit) =>
  h.done
    ? ` · ${h.kind === "bet" ? "beslutat" : DECIDES.has(h.kind) ? "behandlad" : "besvarad"} ${dated(h.done)}`
    : h.date
      ? ` · ${dated(h.date)}`
      : ""

/** "En förändrad «abort»lag" → the match in bold. */
const Snippet = ({ text }: { text: string }) => (
  <>
    {text.split(/(«[^»]*»)/).map((part, i) =>
      part.startsWith("«") ? (
        <b key={i} className="font-semibold text-foreground">
          {part.slice(1, -1)}
        </b>
      ) : (
        part
      )
    )}
  </>
)

/** Search hits a page at a time. */
const PAGE = 40

function Sok({ q0, nav }: { q0: string; nav: Nav }) {
  const [q, setQ] = useState(q0)
  const [term, setTerm] = useState(q0.trim())
  useEffect(() => {
    const t = setTimeout(() => setTerm(q.trim()), 250)
    return () => clearTimeout(t)
  }, [q])
  // The term in the address: back from a hit, or a shared link, searches again.
  useEffect(() => {
    if (term !== q0.trim()) (nav.replace ?? nav.push)({ kind: "sok", q: term })
  }, [term, q0, nav])
  // Decisions first: the question is "what happened to …", a decision
  // answers it. A page at a time; asking one more than it shows says if
  // there is more.
  const hits = useInfiniteQuery({
    queryKey: ["flow", "search", term],
    queryFn: ({ pageParam }) =>
      get(
        `/search?q=${encodeURIComponent(term)}&beslut=forst&offset=${pageParam}&limit=${PAGE + 1}`,
        (x) => x as Hit[]
      ),
    initialPageParam: 0,
    getNextPageParam: (last, pages) =>
      last.length > PAGE ? pages.length * PAGE : undefined,
    enabled: term.length >= 3,
    placeholderData: (prev) => prev,
  })
  const list = (hits.data?.pages ?? []).flatMap((p) => p.slice(0, PAGE))
  return (
    <div className="pb-2">
      <LayerHeader
        question="Sök bland beslut, förslag och motioner"
        title="Vad letar du efter?"
      >
        <label className="mt-4 flex items-center gap-2 border-b-2 border-foreground pb-1">
          <SearchIcon className="size-4 shrink-0 text-muted-foreground" />
          <input
            autoFocus
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="abort, a-kassa, vargjakt …"
            className="min-h-11 w-full bg-transparent text-reading outline-none placeholder:text-muted-foreground"
          />
        </label>
      </LayerHeader>
      {term.length < 3 ? (
        <>
          <div className="mx-5 mt-6 flex flex-wrap gap-2 text-subhead">
            {["abort", "a-kassa", "bostadsrätt", "snatteri", "filmpolitik"].map(
              (t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setQ(t)}
                  className="min-h-9 rounded-sm border border-border px-2.5 hover:border-foreground"
                >
                  {t}
                </button>
              )
            )}
          </div>
          <Section title="Hellre fråga med egna ord?">
            <OpenItem
              href="/ai"
              onOpen={() => nav.push({ kind: "ai" })}
              action="Så kopplar du Claude eller ChatGPT"
            >
              <p className="text-subhead text-muted-foreground">
                Din AI-app kan söka här åt dig och länka till källan.
              </p>
            </OpenItem>
          </Section>
        </>
      ) : hits.isError ? (
        <Oops error={hits.error} />
      ) : (
        <Section
          title={
            hits.isPending
              ? "Söker …"
              : `${list.length}${hits.hasNextPage ? "+" : ""} träffar`
          }
          note={list.some((h) => h.kind === "bet") ? "Beslut först" : undefined}
        >
          {!hits.isPending && list.length === 0 && (
            <p className="py-4 text-subhead text-muted-foreground">
              Inget hittades. Prova ett annat ord.
            </p>
          )}
          <OpenList>
            {list.map((h) => {
              const body = (
                <span className="block">
                  <span className="text-caption tracking-wide text-muted-foreground uppercase">
                    {KIND[h.kind] ?? h.kind}
                    {when(h)}
                  </span>
                  <span className="mt-0.5 block font-heading text-headline">
                    {h.title}
                  </span>
                  {h.snippet && h.snippet.replace(/[«»]/g, "") !== h.title && (
                    <span className="mt-0.5 line-clamp-2 block text-footnote text-muted-foreground">
                      <Snippet text={h.snippet} />
                    </span>
                  )}
                </span>
              )
              return DECIDES.has(h.kind) ? (
                <OpenRow
                  key={h.id}
                  href={hrefOf({ kind: "arende", id: h.id })}
                  onOpen={() => nav.push({ kind: "arende", id: h.id })}
                >
                  {body}
                </OpenRow>
              ) : (
                <div
                  key={h.id}
                  className="border-b border-hairline last:border-0"
                >
                  <a
                    href={`https://www.riksdagen.se/sv/dokument-och-lagar/dokument/_${h.id}/`}
                    target="_blank"
                    rel="noreferrer"
                    className="flex min-h-11 items-center justify-between gap-3 py-3"
                  >
                    {body}
                    <ArrowUpRightIcon className="size-4 shrink-0" />
                  </a>
                </div>
              )
            })}
          </OpenList>
          {hits.hasNextPage && (
            <ShowMore
              shown={list.length}
              pending={hits.isFetchingNextPage}
              onMore={() => void hits.fetchNextPage()}
            />
          )}
        </Section>
      )}
    </div>
  )
}

/* =====================================================================
 * Dela: a link that opens the same decision, with one line saying why.
 * ===================================================================== */

export function Share({
  s,
}: {
  s: Extract<Screen, { kind: "arende" | "omrostning" }>
}) {
  const qc = useQueryClient()
  const [copied, setCopied] = useState(false)
  const share = async () => {
    const m = qc.getQueryData<Matter>(["flow", "case", s.id])
    const punkt = s.kind === "omrostning" ? s.punkt : undefined
    const decided = m && !isAhead(m) ? m : undefined
    const v = decided && voteCard(decided, punkt)
    // The link opens the vote itself.
    const at = v ? `/punkt/${encodeURIComponent(v.punkt)}` : ""
    const url = `${location.origin}/arende/${encodeURIComponent(s.id)}${at}`
    const title = decided?.headline ?? m?.title ?? "Ett beslut i riksdagen"
    const text = v
      ? `${v.won.votes}–${v.lost.votes}. Vad hade du röstat?`
      : decided
        ? shareLine(decided, punkt).text
        : m && isAhead(m)
          ? aheadLine(m, today())
          : title
    if (navigator.share) {
      try {
        await navigator.share({ title, text, url })
        return
      } catch {
        // cancelled, or not allowed here: fall through to copying
      }
    }
    await navigator.clipboard?.writeText(`${title}\n${text}\n${url}`)
    setCopied(true)
    setTimeout(() => setCopied(false), 1800)
  }
  return (
    <BarAction
      icon={copied ? <CheckIcon /> : <ShareIcon />}
      label={copied ? "Kopierad" : "Dela"}
      onClick={share}
    />
  )
}

/* =====================================================================
 * Hur knappt: votes recorded wrong and empty seats, when they could have mattered.
 * ===================================================================== */

const VERB = {
  Ja: "rösta ja",
  Nej: "rösta nej",
  Avstår: "avstå",
  Frånvarande: "inte delta",
}
const COUNTED = {
  Ja: "ja",
  Nej: "nej",
  Avstår: "avstående",
  Frånvarande: "frånvarande",
}

/**
 * What a partial grant actually decided: the committee's own words, since
 * the quote above is the motion's and asked for more.
 */
function PartialNote({ d }: { d: Asked }) {
  if (!d.partial || !d.got) return null
  const about = d.point.proposal.match(
    /utskottet anför om (.+?) och tillkännager/
  )?.[1]
  return (
    <p className="mt-2 text-footnote text-muted-foreground">
      {about
        ? `Riksdagen gick med på en del: en uppmaning till regeringen om ${about}, med utskottets ord och inte motionens.`
        : `Riksdagen gick med på en del, med utskottets ord: ${decisionText(d.point)}`}
    </p>
  )
}

/**
 * Close-call lines, written like the score above them: the asking side's
 * votes first ("147–149 … hade det blivit 173–175"), so a loss never reads
 * as a win. Ja is the committee's side.
 */
function CloseCall({
  p,
  side,
  names = false,
}: {
  p: CasePoint
  side: "Ja" | "Nej"
  names?: boolean
}) {
  const score = (t: { Ja: number; Nej: number }) =>
    side === "Ja" ? `${t.Ja}–${t.Nej}` : `${t.Nej}–${t.Ja}`
  const k = closeCall(p)
  if (k.margin > 12 && k.asMeant !== "other" && k.asMeant !== "tie") return null
  const lines: ReactNode[] = []
  if (k.wrong.length && k.meant) {
    const who =
      k.wrong.length === 1
        ? "En ledamot anmälde att rösten blev fel."
        : `${k.wrong.length} ledamöter anmälde att deras röst blev fel.`
    const then = `${who} Hade alla räknats som de tänkt hade det blivit ${score(k.meant)}`
    lines.push(
      k.asMeant === "other" ? (
        <b key="w" className="font-semibold">
          {then}, och det andra förslaget hade vunnit.
        </b>
      ) : k.asMeant === "tie" ? (
        <b key="w" className="font-semibold">
          {then}: lika, och då röstar kammaren om.
        </b>
      ) : (
        <span key="w">
          {then}
          {k.asMeant === "same" && ": samma utfall"}.
        </span>
      )
    )
  }
  if (k.awayCouldChange) {
    const f = k.full
    const jaWon = (p.totals.Ja ?? 0) > (p.totals.Nej ?? 0)
    const flips = f && (jaWon ? f.Nej > f.Ja : f.Ja > f.Nej)
    lines.push(
      <span key="a">
        {k.away} ledamöter var inte där.{" "}
        {!f
          ? "De hade kunnat vända det."
          : flips
            ? `Med alla på plats, röstande med sitt parti, hade det andra förslaget vunnit, ${score(f)}.`
            : `Med alla på plats, röstande med sitt parti, hade det stått ${score(f)}, och ${f.swing} till kunde ha gått åt båda håll: för jämnt för att säga.`}
      </span>
    )
  } else if (k.away > k.margin && k.full)
    lines.push(
      <span key="a" className="text-muted-foreground">
        {k.away} ledamöter var inte där, men{" "}
        {k.paired
          ? "lika många från båda sidor"
          : "inte så att det spelade roll"}{" "}
        (kvittning): med alla på plats hade det blivit {score(k.full)}, samma
        utfall.
      </span>
    )
  if (names)
    for (const w of k.wrong)
      lines.push(
        <span key={`${w.name} ${w.party}`} className="text-muted-foreground">
          {w.name} ({w.party}) ville {VERB[w.meant]} men räknades som{" "}
          {COUNTED[w.counted]}.
        </span>
      )
  if (!lines.length) return null
  return <p className="mt-2 flex flex-col gap-1 text-footnote">{lines}</p>
}

/* ---------- Experiment: Bevaka, a vote you want to hear about ---------- */

const FOLLOW_KEY = "riksapp.bevakar"
const followed = (): string[] => {
  try {
    return JSON.parse(localStorage.getItem(FOLLOW_KEY) ?? "[]") as string[]
  } catch {
    return []
  }
}

/** A toggle, saved on this device only: no account, nothing sent anywhere. */
function Follow({ id }: { id: string }) {
  const [on, setOn] = useState(() => followed().includes(id))
  const toggle = () => {
    const next = on ? followed().filter((x) => x !== id) : [...followed(), id]
    localStorage.setItem(FOLLOW_KEY, JSON.stringify(next))
    setOn(!on)
  }
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={toggle}
      className={cn(
        "inline-flex min-h-11 shrink-0 items-center gap-1 text-footnote font-medium",
        on ? "text-foreground" : "text-muted-foreground"
      )}
    >
      {on ? (
        <BellRingIcon className="size-4" />
      ) : (
        <BellIcon className="size-4" />
      )}
      {on ? "Bevakar" : "Bevaka"}
    </button>
  )
}

/** What you followed that has now been decided: the first thing on Hem. */
function FollowedNews({
  decided,
  onOpen,
}: {
  decided: { id: string; title: string }[]
  onOpen: (id: string) => void
}) {
  const mine = followed()
  const hits = decided.filter((i) => mine.includes(i.id))
  if (!hits.length) return null
  return (
    <div className="mt-2 border-l-4 border-status bg-card px-4 py-3">
      <p className="text-caption font-semibold tracking-wide uppercase">
        Du bevakade
      </p>
      {hits.map((i) => (
        <button
          key={i.id}
          type="button"
          onClick={() => onOpen(i.id)}
          className="mt-1 block text-left text-callout"
        >
          <span className="link">{i.title}</span> är beslutat. Se hur det gick →
        </button>
      ))}
    </div>
  )
}

/* =====================================================================
 * Layer 2 · Ärende: who wanted what, did they get it, who decided?
 * ===================================================================== */

function Arende({ c, nav }: { c: Case; nav: Nav }) {
  const [more, setMore] = useState(false)
  const [quietOpen, setQuietOpen] = useState(false)
  const ds = byMargin(c)
  const voted = new Set(ds.map((d) => d.point.punkt))
  const quiet = c.points.filter((p) => !voted.has(p.punkt))
  return (
    <div className="pb-2">
      <LayerHeader
        question={`${c.decided ? `Beslutat ${formatDate(c.decided)}` : "Inte beslutat än"} · ${c.committee}`}
        title={c.headline ?? c.title}
      >
        <p className="mt-3 text-reading font-semibold">{caseAnswer(c)}</p>
        <Changes c={c} />
        {c.summary.length > 0 && (
          <Fold
            label={more ? "Visa mindre" : "Hela beslutet i korthet"}
            open={more}
            onToggle={() => setMore(!more)}
          />
        )}
        {more && (
          <Unfold className="flex flex-col gap-2 text-callout text-muted-foreground">
            {c.summary.map((p) => (
              <p key={p}>{p}</p>
            ))}
          </Unfold>
        )}
        {c.steps && (
          <div className="mt-2 -mb-2">
            <Follow id={c.id} />
          </div>
        )}
      </LayerHeader>

      {c.steps && <Steps steps={c.steps} />}

      {ds.length > 0 && (
        <Section
          title={
            ds.length === 1
              ? "Det här röstade de om"
              : `De röstade om ${ds.length} saker`
          }
          note={ds.length > 1 ? "Jämnast först" : undefined}
        >
          {ds.map((d) => (
            <DemandItem
              key={d.point.punkt}
              c={c}
              d={d}
              onParty={partyFrom(nav, c)}
              onOpen={() =>
                nav.push({ kind: "omrostning", id: c.id, punkt: d.point.punkt })
              }
            />
          ))}
        </Section>
      )}

      {quiet.length > 0 && (
        <Section title="Alla var överens">
          <Fold
            label={`${quiet.length} ${quiet.length === 1 ? "punkt" : "punkter"} till, utan omröstning`}
            open={quietOpen}
            onToggle={() => setQuietOpen(!quietOpen)}
          />
          {quietOpen && (
            <Unfold>
              <ul className="text-subhead">
                {quiet.map((p) => (
                  <li
                    key={p.punkt}
                    className="border-b border-hairline py-2 last:border-0"
                  >
                    {p.title}
                  </li>
                ))}
              </ul>
            </Unfold>
          )}
        </Section>
      )}

      <Section title="Källor">
        <OpenItem
          href={hrefOf({ kind: "kallor", id: c.id })}
          onOpen={() => nav.push({ kind: "kallor", id: c.id })}
          action="Läs dokumenten hos Riksdagen"
        >
          <p className="text-subhead text-muted-foreground">
            Allt ovan bygger på {c.propositions.length ? "propositionen, " : ""}
            {c.motionCount} motioner, betänkandet och debatten.
          </p>
        </OpenItem>
      </Section>
      <Related id={c.id} nav={nav} />
    </div>
  )
}

/** More on the subject, so a reader who came from a search has a next step. */
function Related({ id, nav }: { id: string; nav: Nav }) {
  const related = useQuery(relatedQueryOf(id))
  if (!related.data?.length) return null
  return (
    <Section title="Fler beslut på samma område">
      <OpenList>
        {related.data.map((r) => (
          <OpenRow
            key={r.id}
            href={hrefOf({ kind: "arende", id: r.id })}
            onOpen={() => nav.push({ kind: "arende", id: r.id })}
          >
            <span className="block text-subhead">{r.title}</span>
            <span className="block text-caption text-muted-foreground">
              {dated(r.done)}
            </span>
          </OpenRow>
        ))}
      </OpenList>
    </Section>
  )
}

function DemandItem({
  c,
  d,
  onOpen,
  onParty,
}: {
  c: Case
  d: Asked
  onOpen: () => void
  onParty: (parti: string) => void
}) {
  const why = c.why.filter((w) => w.punkt === d.point.punkt)[0]
  const broke = saidVsDid(d)[0]
  return (
    <OpenItem
      href={hrefOf({ kind: "omrostning", id: c.id, punkt: d.point.punkt })}
      onOpen={onOpen}
      action="Hur röstade varje parti och ledamot"
    >
      <h3 className="font-heading text-title3 font-semibold">
        {d.point.title}
      </h3>
      <p className="mt-2 flex flex-wrap items-center gap-1.5 text-footnote text-muted-foreground">
        <Askers d={d} /> {d.government ? "och utskottet föreslog:" : "ville:"}
      </p>
      <Quote className="mt-1.5 line-clamp-4">{d.text}</Quote>
      <p className="mt-1 text-caption text-muted-foreground">
        {d.government
          ? "Ur utskottets förslag, ordagrant"
          : d.fromMotion
            ? quotedFrom(d)
            : "Ur reservationens motivering"}
      </p>
      <div className="mt-3">
        <Verdict d={d} />
      </div>
      <PartialNote d={d} />
      <CloseCall p={d.point} side={d.side} />
      <div className="mt-2">
        <Sides {...sides(d)} onParty={onParty} />
      </div>
      {(why || broke) && (
        <p className="mt-3 text-subhead">{why?.text ?? broke}</p>
      )}
    </OpenItem>
  )
}

/* =====================================================================
 * Layer 3 · Omröstning: the proof. How did everyone vote?
 * ===================================================================== */

function Omrostning({ c, punkt, nav }: { c: Case; punkt: string; nav: Nav }) {
  const [membersOpen, setMembersOpen] = useState(false)
  const d = asked(c).find((x) => x.point.punkt === punkt)
  if (!d) return <Oops error={new Error("Ingen omröstning på den punkten.")} />
  const p = d.point
  const res = c.report.reservations.find(
    (r) => r.nr === p.against?.nr && r.punkt === p.punkt
  )
  const committee = committeeLine(p.proposal)
  const counter = res?.quote ? `”${res.quote}”` : "Avslå förslaget."
  const utskott = utskottOf(c.bet)
  const why = c.why.filter((w) => w.punkt === punkt)
  const broke = saidVsDid(d)
  const where = committeeName(utskott ?? "").toLowerCase()
  const rounds = roundsOf(c, p)
  const fell = fellFirst(c, p)
  return (
    <div className="pb-2">
      <LayerHeader question="Hur röstade alla?" title={p.title}>
        <div className="mt-2">
          <Verdict d={d} />
        </div>
        <PartialNote d={d} />
        <CloseCall p={p} side={d.side} names />
      </LayerHeader>

      {rounds.length > 0 && (
        <Section
          title="Först röstade kammaren mellan motförslagen"
          note={rounds.length > 1 ? `${rounds.length} omgångar` : undefined}
        >
          <div className="flex flex-col gap-3 pt-1">
            {rounds.map((r, i) => (
              <ul key={i} className="text-subhead">
                {r.options.map((o) => (
                  <li
                    key={o.label}
                    className="flex min-h-9 items-center gap-2 border-b border-hairline"
                  >
                    <span className="inline-flex gap-1">
                      {o.parties.map((x) => (
                        <PartyChip key={x} code={x} />
                      ))}
                    </span>
                    <span className="flex-1 text-muted-foreground">
                      {o.label.replace(/^res\./, "Reservation")}
                    </span>
                    <span
                      className={cn(
                        "tabular-nums",
                        o.label === r.winner && "font-semibold"
                      )}
                    >
                      {o.votes}
                    </span>
                  </li>
                ))}
                <li className="pt-1 text-caption text-muted-foreground">
                  {r.abstained} lade ned. Bara{" "}
                  {r.winner?.replace(/^res\./, "reservation") ?? "vinnaren"}{" "}
                  gick vidare till sista omröstningen.
                </li>
              </ul>
            ))}
          </div>
        </Section>
      )}

      <Section
        title={
          rounds.length
            ? "Sedan stod två förslag mot varandra"
            : "Två förslag stod mot varandra"
        }
      >
        <div className="flex flex-col gap-4 pt-2">
          <Side
            title="Förslaget"
            parties={partiesVoting(p, "Ja")}
            text={committee}
            won={p.winner === "utskottet"}
          />
          <Side
            title="Motförslaget"
            parties={partiesVoting(p, "Nej")}
            text={counter}
            won={p.winner !== "utskottet"}
          />
        </div>
      </Section>

      <Section title="Kammaren" note="349 platser">
        <div className="flex justify-center pt-2">
          <Hemicycle point={p} size={320} />
        </div>
      </Section>

      {(why.length > 0 || broke.length > 0) && (
        <Section title="Därför blev det så">
          <div className="flex flex-col gap-2 pt-1 text-callout">
            {why.map((w) => (
              <p key={w.text}>{w.text}</p>
            ))}
            {broke.map((t) => (
              <p key={t}>{t}</p>
            ))}
          </div>
          {why
            .filter((w) => w.pair)
            .map((w) => (
              <OpenRow
                key={w.text}
                onOpen={() =>
                  nav.push({
                    kind: "parti",
                    parti: w.pair![0],
                    utskott,
                    med: w.pair![1],
                    from: c.id,
                  })
                }
              >
                <span className="text-subhead font-medium">
                  Hur ofta röstar {w.pair![0]} som {w.pair![1]}?
                </span>
              </OpenRow>
            ))}
        </Section>
      )}

      <Section title="Partierna" note="Tryck på ett parti">
        <ul>
          {[...p.byParty]
            .filter((b) => b.party !== "-")
            .sort(
              (a, b) =>
                PARTY_ORDER.indexOf(a.party) - PARTY_ORDER.indexOf(b.party)
            )
            .map((b) => {
              const line = partyLine(b)
              return (
                <li
                  key={b.party}
                  className="flex min-h-11 items-center gap-2 border-b border-hairline text-subhead last:border-0"
                >
                  <button
                    type="button"
                    title={`Vilka röstar ${b.party} med i ${where}?`}
                    onClick={() =>
                      nav.push({
                        kind: "parti",
                        parti: b.party,
                        utskott,
                        from: c.id,
                      })
                    }
                    className="rounded-sm transition duration-fast hover:ring-1 hover:ring-foreground/40"
                  >
                    <PartyChip code={b.party} />
                  </button>
                  <span className="flex-1">
                    {line === "Ja"
                      ? "för förslaget"
                      : line === "Nej"
                        ? "för motförslaget"
                        : line === "Avstår"
                          ? fell.has(b.party)
                            ? `lade ned: ${fell.get(b.party)!.replace(/^res\./, "egen reservation")} föll i första omgången`
                            : "lade ned"
                          : "—"}
                  </span>
                  <span className="text-caption text-muted-foreground tabular-nums">
                    {b.Frånvarande > 0 ? `${b.Frånvarande} borta` : "alla där"}
                  </span>
                </li>
              )
            })}
        </ul>
      </Section>

      {p.voteId && (
        <Section title="Ledamöterna">
          <Fold
            label="Hur var och en av de 349 röstade"
            open={membersOpen}
            onToggle={() => setMembersOpen(!membersOpen)}
          />
          {membersOpen && (
            <Unfold>
              <VoteMembers voteId={p.voteId} notes={p.notes} />
            </Unfold>
          )}
        </Section>
      )}
    </div>
  )
}

/**
 * What the committee's side stood for, in one line: its own words when it
 * says something, else what it did with the bill and the motions.
 */
function committeeLine(proposal: string): string {
  const { prose, yes, no, government } = parseProposal(proposal)
  if (prose[0]) return lead(prose[0])[0] ?? prose[0]
  if (government) return "Ja till regeringens förslag."
  const who = (refs: typeof no) =>
    andList(seated(refs.flatMap((r) => r.parties)))
  if (yes.length) return `Ja, delvis, till motioner från ${who(yes)}.`
  if (no.length) return `Nej till motionerna från ${who(no)}.`
  return lead(proposal)[0] ?? proposal
}

/** One side of the vote. The winner gets the heavier rule. */
function Side({
  title,
  parties,
  text,
  won,
}: {
  title: string
  parties: string[]
  text: string
  won: boolean
}) {
  return (
    <div>
      <p className="flex flex-wrap items-center gap-1.5 text-footnote font-semibold">
        {title}
        {parties.map((x) => (
          <PartyChip key={x} code={x} size="sm" />
        ))}
        {won && (
          <span className="ml-auto text-caption font-semibold tracking-[0.08em] text-vote-ja uppercase">
            Vann
          </span>
        )}
      </p>
      <Quote className={cn("mt-1.5", !won && "text-muted-foreground")}>
        {text}
      </Quote>
    </div>
  )
}

/* =====================================================================
 * Layer 4 · Parti: who does this party vote with? Never a tab.
 * ===================================================================== */

type Partner = V1Party["partners"][number]
type PairVote = Partner["recent"][number]

/**
 * Two parties' votes, the proof behind their share: first the latest times
 * they agreed and did not, then, on Visa fler, every vote, newest first.
 */
function PairVotes({
  parti,
  p,
  utskott,
  nav,
}: {
  parti: string
  p: Partner
  utskott: string | null
  nav: Nav
}) {
  const STEP = 20
  const [more, setMore] = useState(false)
  const all = useInfiniteQuery({
    queryKey: ["flow", "pair", parti, p.party, utskott],
    queryFn: ({ pageParam }) =>
      get(
        `/v1/party/${encodeURIComponent(parti)}/med/${encodeURIComponent(p.party)}?offset=${pageParam}&limit=${STEP}${utskott ? `&utskott=${utskott}` : ""}`,
        (x) => x as { total: number; items: PairVote[] }
      ),
    initialPageParam: 0,
    getNextPageParam: (last, pages) => {
      const n = pages.reduce((k, pg) => k + pg.items.length, 0)
      return n < last.total ? n : undefined
    },
    enabled: more,
  })
  const paged = all.data?.pages.flatMap((pg) => pg.items)
  const list = more && paged ? paged : p.recent
  return (
    <>
      <p className="text-footnote text-muted-foreground">
        Lika i {p.same} av {p.votes}.{" "}
        {more && paged ? "Alla, senaste först:" : "De senaste:"}
      </p>
      {list.map((v) => (
        <OpenRow
          key={v.dokId + v.punkt}
          onOpen={() => nav.push({ kind: "arende", id: v.dokId })}
        >
          <span className="flex items-baseline gap-2">
            <span
              className={cn(
                "w-10 shrink-0 text-caption font-semibold",
                !v.same && "text-muted-foreground"
              )}
            >
              {v.same ? "Lika" : "Olika"}
            </span>
            <span className="min-w-0 flex-1 truncate text-subhead">
              {v.title ?? v.beteckning}
            </span>
            {v.date && (
              <span className="shrink-0 text-caption text-muted-foreground">
                {dated(v.date)}
              </span>
            )}
          </span>
        </OpenRow>
      ))}
      {list.length < p.votes && (
        <ShowMore
          shown={list.length}
          total={p.votes}
          pending={all.isFetching}
          onMore={() =>
            more && paged ? void all.fetchNextPage() : setMore(true)
          }
        />
      )}
    </>
  )
}

function Parti({
  s,
  nav,
}: {
  s: Extract<Screen, { kind: "parti" }>
  nav: Nav
}) {
  const q = useQuery({
    queryKey: ["flow", "party", s.parti, s.utskott],
    queryFn: () =>
      get(
        `/v1/party/${encodeURIComponent(s.parti)}${s.utskott ? `?utskott=${s.utskott}` : ""}`,
        (x) => V1Party.parse(x)
      ),
  })
  const [open, setOpen] = useState<string | null>(s.med ?? null)
  const where = s.utskott
    ? committeeName(s.utskott).toLowerCase()
    : "alla utskott"
  if (q.isPending) return <Wait />
  if (q.isError) return <Oops error={q.error} />
  const order = (p: string) => (p === s.med ? -1 : PARTY_ORDER.indexOf(p))
  const partners = [...q.data.partners].sort(
    (a, b) => order(a.party) - order(b.party)
  )
  return (
    <div className="pb-2">
      <LayerHeader
        question={`Vilka röstar ${s.parti} med?`}
        title={party(s.parti).name}
      >
        <p className="mt-2 text-callout text-muted-foreground">
          I {where}, när partierna inte var överens: hur ofta {s.parti} röstade
          som vart och ett av de andra.
        </p>
      </LayerHeader>
      <Section title="Röstade lika" note="Andel av omstridda omröstningar">
        {partners.map((p) => {
          const pct = Math.round((100 * p.same) / p.votes)
          const isOpen = open === p.party
          return (
            <div
              key={p.party}
              className="border-b border-hairline last:border-0"
            >
              <button
                type="button"
                onClick={() => setOpen(isOpen ? null : p.party)}
                aria-expanded={isOpen}
                className="flex min-h-12 w-full items-center gap-3 py-2 text-left"
              >
                <span className="w-12 shrink-0">
                  <PartyChip code={p.party} />
                </span>
                <span className="block h-1 flex-1 bg-muted">
                  <span
                    className="block h-full bg-foreground"
                    style={{ width: `${pct}%` }}
                  />
                </span>
                <span className="w-10 text-right text-subhead font-semibold tabular-nums">
                  {pct} %
                </span>
                {isOpen ? (
                  <MinusIcon className="size-4" />
                ) : (
                  <PlusIcon className="size-4" />
                )}
              </button>
              {isOpen && (
                <Unfold className="pb-2">
                  <PairVotes
                    parti={s.parti}
                    p={p}
                    utskott={s.utskott}
                    nav={nav}
                  />
                </Unfold>
              )}
            </div>
          )
        })}
      </Section>
    </div>
  )
}

/* =====================================================================
 * Källor: the log, as a plain list of what happened, each to Riksdagen.
 * ===================================================================== */

function Kallor({ c }: { c: Case }) {
  const rows: { title: string; detail: string; href?: string }[] = [
    ...c.propositions.map((p) => ({
      title: `Propositionen ${p.nr}`,
      detail: `${p.title} · ${dated(p.date)}`,
      href: `https://www.riksdagen.se/sv/dokument-och-lagar/dokument/proposition/_${p.id}/`,
    })),
    ...(c.motionCount
      ? [
          {
            title: `${c.motionCount} motioner`,
            detail: `Från ${andList(c.motionParties)}`,
          },
        ]
      : []),
    {
      title: `Betänkande ${c.bet}`,
      detail: `${c.committee} · ${dated(c.report.date)}`,
      href: reportUrl(c.id),
    },
    ...(c.debate
      ? [
          {
            title: "Debatten i kammaren",
            detail: `${c.debate.messages.length} anföranden · ${dated(c.debate.date)}`,
          },
        ]
      : []),
    ...(c.decided
      ? [
          {
            title: "Beslutet",
            detail: `${c.decision ?? "Kammaren beslutade."} · ${dated(c.decided)}`,
          },
        ]
      : []),
  ]
  return (
    <div className="pb-2">
      <LayerHeader question="Var kommer det ifrån?" title="Källor">
        <p className="mt-2 text-callout text-muted-foreground">
          Allt som ledde fram till beslutet, i ordning. ↗ öppnar dokumentet hos
          Riksdagen.
        </p>
      </LayerHeader>
      <Section title="I ordning">
        <ol>
          {rows.map((r, n) => (
            <li
              key={r.title}
              className="flex gap-3 border-b border-hairline py-3 last:border-0"
            >
              <span className="w-5 shrink-0 font-heading text-headline text-muted-foreground tabular-nums">
                {n + 1}
              </span>
              {r.href ? (
                <a
                  href={r.href}
                  target="_blank"
                  rel="noreferrer"
                  className="group flex flex-1 items-start gap-2"
                >
                  <span className="flex-1">
                    <span className="block text-subhead font-semibold underline decoration-foreground/30 underline-offset-[3px] group-hover:decoration-foreground">
                      {r.title}
                    </span>
                    <span className="block text-footnote text-muted-foreground">
                      {r.detail}
                    </span>
                  </span>
                  <ArrowUpRightIcon className="mt-0.5 size-4" />
                </a>
              ) : (
                <span className="flex-1">
                  <span className="block text-subhead font-semibold">
                    {r.title}
                  </span>
                  <span className="block text-footnote text-muted-foreground">
                    {r.detail}
                  </span>
                </span>
              )}
            </li>
          ))}
        </ol>
      </Section>
    </div>
  )
}
