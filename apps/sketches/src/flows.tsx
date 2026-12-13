/**
 * Flows, not screens: one phone you can click through, on live data from the
 * app's dev server (/api is proxied to localhost:5173). The questions the
 * flows answer, in order: what was decided, who wanted what, why, can I
 * trust it. No polls, no chat: the log is a list of sources at the end.
 */
import { useState, type ReactNode } from "react"
import { useQueries, useQuery } from "@tanstack/react-query"
import {
  ArrowLeftIcon,
  ArrowUpRightIcon,
  GavelIcon,
  MinusIcon,
  PlusIcon,
} from "lucide-react"
import {
  Case,
  committeeName,
  partyLine,
  shortDay,
  utskottOf,
  V1Home,
  V1Party,
} from "@workspace/shared"
import { cn } from "@workspace/ui/lib/utils"

import {
  Fold,
  LayerBar,
  LayerBody,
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
import { VoteMembers } from "@/features/case/VoteMembers"
import {
  formatDate,
  formatShortDate,
  party,
  PARTY_ORDER,
  reportUrl,
} from "@/lib/riksdag"

import { demands, type Demand } from "./firstprinciples"
import { Hemicycle } from "./hemicycle"
import { Phone, partiesVoting } from "./kit"
import { lead, parseProposal } from "./text"

/* ---------- Data: the same endpoints the app uses ---------- */

async function get<T>(path: string, parse: (x: unknown) => T): Promise<T> {
  const res = await fetch(`/api${path}`)
  if (!res.ok)
    throw new Error(
      `${path}: ${res.status}. Kör appen (pnpm dev) så hämtas data.`
    )
  return parse(await res.json())
}
const caseQuery = (id: string) => ({
  queryKey: ["flow", "case", id],
  queryFn: () => get(`/cases/${id}`, (x) => Case.parse(x)),
  staleTime: Infinity,
})

/* ---------- Layers: the grammar is in @/components/system ---------- */

export type Screen =
  | { kind: "hem"; vecka: number }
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

const LAYER: Record<Screen["kind"], string> = {
  hem: "Hem",
  arende: "Ärende",
  omrostning: "Omröstning",
  parti: "Parti",
  kallor: "Källor",
}
const BACK: Record<Screen["kind"], string> = {
  hem: "Hem",
  arende: "Ärendet",
  omrostning: "Omröstningen",
  parti: "Partiet",
  kallor: "Källor",
}

type Nav = { push: (s: Screen) => void }

/** One phone you click through. Starts at `start`; back pops. */
export function FlowPhone({ start, label }: { start: Screen; label?: string }) {
  const [stack, setStack] = useState<Screen[]>([start])
  const [direction, setDirection] = useState<"deeper" | "back" | null>(null)
  const top = stack.at(-1)!
  const parent = stack.at(-2)
  const nav: Nav = {
    push: (s) => {
      setDirection("deeper")
      setStack([...stack, s])
    },
  }
  return (
    <Phone label={label}>
      <div className="flex h-[800px] flex-col bg-background">
        <LayerBar
          back={parent && BACK[parent.kind]}
          onBack={() => {
            setDirection("back")
            setStack(stack.slice(0, -1))
          }}
          trail={stack.map((x) => LAYER[x.kind])}
          origin={start.kind === "hem" ? "RiksApp" : "Öppnad från en länk"}
        />
        <LayerBody key={stack.length} direction={direction}>
          <ScreenView s={top} nav={nav} />
        </LayerBody>
      </div>
    </Phone>
  )
}

export function ScreenView({ s, nav }: { s: Screen; nav: Nav }) {
  if (s.kind === "hem") return <Hem vecka={s.vecka} nav={nav} />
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
  return children(q.data)
}
const Wait = () => (
  <p className="p-5 text-subhead text-muted-foreground">Hämtar …</p>
)
const Oops = ({ error }: { error: Error }) => (
  <p className="p-5 text-subhead text-vote-nej">{error.message}</p>
)

const andList = (xs: string[]) =>
  xs.length < 2
    ? (xs[0] ?? "")
    : `${xs.slice(0, -1).join(", ")} och ${xs.at(-1)}`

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
function Who({ d }: { d: Demand }) {
  return (
    <p className="text-subhead">
      {d.government ? "Regeringen" : andList(d.askers)}{" "}
      <span
        className={cn(
          "font-semibold",
          d.got ? "text-vote-ja" : "text-vote-nej"
        )}
      >
        {d.got ? "fick igenom" : "fick inte igenom"}
      </span>{" "}
      sitt förslag,{" "}
      <span className="font-semibold tabular-nums">
        {d.votesFor}–{d.votesAgainst}
      </span>
      {Math.abs(d.votesFor - d.votesAgainst) <= 5 && (
        <span className="text-muted-foreground"> (knappt)</span>
      )}
      .
    </p>
  )
}

const Verdict = ({ d }: { d: Demand }) => (
  <Outcome got={d.got} votesFor={d.votesFor} votesAgainst={d.votesAgainst} />
)

/**
 * Said vs did: a party behind a reservation that did not vote for it when
 * it was put to the chamber. Ja is the committee, so its own side is Nej.
 */
function saidVsDid(d: Demand): string[] {
  if (d.government) return []
  return d.askers.flatMap((p) => {
    const line = partyLine(
      d.point.byParty.find((b) => b.party === p) ?? { Ja: 0, Nej: 0, Avstår: 0 }
    )
    if (line === "Nej" || line === null) return []
    return [
      line === "Avstår"
        ? `${p} stod bakom förslaget men lade ned sina röster när det gällde.`
        : `${p} stod bakom förslaget men röstade emot det när det gällde.`,
    ]
  })
}

const byMargin = (c: Case) =>
  demands(c).sort(
    (a, b) =>
      Math.abs(a.votesFor - a.votesAgainst) -
      Math.abs(b.votesFor - b.votesAgainst)
  )

/** Which parties stood behind the demand, and which against it. */
function sides(d: Demand) {
  const ja = partiesVoting(d.point, "Ja")
  const nej = partiesVoting(d.point, "Nej")
  // Ja is the committee's side: the government's demand, a reservation's opponents.
  return d.government
    ? { forParties: ja, against: nej }
    : { forParties: nej, against: ja }
}

/**
 * What matters most first: a government bill before a reservation on a
 * motion, then the closest vote. A 20–267 vote on film policy is not the
 * week's story; a 155–156 vote on the abortion law is.
 */
const weight = (c: Case, d: Demand) =>
  (c.propositions.length ? 0 : 1000) + Math.abs(d.votesFor - d.votesAgainst)

/* =====================================================================
 * Layer 1 · Hem: what was decided this week? The lead, the rest, the end.
 * ===================================================================== */

function Hem({ vecka: start, nav }: { vecka: number; nav: Nav }) {
  const [vecka, setVecka] = useState(start)
  const home = useQuery({
    queryKey: ["flow", "home", vecka],
    queryFn: () => get(`/v1/home?vecka=${vecka}&s=2`, (x) => V1Home.parse(x)),
  })
  const [quietOpen, setQuietOpen] = useState(false)
  const [soonOpen, setSoonOpen] = useState(false)
  const decided = home.data?.items.filter((i) => i.decided) ?? []
  const cases = useQueries({ queries: decided.map((i) => caseQuery(i.id)) })
  if (home.isPending) return <Wait />
  if (home.isError) return <Oops error={home.error} />
  const h = home.data
  const rows = decided.map((i, n) => {
    const c = cases[n]?.data
    return { i, c, d: c ? byMargin(c)[0] : undefined }
  })
  const contested = rows
    .filter((r) => r.c && r.d)
    .sort((a, b) => weight(a.c!, a.d!) - weight(b.c!, b.d!))
  const [top, ...rest] = contested
  const quiet = rows.filter((r) => !r.d)
  const soon = h.items
    .filter((i) => i.scheduled)
    .sort((a, b) => a.scheduled!.localeCompare(b.scheduled!))
  const day = (d: string) => shortDay(d).replace(/^\S+ /, "")
  const open = (id: string) => nav.push({ kind: "arende", id })

  return (
    <div className="pb-12">
      <LayerHeader
        question={`${vecka === 0 ? "Den här veckan" : "Veckan"} · ${day(h.from)} – ${day(h.to)}`}
        title="Vad riksdagen beslutade"
      >
        <p className="mt-2 text-callout text-muted-foreground">
          {h.signal.decided} beslut. {contested.length} gick till omröstning,
          resten var alla överens om.
        </p>
      </LayerHeader>

      {top && (
        <Section title="Veckans viktigaste">
          <OpenItem
            onOpen={() => open(top.i.id)}
            action="Vem ville vad, och varför"
          >
            <h2 className="font-heading text-title2 font-semibold">
              {top.c!.headline ?? top.i.title}
            </h2>
            <p className="mt-2 text-callout">
              Striden gällde {top.d!.point.title.toLowerCase()}.
            </p>
            <div className="mt-2">
              <Who d={top.d!} />
            </div>
            <div className="mt-3">
              <Sides {...sides(top.d!)} />
            </div>
          </OpenItem>
        </Section>
      )}

      {rest.length > 0 && (
        <Section title="Också omröstning">
          {rest.map(({ i, c, d }) => (
            <OpenItem
              key={i.id}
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
                  <OpenRow key={i.id} onOpen={() => open(i.id)}>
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

      {soon.length > 0 && (
        <Section title="Röstas snart" note={shortDay(soon[0]!.scheduled!)}>
          <Fold
            label={`${soon.length} ärenden`}
            open={soonOpen}
            onToggle={() => setSoonOpen(!soonOpen)}
          />
          {soonOpen && (
            <Unfold>
              <ul>
                {soon.map((i) => (
                  <li
                    key={i.id}
                    className="flex justify-between gap-3 border-b border-hairline py-2 text-subhead last:border-0"
                  >
                    <span className="min-w-0 truncate">{i.title}</span>
                    <span className="shrink-0 text-muted-foreground">
                      {shortDay(i.scheduled!)}
                    </span>
                  </li>
                ))}
              </ul>
            </Unfold>
          )}
        </Section>
      )}

      <div className="mx-5 mt-10 border-t-4 border-double border-foreground pt-4 text-center">
        <p className="font-heading text-headline">Det var allt från veckan.</p>
        <button
          type="button"
          onClick={() => setVecka(vecka + 1)}
          className="mt-2 inline-flex min-h-11 items-center gap-1.5 text-subhead font-medium underline decoration-foreground/30 underline-offset-[3px]"
        >
          <ArrowLeftIcon className="size-4" /> Veckan innan
        </button>
      </div>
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
  const summary = c.summary[0] ?? ""
  return (
    <div className="pb-12">
      <LayerHeader
        question={`${c.decided ? `Beslutat ${formatDate(c.decided)}` : "Inte beslutat än"} · ${c.committee}`}
        title={c.headline ?? c.title}
      >
        {summary && (
          <p className={cn("mt-3 text-reading", !more && "line-clamp-3")}>
            {summary}
          </p>
        )}
        {summary && (
          <Fold
            label={more ? "Visa mindre" : "Hela beslutet i korthet"}
            open={more}
            onToggle={() => setMore(!more)}
          />
        )}
      </LayerHeader>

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
          onOpen={() => nav.push({ kind: "kallor", id: c.id })}
          action="Läs dokumenten hos Riksdagen"
        >
          <p className="text-subhead text-muted-foreground">
            Allt ovan bygger på {c.propositions.length ? "propositionen, " : ""}
            {c.motionCount} motioner, betänkandet och debatten.
          </p>
        </OpenItem>
      </Section>
    </div>
  )
}

function DemandItem({
  c,
  d,
  onOpen,
}: {
  c: Case
  d: Demand
  onOpen: () => void
}) {
  const why = c.why.filter((w) => w.punkt === d.point.punkt)[0]
  const broke = saidVsDid(d)[0]
  return (
    <OpenItem onOpen={onOpen} action="Hur röstade varje parti och ledamot">
      <h3 className="font-heading text-title3 font-semibold">
        {d.point.title}
      </h3>
      <p className="mt-2 flex flex-wrap items-center gap-1.5 text-footnote text-muted-foreground">
        <Askers d={d} /> ville:
      </p>
      <Quote className="mt-1.5 line-clamp-4">{d.text}</Quote>
      <div className="mt-3">
        <Verdict d={d} />
      </div>
      <div className="mt-2">
        <Sides {...sides(d)} />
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
  const d = demands(c).find((x) => x.point.punkt === punkt)
  if (!d) return <Oops error={new Error("Ingen omröstning på den punkten.")} />
  const p = d.point
  const res = c.report.reservations.find(
    (r) => r.nr === p.against?.nr && r.punkt === p.punkt
  )
  const committee =
    lead(parseProposal(p.proposal).prose[0] ?? p.proposal)[0] ?? p.proposal
  const utskott = utskottOf(c.bet)
  const why = c.why.filter((w) => w.punkt === punkt)
  const broke = saidVsDid(d)
  const where = committeeName(utskott ?? "").toLowerCase()
  return (
    <div className="pb-12">
      <LayerHeader question="Hur röstade alla?" title={p.title}>
        <div className="mt-2">
          <Verdict d={d} />
        </div>
      </LayerHeader>

      <Section title="Två förslag stod mot varandra">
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
            text={res?.quote ? `”${res.quote}”` : "Avslå förslaget."}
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

      <Section title="Partierna" note={`Hur de brukar rösta i ${where}`}>
        <OpenList>
          {[...p.byParty]
            .filter((b) => b.party !== "-")
            .sort(
              (a, b) =>
                PARTY_ORDER.indexOf(a.party) - PARTY_ORDER.indexOf(b.party)
            )
            .map((b) => {
              const line = partyLine(b)
              return (
                <OpenRow
                  key={b.party}
                  onOpen={() =>
                    nav.push({
                      kind: "parti",
                      parti: b.party,
                      utskott,
                      from: c.id,
                    })
                  }
                >
                  <span className="flex items-center gap-2 text-subhead">
                    <PartyChip code={b.party} />
                    <span className="flex-1">
                      {line === "Ja"
                        ? "för förslaget"
                        : line === "Nej"
                          ? "för motförslaget"
                          : line === "Avstår"
                            ? "lade ned"
                            : "—"}
                    </span>
                    <span className="text-caption text-muted-foreground tabular-nums">
                      {b.Frånvarande > 0
                        ? `${b.Frånvarande} borta`
                        : "alla där"}
                    </span>
                  </span>
                </OpenRow>
              )
            })}
        </OpenList>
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
              <VoteMembers voteId={p.voteId} />
            </Unfold>
          )}
        </Section>
      )}
    </div>
  )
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
    <div className="pb-12">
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
                  <p className="text-footnote text-muted-foreground">
                    Lika i {p.same} av {p.votes}. De senaste:
                  </p>
                  {p.recent.map((v) => (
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
                            {formatShortDate(v.date)}
                          </span>
                        )}
                      </span>
                    </OpenRow>
                  ))}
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
      detail: `${p.title} · ${formatShortDate(p.date)}`,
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
      detail: `${c.committee} · ${formatShortDate(c.report.date)}`,
      href: reportUrl(c.id),
    },
    ...(c.debate
      ? [
          {
            title: "Debatten i kammaren",
            detail: `${c.debate.messages.length} anföranden · ${formatShortDate(c.debate.date)}`,
          },
        ]
      : []),
    ...(c.decided
      ? [
          {
            title: "Beslutet",
            detail: `${c.decision ?? "Kammaren beslutade."} · ${formatShortDate(c.decided)}`,
          },
        ]
      : []),
  ]
  return (
    <div className="pb-12">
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

/** The grammar beside the phone, so a review can check each screen against it. */
export function Legend() {
  const rows: [ReactNode, string][] = [
    [
      <span>← Hem · Hem / Ärende</span>,
      "Var du är: lagren du gått igenom, och vart tillbaka leder.",
    ],
    [
      <span className="text-caption font-semibold tracking-[0.08em] uppercase">
        Vem ville vad?
      </span>,
      "Varje lager svarar på en fråga: raden ovanför rubriken.",
    ],
    ["Text", "Att läsa. Inget utan pil gör något."],
    [
      <span className="font-medium underline decoration-foreground/30 underline-offset-[3px]">
        Vad du hittar →
      </span>,
      "Öppnar nästa lager. Raden säger vad som finns där.",
    ],
    [<span>+ Fäll ut</span>, "Visar mer på samma lager."],
    [
      <span className="underline decoration-foreground/30 underline-offset-[3px]">
        Dokument ↗
      </span>,
      "Lämnar appen, till Riksdagen.",
    ],
    [
      "Linjer, inte lådor",
      "Det som hör ihop står mellan två linjer. Inga kort, inga skuggor.",
    ],
  ]
  return (
    <aside className="w-[300px] shrink-0 self-start border-t-2 border-foreground pt-3 text-footnote">
      <p className="mb-3 font-heading text-title3 font-semibold">
        Så läser du skärmen
      </p>
      <dl className="flex flex-col gap-3">
        {rows.map(([k, v], i) => (
          <div key={i} className="border-b border-hairline pb-3 last:border-0">
            <dt className="text-subhead">{k}</dt>
            <dd className="text-muted-foreground">{v}</dd>
          </div>
        ))}
      </dl>
    </aside>
  )
}
