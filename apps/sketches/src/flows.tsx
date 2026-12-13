/**
 * Flows, not screens: one phone you can click through, on live data from the
 * app's dev server (/api is proxied to localhost:5173). The questions the
 * flows answer, in order: what was decided, who wanted what, why, can I
 * trust it. No polls, no chat: the log is a list of sources at the end.
 */
import { useState, type ReactNode } from "react"
import { useQueries, useQuery } from "@tanstack/react-query"
import {
  ChevronDownIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  ExternalLinkIcon,
  GavelIcon,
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
import { Phone, PartyChip, partiesVoting } from "./kit"
import { lead, parseProposal } from "./text"
import { SERIF } from "./text-parts"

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

/* ---------- The grammar every screen follows ----------
 *
 * 1. One screen is one layer. The bar on top says which layers you went
 *    through to get here (Hem › Ärende › Omröstning), and back names where
 *    it goes.
 * 2. Every layer answers one question, written under its name.
 * 3. Text on the background is to read. Tapping it does nothing.
 * 4. A white card is something you can open. Its last line, in blue with a
 *    ›, says what you will find on the next layer and why you would go there.
 * 5. ˅ folds more out on the same layer. ↗ leaves the app for Riksdagen.
 * 6. A card never holds another card: one level of grouping, no more.
 */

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
  const top = stack.at(-1)!
  const parent = stack.at(-2)
  // Deeper slides in from the right, back from the left: the motion says
  // which way through the layers you went. Short, and off for reduced motion.
  const [dir, setDir] = useState<"in" | "out" | null>(null)
  const nav: Nav = {
    push: (s) => {
      setDir("in")
      setStack([...stack, s])
    },
  }
  const pop = () => {
    setDir("out")
    setStack(stack.slice(0, -1))
  }
  return (
    <Phone label={label}>
      <div className="flex h-[800px] flex-col bg-[#f2f1ee]">
        <div className="shrink-0 border-b border-black/5 bg-[#f2f1ee]/95 px-2 pt-2 pb-1.5">
          <div className="flex h-8 items-center">
            {parent ? (
              <button
                type="button"
                onClick={pop}
                className="flex items-center text-primary"
              >
                <ChevronLeftIcon className="size-6" />
                <span className="text-[16px]">{BACK[parent.kind]}</span>
              </button>
            ) : (
              <span className="px-2 text-[13px] text-muted-foreground">
                {start.kind === "hem" ? "RiksApp" : "Öppnad från en länk"}
              </span>
            )}
          </div>
          {/* Where you are: every layer you went through, this one in bold. */}
          <ol className="flex items-center gap-1 px-2 text-[12px] text-muted-foreground">
            {stack.map((x, i) => (
              <li key={i} className="flex items-center gap-1">
                {i > 0 && <ChevronRightIcon className="size-3" />}
                <span
                  className={cn(
                    i === stack.length - 1 &&
                      "font-semibold text-foreground motion-safe:animate-in motion-safe:duration-300 motion-safe:fade-in-0"
                  )}
                >
                  {LAYER[x.kind]}
                </span>
              </li>
            ))}
          </ol>
        </div>
        <div
          key={stack.length}
          className={cn(
            "min-h-0 flex-1 overflow-y-auto motion-safe:animate-in motion-safe:duration-300 motion-safe:ease-out",
            dir === "in" &&
              "motion-safe:fade-in-0 motion-safe:slide-in-from-right-8",
            dir === "out" &&
              "motion-safe:fade-in-0 motion-safe:slide-in-from-left-8"
          )}
        >
          <ScreenView s={top} nav={nav} />
        </div>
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
const Wait = () => <p className="p-5 text-sm text-muted-foreground">Hämtar …</p>
const Oops = ({ error }: { error: Error }) => (
  <p className="p-5 text-sm text-vote-nej">{error.message}</p>
)

/* ---------- The grammar's parts ---------- */

/** A layer's name, its question, and its title. */
function LayerHeader({
  question,
  title,
  children,
}: {
  question: string
  title: ReactNode
  children?: ReactNode
}) {
  return (
    <header className="px-5 pt-4">
      <p className="text-[13px] font-medium text-muted-foreground">
        {question}
      </p>
      <h1 className="mt-1 text-[26px] leading-[1.12] font-bold tracking-[-0.02em] text-balance">
        {title}
      </h1>
      {children}
    </header>
  )
}

/** A heading inside a layer: plain text on the background, not tappable. */
function Section({
  title,
  note,
  children,
}: {
  title: string
  note?: string
  children: ReactNode
}) {
  return (
    <section className="mt-7">
      <h2 className="px-5 text-[13px] font-semibold tracking-wide text-muted-foreground uppercase">
        {title}
      </h2>
      {note && <p className="px-5 text-[13px] text-muted-foreground">{note}</p>}
      <div className="mt-2">{children}</div>
    </section>
  )
}

/** Rule 4: a white card that opens the next layer, and says what is there. */
function OpenCard({
  onOpen,
  action,
  children,
}: {
  onOpen: () => void
  action: string
  children: ReactNode
}) {
  return (
    <button
      type="button"
      onClick={onOpen}
      className="group w-full rounded-2xl bg-white text-left shadow-[0_1px_2px_rgb(0_0_0/0.08)] transition duration-150 hover:shadow-[0_2px_8px_rgb(0_0_0/0.10)] active:scale-[0.985]"
    >
      <div className="px-4 pt-3.5 pb-3">{children}</div>
      <div className="flex items-center justify-between border-t border-black/5 px-4 py-2.5 text-[14px] font-medium text-primary">
        <span>{action}</span>
        <ChevronRightIcon className="size-4" />
      </div>
    </button>
  )
}

/** Rule 4, as a row in a list of things to open. */
function OpenRow({
  onOpen,
  children,
}: {
  onOpen: () => void
  children: ReactNode
}) {
  return (
    <button
      type="button"
      onClick={onOpen}
      className="flex w-full items-center gap-2 border-b border-black/5 px-4 py-2.5 text-left transition-colors duration-150 last:border-0 hover:bg-black/[0.02] active:bg-black/[0.05]"
    >
      <span className="min-w-0 flex-1">{children}</span>
      <ChevronRightIcon className="size-4 shrink-0 text-primary" />
    </button>
  )
}

/** Rule 5: fold more out on the same layer. */
function Fold({
  label,
  open,
  onToggle,
}: {
  label: ReactNode
  open: boolean
  onToggle: () => void
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      className="flex w-full items-center justify-between px-5 py-2 text-left text-[14px] font-medium text-primary"
    >
      <span>{label}</span>
      <ChevronDownIcon
        className={cn("size-4 transition", open && "rotate-180")}
      />
    </button>
  )
}

const andList = (xs: string[]) =>
  xs.length < 2
    ? (xs[0] ?? "")
    : `${xs.slice(0, -1).join(", ")} och ${xs.at(-1)}`

/** Who asked: the government, or the reservation's parties. */
function Askers({ d }: { d: Demand }) {
  return d.government ? (
    <span className="inline-flex h-6 items-center gap-1 rounded-full bg-foreground px-2 text-[11px] font-bold text-background">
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

/** The outcome in words, never Ja/Nej: those say how someone voted. */
function Verdict({ d }: { d: Demand }) {
  const close = Math.abs(d.votesFor - d.votesAgainst) <= 5
  return (
    <span className="flex flex-wrap items-baseline gap-x-2 text-[15px]">
      <span
        className={cn("font-bold", d.got ? "text-vote-ja" : "text-vote-nej")}
      >
        {d.got ? "Fick igenom det" : "Fick inte igenom det"}
      </span>
      <span className="font-semibold whitespace-nowrap tabular-nums">
        {d.votesFor} mot {d.votesAgainst}
      </span>
      {close && (
        <span className="text-[13px] text-muted-foreground">knappt</span>
      )}
    </span>
  )
}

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

/* =====================================================================
 * Layer 1 · Hem: what was decided this week? Contested first, then it ends.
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
    .filter((r) => r.d)
    .sort(
      (a, b) =>
        Math.abs(a.d!.votesFor - a.d!.votesAgainst) -
        Math.abs(b.d!.votesFor - b.d!.votesAgainst)
    )
  const quiet = rows.filter((r) => !r.d)
  const soon = h.items
    .filter((i) => i.scheduled)
    .sort((a, b) => a.scheduled!.localeCompare(b.scheduled!))
  const day = (d: string) => shortDay(d).replace(/^\S+ /, "")

  return (
    <div className="pb-10">
      <LayerHeader
        question="Vad beslutade riksdagen?"
        title={vecka === 0 ? "Den här veckan" : `${day(h.from)} – ${day(h.to)}`}
      >
        <p className="mt-2 text-[15px] leading-snug">
          {h.signal.decided} beslut. {contested.length} av dem gick till
          omröstning
          {h.signal.close > 0 && `, ${h.signal.close} var jämna`}.
        </p>
      </LayerHeader>

      {contested.length > 0 && (
        <Section title="Där partierna var oense" note="Jämnast först">
          <ul className="flex flex-col gap-2.5 px-3">
            {contested.map(({ i, c, d }) => (
              <li key={i.id}>
                <OpenCard
                  onOpen={() => nav.push({ kind: "arende", id: i.id })}
                  action="Vem ville vad, och varför"
                >
                  <p className="text-[17px] leading-snug font-semibold">
                    {c?.headline ?? i.title}
                  </p>
                  <p className="mt-2 flex flex-wrap items-center gap-1.5 text-[14px] text-muted-foreground">
                    <Askers d={d!} /> ville något annat.
                  </p>
                  <div className="mt-1">
                    <Verdict d={d!} />
                  </div>
                </OpenCard>
              </li>
            ))}
          </ul>
        </Section>
      )}

      {quiet.length > 0 && (
        <Section title="Klubbat utan omröstning">
          <Fold
            label={`${quiet.length} beslut som ingen begärde omröstning om`}
            open={quietOpen}
            onToggle={() => setQuietOpen(!quietOpen)}
          />
          {quietOpen && (
            <div className="mx-3 overflow-hidden rounded-2xl bg-white motion-safe:animate-in motion-safe:duration-200 motion-safe:fade-in-0 motion-safe:slide-in-from-top-1">
              {quiet.map(({ i, c }) => (
                <OpenRow
                  key={i.id}
                  onOpen={() => nav.push({ kind: "arende", id: i.id })}
                >
                  <span className="block text-[15px] leading-snug">
                    {c?.headline ?? i.title}
                  </span>
                </OpenRow>
              ))}
            </div>
          )}
        </Section>
      )}

      {soon.length > 0 && (
        <Section title="Röstas snart">
          <Fold
            label={`${soon.length} ärenden, första ${shortDay(soon[0]!.scheduled!)}`}
            open={soonOpen}
            onToggle={() => setSoonOpen(!soonOpen)}
          />
          {soonOpen && (
            <ul className="px-5 motion-safe:animate-in motion-safe:duration-200 motion-safe:fade-in-0 motion-safe:slide-in-from-top-1">
              {soon.map((i) => (
                <li
                  key={i.id}
                  className="flex justify-between gap-3 border-b border-black/5 py-2 text-[14px] last:border-0"
                >
                  <span className="min-w-0 truncate">{i.title}</span>
                  <span className="shrink-0 text-muted-foreground">
                    {shortDay(i.scheduled!)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Section>
      )}

      <div className="mt-10 flex flex-col items-center gap-2 px-6 text-center">
        <p className="font-semibold">Det var allt från veckan</p>
        <button
          type="button"
          onClick={() => setVecka(vecka + 1)}
          className="rounded-full bg-white px-4 py-2 text-sm font-medium text-primary shadow-[0_1px_2px_rgb(0_0_0/0.08)]"
        >
          ‹ Veckan innan
        </button>
      </div>
    </div>
  )
}

/* =====================================================================
 * Layer 2 · Ärende: who wanted what, and did they get it?
 * ===================================================================== */

function Arende({ c, nav }: { c: Case; nav: Nav }) {
  const [more, setMore] = useState(false)
  const [quietOpen, setQuietOpen] = useState(false)
  const ds = byMargin(c)
  const voted = new Set(ds.map((d) => d.point.punkt))
  const quiet = c.points.filter((p) => !voted.has(p.punkt))
  const summary = c.summary[0] ?? ""
  return (
    <div className="pb-10">
      <LayerHeader
        question="Vem ville vad, och fick de det?"
        title={c.headline ?? c.title}
      >
        <p className="mt-1.5 text-[13px] text-muted-foreground">
          {c.decided ? `Beslutat ${formatDate(c.decided)}` : "Inte beslutat än"}{" "}
          · {c.committee}
        </p>
        {summary && (
          <p
            className={cn(
              "mt-3 text-[16px] leading-[1.5]",
              !more && "line-clamp-3"
            )}
          >
            {summary}
          </p>
        )}
      </LayerHeader>
      {summary && (
        <Fold
          label={more ? "Visa mindre" : "Hela beslutet i korthet"}
          open={more}
          onToggle={() => setMore(!more)}
        />
      )}

      {ds.length > 0 && (
        <Section
          title={
            ds.length === 1
              ? "Det här röstade de om"
              : `De röstade om ${ds.length} saker`
          }
          note={ds.length > 1 ? "Jämnast först" : undefined}
        >
          <ul className="flex flex-col gap-2.5 px-3">
            {ds.map((d) => (
              <li key={d.point.punkt}>
                <DemandCard
                  c={c}
                  d={d}
                  onOpen={() =>
                    nav.push({
                      kind: "omrostning",
                      id: c.id,
                      punkt: d.point.punkt,
                    })
                  }
                />
              </li>
            ))}
          </ul>
        </Section>
      )}

      {quiet.length > 0 && (
        <Section title="Utan omröstning">
          <Fold
            label={`${quiet.length} ${quiet.length === 1 ? "punkt" : "punkter"} till, som alla gick med på`}
            open={quietOpen}
            onToggle={() => setQuietOpen(!quietOpen)}
          />
          {quietOpen && (
            <ul className="px-5 text-[14px] motion-safe:animate-in motion-safe:duration-200 motion-safe:fade-in-0 motion-safe:slide-in-from-top-1">
              {quiet.map((p) => (
                <li
                  key={p.punkt}
                  className="border-b border-black/5 py-2 last:border-0"
                >
                  {p.punkt}. {p.title}
                </li>
              ))}
            </ul>
          )}
        </Section>
      )}

      <Section title="Kan jag lita på det här?">
        <div className="px-3">
          <OpenCard
            onOpen={() => nav.push({ kind: "kallor", id: c.id })}
            action="Se källorna hos Riksdagen"
          >
            <p className="text-[15px] leading-snug">
              Allt ovan kommer från{" "}
              {c.propositions.length ? "propositionen, " : ""}
              {c.motionCount} motioner, betänkandet och debatten.
            </p>
          </OpenCard>
        </div>
      </Section>
    </div>
  )
}

function DemandCard({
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
    <OpenCard onOpen={onOpen} action="Hur röstade varje parti och ledamot">
      <p className="text-[12px] font-medium text-muted-foreground">
        Punkt {d.point.punkt} · {d.point.title}
      </p>
      <p className="mt-2 flex items-center gap-1.5 text-[14px] text-muted-foreground">
        <Askers d={d} /> ville:
      </p>
      <p
        className="mt-1.5 line-clamp-4 text-[17px] leading-[1.4]"
        style={{ fontFamily: SERIF }}
      >
        {d.text}
      </p>
      <div className="mt-3">
        <Verdict d={d} />
      </div>
      {(why || broke) && (
        <p className="mt-2 text-[14px] leading-snug text-foreground/80">
          {why?.text ?? broke}
        </p>
      )}
    </OpenCard>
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
    <div className="pb-10">
      <LayerHeader question="Hur röstade alla?" title={p.title}>
        <div className="mt-2">
          <Verdict d={d} />
        </div>
      </LayerHeader>

      <Section title="Två förslag stod mot varandra">
        <div className="flex flex-col gap-4 px-5">
          <Side
            title="Utskottets förslag"
            parties={partiesVoting(p, "Ja")}
            text={committee}
            won={p.winner === "utskottet"}
          />
          <Side
            title={res ? `Reservation ${res.nr}` : "Mot förslaget"}
            parties={partiesVoting(p, "Nej")}
            text={res?.quote ? `”${res.quote}”` : "Avslå förslaget."}
            won={p.winner !== "utskottet"}
          />
        </div>
      </Section>

      <Section title="Kammaren">
        <div className="flex justify-center px-3">
          <Hemicycle point={p} size={320} />
        </div>
      </Section>

      {(why.length > 0 || broke.length > 0) && (
        <Section title="Därför blev det så">
          <div className="flex flex-col gap-2 px-5 text-[15px] leading-snug">
            {why.map((w) => (
              <p key={w.text}>{w.text}</p>
            ))}
            {broke.map((t) => (
              <p key={t}>{t}</p>
            ))}
          </div>
          {why.find((w) => w.pair) && (
            <div className="mt-3 px-3">
              {why
                .filter((w) => w.pair)
                .map((w) => (
                  <OpenCard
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
                    action={`Hur ofta röstar ${w.pair![0]} som ${w.pair![1]}?`}
                  >
                    <p className="flex items-center gap-1.5 text-[14px]">
                      <PartyChip code={w.pair![0]} /> och{" "}
                      <PartyChip code={w.pair![1]} /> brukar sällan rösta lika i{" "}
                      {where}.
                    </p>
                  </OpenCard>
                ))}
            </div>
          )}
        </Section>
      )}

      <Section
        title="Partierna"
        note={`Öppna ett parti för att se hur det brukar rösta i ${where}.`}
      >
        <div className="mx-3 overflow-hidden rounded-2xl bg-white">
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
                  <span className="flex items-center gap-2 text-[14px]">
                    <PartyChip code={b.party} />
                    <span className="flex-1">
                      {line === "Ja"
                        ? "för utskottet"
                        : line === "Nej"
                          ? "emot utskottet"
                          : line === "Avstår"
                            ? "lade ned"
                            : "—"}
                    </span>
                    <span className="text-xs text-muted-foreground tabular-nums">
                      {b.Ja + b.Nej + b.Avstår} av{" "}
                      {b.Ja + b.Nej + b.Avstår + b.Frånvarande} röstade
                    </span>
                  </span>
                </OpenRow>
              )
            })}
        </div>
      </Section>

      {p.voteId && (
        <Section title="Ledamöterna">
          <Fold
            label="Hur var och en av de 349 röstade"
            open={membersOpen}
            onToggle={() => setMembersOpen(!membersOpen)}
          />
          {membersOpen && (
            <div className="px-5 motion-safe:animate-in motion-safe:duration-200 motion-safe:fade-in-0 motion-safe:slide-in-from-top-1">
              <VoteMembers voteId={p.voteId} />
            </div>
          )}
        </Section>
      )}
    </div>
  )
}

/** One side of the vote: plain text with a coloured rule, not a card. */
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
    <div
      className={cn(
        "border-l-[3px] pl-3",
        won ? "border-vote-ja" : "border-foreground/15"
      )}
    >
      <p className="flex flex-wrap items-center gap-1.5 text-[13px] font-semibold">
        {title}
        {parties.map((x) => (
          <PartyChip key={x} code={x} size="sm" />
        ))}
        {won && <span className="text-xs text-vote-ja">· vann</span>}
      </p>
      <p
        className="mt-1 text-[16px] leading-[1.45]"
        style={{ fontFamily: SERIF }}
      >
        {text}
      </p>
    </div>
  )
}

/* =====================================================================
 * F3 · A party in context: reached from a party or a why-line, never a tab.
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
    <div className="pb-8">
      <LayerHeader
        question={`Vilka röstar ${s.parti} med?`}
        title={party(s.parti).name}
      >
        <p className="mt-2 text-[15px] leading-snug">
          I {where}, när partierna inte var överens: hur ofta {s.parti} röstade
          som vart och ett av de andra. Fäll ut ett parti för besluten bakom
          siffran.
        </p>
      </LayerHeader>
      <ul className="mt-5 flex flex-col gap-2 px-3">
        {partners.map((p) => (
          <li key={p.party} className="overflow-hidden rounded-2xl bg-white">
            <button
              type="button"
              onClick={() => setOpen(open === p.party ? null : p.party)}
              className="flex w-full items-center gap-3 p-3 text-left"
            >
              <PartyChip code={p.party} />
              <span className="flex-1">
                <span className="block h-1.5 overflow-hidden rounded-full bg-muted">
                  <span
                    className="block h-full bg-foreground/70"
                    style={{ width: `${(100 * p.same) / p.votes}%` }}
                  />
                </span>
                <span className="mt-1 block text-xs text-muted-foreground">
                  Likadant i {p.same} av {p.votes}
                </span>
              </span>
              <span className="text-[15px] tabular-nums">
                {Math.round((100 * p.same) / p.votes)} %
              </span>
              <ChevronDownIcon
                className={cn(
                  "size-4 text-primary transition",
                  open === p.party && "rotate-180"
                )}
              />
            </button>
            {open === p.party && (
              <div className="border-t border-black/5 bg-[#faf9f7] motion-safe:animate-in motion-safe:duration-200 motion-safe:fade-in-0 motion-safe:slide-in-from-top-1">
                {p.recent.map((v) => (
                  <OpenRow
                    key={v.dokId + v.punkt}
                    onOpen={() => nav.push({ kind: "arende", id: v.dokId })}
                  >
                    <span className="flex items-baseline gap-2">
                      <span
                        className={cn(
                          "w-11 shrink-0 text-xs font-semibold",
                          v.same ? "text-foreground" : "text-muted-foreground"
                        )}
                      >
                        {v.same ? "Lika" : "Olika"}
                      </span>
                      <span className="min-w-0 flex-1 truncate text-[14px]">
                        {v.title ?? v.beteckning}
                      </span>
                      {v.date && (
                        <span className="shrink-0 text-xs text-muted-foreground">
                          {formatShortDate(v.date)}
                        </span>
                      )}
                    </span>
                  </OpenRow>
                ))}
              </div>
            )}
          </li>
        ))}
      </ul>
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
    <div className="pb-8">
      <LayerHeader question="Var kommer det ifrån?" title="Källor">
        <p className="mt-2 text-[15px] leading-snug">
          Allt som ledde fram till beslutet, i ordning. ↗ öppnar dokumentet hos
          Riksdagen.
        </p>
      </LayerHeader>
      <ol className="mt-5 px-5">
        {rows.map((r) => (
          <li
            key={r.title}
            className="border-b border-black/5 py-2.5 last:border-0"
          >
            {r.href ? (
              <a
                href={r.href}
                target="_blank"
                rel="noreferrer"
                className="flex items-start gap-2"
              >
                <span className="flex-1">
                  <span className="block text-[15px] font-semibold text-primary">
                    {r.title}
                  </span>
                  <span className="block text-[13px] text-muted-foreground">
                    {r.detail}
                  </span>
                </span>
                <ExternalLinkIcon className="mt-1 size-4 text-primary" />
              </a>
            ) : (
              <>
                <span className="block text-[15px] font-semibold">
                  {r.title}
                </span>
                <span className="block text-[13px] text-muted-foreground">
                  {r.detail}
                </span>
              </>
            )}
          </li>
        ))}
      </ol>
    </div>
  )
}

/** The grammar beside the phone, so a review can check each screen against it. */
export function Legend() {
  const rows: [ReactNode, string][] = [
    [
      <span className="font-semibold">Hem › Ärende › Omröstning</span>,
      "Var du är: varje lager du gått igenom. ‹ tillbaka säger vart.",
    ],
    [
      <span className="text-muted-foreground">Vem ville vad?</span>,
      "Varje lager svarar på en fråga, skriven ovanför rubriken.",
    ],
    ["Text på bakgrunden", "Att läsa. Inget händer om du trycker."],
    [
      <span className="inline-block rounded-lg bg-white px-2 py-1 shadow-sm">
        Vitt kort <span className="text-primary">Vad du hittar ›</span>
      </span>,
      "Går ett lager djupare. Sista raden säger vad som finns där och varför du ska dit.",
    ],
    [
      <span className="text-primary">Fäll ut ˅</span>,
      "Visar mer på samma lager.",
    ],
    [
      <span className="text-primary">Dokument ↗</span>,
      "Lämnar appen, till Riksdagen.",
    ],
  ]
  return (
    <aside className="w-[300px] shrink-0 self-start rounded-2xl bg-white/70 p-4 text-[13px] leading-snug">
      <p className="mb-2 text-[15px] font-semibold">Så läser du skärmen</p>
      <dl className="flex flex-col gap-3">
        {rows.map(([k, v], i) => (
          <div key={i}>
            <dt className="text-[14px]">{k}</dt>
            <dd className="text-muted-foreground">{v}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-4 border-t pt-3 text-muted-foreground">
        Lagren: Hem (vad beslutades?) → Ärende (vem ville vad?) → Omröstning
        (hur röstade alla?) → Parti (vilka röstar de med?). Källor nås från
        ärendet.
      </p>
    </aside>
  )
}
