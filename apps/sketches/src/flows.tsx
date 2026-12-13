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

/* ---------- Navigation: a stack, and a back link that names its parent ---------- */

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
  const nav: Nav = { push: (s) => setStack([...stack, s]) }
  return (
    <Phone label={label}>
      <div className="flex h-[800px] flex-col bg-[#f6f5f2]">
        <div className="flex h-11 shrink-0 items-center px-2 text-primary">
          {parent && (
            <button
              type="button"
              onClick={() => setStack(stack.slice(0, -1))}
              className="flex items-center"
            >
              <ChevronLeftIcon className="size-6" />
              <span className="text-[15px]">{BACK[parent.kind]}</span>
            </button>
          )}
        </div>
        <div key={stack.length} className="min-h-0 flex-1 overflow-y-auto">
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

/* ---------- Shared pieces ---------- */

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
    <span className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
      <span
        className={cn(
          "rounded-md px-1.5 py-0.5 text-[13px] font-bold whitespace-nowrap",
          d.got ? "bg-vote-ja/15 text-vote-ja" : "bg-vote-nej/12 text-vote-nej"
        )}
      >
        {d.got ? "Fick igenom det" : "Fick inte igenom det"}
      </span>
      <span className="text-[14px] font-semibold whitespace-nowrap tabular-nums">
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
    <section className="mt-5">
      <h2 className="px-5 text-[15px] font-semibold">{title}</h2>
      {note && <p className="px-5 text-[13px] text-muted-foreground">{note}</p>}
      <div className="mt-2">{children}</div>
    </section>
  )
}

/* =====================================================================
 * F2 · Hem: what was decided this week, and what is next. Then it ends.
 * ===================================================================== */

function Hem({ vecka: start, nav }: { vecka: number; nav: Nav }) {
  const [vecka, setVecka] = useState(start)
  const home = useQuery({
    queryKey: ["flow", "home", vecka],
    queryFn: () => get(`/v1/home?vecka=${vecka}&s=2`, (x) => V1Home.parse(x)),
  })
  const [soonOpen, setSoonOpen] = useState(false)
  const decided = home.data?.items.filter((i) => i.decided) ?? []
  const cases = useQueries({ queries: decided.map((i) => caseQuery(i.id)) })
  if (home.isPending) return <Wait />
  if (home.isError) return <Oops error={home.error} />
  const h = home.data
  const soon = h.items
    .filter((i) => i.scheduled)
    .sort((a, b) => a.scheduled!.localeCompare(b.scheduled!))
  const range = `${shortDay(h.from).replace(/^\S+ /, "")} – ${shortDay(h.to).replace(/^\S+ /, "")}`

  return (
    <div className="pb-8">
      <header className="px-5">
        <h1 className="text-[30px] font-bold tracking-tight">Riksdagen</h1>
        <p className="text-[15px] text-muted-foreground">
          {vecka === 0 ? "Den här veckan" : "Veckan"}, {range}:{" "}
          <span className="text-foreground">
            {h.signal.decided} beslut, {h.signal.votes} omröstningar
            {h.signal.close > 0 && `, ${h.signal.close} jämna`}.
          </span>
        </p>
      </header>

      <Section title="Beslutat">
        {decided.length === 0 && (
          <p className="px-5 text-sm text-muted-foreground">
            Inga beslut den här veckan.
          </p>
        )}
        <ul className="flex flex-col gap-2 px-3">
          {decided.map((i, n) => {
            const c = cases[n]?.data
            const d = c ? byMargin(c)[0] : undefined
            return (
              <li key={i.id}>
                <button
                  type="button"
                  onClick={() => nav.push({ kind: "arende", id: i.id })}
                  className="w-full rounded-2xl bg-card p-3.5 text-left shadow-[0_1px_2px_rgb(0_0_0/0.06)]"
                >
                  <p className="text-[16px] leading-snug font-semibold">
                    {c?.headline ?? i.title}
                  </p>
                  {c && !d && (
                    <p className="mt-1.5 text-[13px] text-muted-foreground">
                      Klubbat utan omröstning. Ingen begärde en.
                    </p>
                  )}
                  {d && (
                    <div className="mt-2 flex flex-col gap-1.5">
                      <span className="flex items-center gap-1.5 text-[13px] text-muted-foreground">
                        <Askers d={d} /> ville
                      </span>
                      <Verdict d={d} />
                    </div>
                  )}
                </button>
              </li>
            )
          })}
        </ul>
      </Section>

      {soon.length > 0 && (
        <Section title="Röstas snart">
          <button
            type="button"
            onClick={() => setSoonOpen(!soonOpen)}
            className="mx-3 flex w-[calc(100%-1.5rem)] items-center justify-between rounded-2xl bg-card px-3.5 py-3 text-left text-[15px]"
          >
            <span>
              {soon.length} ärenden, första {shortDay(soon[0]!.scheduled!)}
            </span>
            <ChevronDownIcon
              className={cn("size-4 transition", soonOpen && "rotate-180")}
            />
          </button>
          {soonOpen && (
            <ul className="mx-3 mt-1 rounded-2xl bg-card px-3.5 py-1">
              {soon.map((i) => (
                <li
                  key={i.id}
                  className="flex justify-between gap-3 border-b py-2 text-[14px] last:border-0"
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

      <div className="mt-8 flex flex-col items-center gap-2 px-6 text-center">
        <p className="font-semibold">Det var allt från veckan</p>
        <button
          type="button"
          onClick={() => setVecka(vecka + 1)}
          className="rounded-full border px-3 py-1.5 text-sm"
        >
          Veckan innan
        </button>
      </div>
    </div>
  )
}

/* =====================================================================
 * F1 · Ärendet: the decision, who wanted what, did they get it, why.
 * ===================================================================== */

function Arende({ c, nav }: { c: Case; nav: Nav }) {
  const [more, setMore] = useState(false)
  const ds = byMargin(c)
  const quiet = c.points.length - ds.length
  const summary = c.summary[0] ?? ""
  return (
    <div className="pb-8">
      <header className="px-5">
        <p className="text-[13px] text-muted-foreground">
          {c.decided ? `Beslutat ${formatDate(c.decided)}` : "Inte beslutat än"}{" "}
          · {c.committee}
        </p>
        <h1 className="mt-1 text-[26px] leading-[1.12] font-bold tracking-[-0.02em] text-balance">
          {c.headline ?? c.title}
        </h1>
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
        {summary && (
          <button
            type="button"
            onClick={() => setMore(!more)}
            className="mt-1 text-sm text-primary"
          >
            {more ? "Visa mindre" : "Läs mer"}
          </button>
        )}
      </header>

      {ds.length > 0 && (
        <Section
          title={
            ds.length === 1
              ? "En sak gick till omröstning"
              : `${ds.length} saker gick till omröstning`
          }
          note={ds.length > 1 ? "Den jämnaste först" : undefined}
        >
          <ul className="flex flex-col gap-3 px-3">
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
      {quiet > 0 && (
        <p className="mx-3 mt-3 rounded-2xl border border-dashed border-foreground/15 px-4 py-3 text-sm text-muted-foreground">
          {quiet} {quiet === 1 ? "punkt" : "punkter"} till, där ingen begärde
          omröstning.
        </p>
      )}

      <button
        type="button"
        onClick={() => nav.push({ kind: "kallor", id: c.id })}
        className="mx-3 mt-5 flex w-[calc(100%-1.5rem)] items-center justify-between rounded-2xl bg-card px-4 py-3 text-left"
      >
        <span>
          <span className="block text-[15px] font-semibold">Källor</span>
          <span className="block text-[13px] text-muted-foreground">
            Propositionen, {c.motionCount} motioner, betänkandet, debatten
          </span>
        </span>
        <ChevronRightIcon className="size-4 text-muted-foreground" />
      </button>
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
  const why = c.why.filter((w) => w.punkt === d.point.punkt)
  const broke = saidVsDid(d)
  return (
    <button
      type="button"
      onClick={onOpen}
      className="w-full overflow-hidden rounded-3xl bg-card text-left shadow-[0_1px_2px_rgb(0_0_0/0.06),0_8px_24px_-12px_rgb(0_0_0/0.12)]"
    >
      <div className="px-4 pt-4">
        <p className="flex items-center gap-2 text-[13px] text-muted-foreground">
          <Askers d={d} /> ville
        </p>
        <p
          className="mt-2 line-clamp-4 text-[18px] leading-[1.4]"
          style={{ fontFamily: SERIF }}
        >
          {d.text}
        </p>
        <p className="mt-1.5 text-xs text-muted-foreground">
          om {d.point.title.toLowerCase()}
        </p>
      </div>
      <div className="mt-3 flex items-center gap-3 border-t bg-muted/40 px-4 py-3">
        <div className="min-w-0 flex-1">
          <Verdict d={d} />
        </div>
        <Hemicycle
          point={d.point}
          size={84}
          labels={false}
          invert={!d.government}
        />
      </div>
      {(why.length > 0 || broke.length > 0) && (
        <div className="flex flex-col gap-1.5 border-t px-4 py-3 text-[14px] leading-snug">
          {why.map((w) => (
            <p key={w.text}>
              <b className="font-semibold">Därför: </b>
              {w.text}
            </p>
          ))}
          {broke.map((t) => (
            <p key={t}>
              <b className="font-semibold">Sa och gjorde: </b>
              {t}
            </p>
          ))}
        </div>
      )}
    </button>
  )
}

/* =====================================================================
 * The proof of one card: both sides, the chamber, every party, every member.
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
  return (
    <div className="pb-8">
      <header className="px-5">
        <p className="text-[13px] text-muted-foreground">
          Punkt {p.punkt} · {c.headline ?? c.title}
        </p>
        <h1 className="mt-1 text-[24px] leading-[1.15] font-bold text-balance">
          {p.title}
        </h1>
        <div className="mt-2">
          <Verdict d={d} />
        </div>
      </header>

      <Section title="Två förslag">
        <div className="flex flex-col gap-2 px-3">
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
        <ul className="mx-3 mt-2 rounded-2xl bg-card px-3.5 py-1">
          {[...p.byParty]
            .filter((b) => b.party !== "-")
            .sort(
              (a, b) =>
                PARTY_ORDER.indexOf(a.party) - PARTY_ORDER.indexOf(b.party)
            )
            .map((b) => {
              const line = partyLine(b)
              return (
                <li key={b.party}>
                  <button
                    type="button"
                    onClick={() =>
                      nav.push({
                        kind: "parti",
                        parti: b.party,
                        utskott,
                        from: c.id,
                      })
                    }
                    className="flex w-full items-center gap-2 border-b py-2 text-left text-[14px]"
                  >
                    <PartyChip code={b.party} />
                    <span className="flex-1">
                      {line === "Ja"
                        ? "röstade ja"
                        : line === "Nej"
                          ? "röstade nej"
                          : line === "Avstår"
                            ? "lade ned"
                            : "—"}
                    </span>
                    <span className="text-xs text-muted-foreground tabular-nums">
                      {b.Ja} ja · {b.Nej} nej · {b.Avstår} avst ·{" "}
                      {b.Frånvarande} borta
                    </span>
                    <ChevronRightIcon className="size-3.5 text-muted-foreground" />
                  </button>
                </li>
              )
            })}
        </ul>
        <p className="px-5 pt-1.5 text-xs text-muted-foreground">
          Tryck på ett parti för hur det brukar rösta i{" "}
          {committeeName(utskott ?? "").toLowerCase()}.
        </p>
      </Section>

      {why.length > 0 && (
        <Section title="Därför">
          <div className="flex flex-col gap-2 px-5 text-[15px] leading-snug">
            {why.map((w) => (
              <p key={w.text}>
                {w.text}{" "}
                {w.pair && (
                  <button
                    type="button"
                    onClick={() =>
                      nav.push({
                        kind: "parti",
                        parti: w.pair![0],
                        utskott,
                        med: w.pair![1],
                        from: c.id,
                      })
                    }
                    className="text-primary"
                  >
                    Så brukar de rösta
                  </button>
                )}
              </p>
            ))}
          </div>
        </Section>
      )}

      {p.voteId && (
        <Section title="Ledamöterna">
          <div className="px-5">
            {membersOpen ? (
              <VoteMembers voteId={p.voteId} />
            ) : (
              <button
                type="button"
                onClick={() => setMembersOpen(true)}
                className="text-sm text-primary"
              >
                Visa hur alla 349 röstade
              </button>
            )}
          </div>
        </Section>
      )}
    </div>
  )
}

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
        "rounded-2xl bg-card p-3.5",
        won && "ring-2 ring-vote-ja/50"
      )}
    >
      <p className="flex flex-wrap items-center gap-1.5 text-[13px] font-semibold">
        {title}
        {parties.map((x) => (
          <PartyChip key={x} code={x} size="sm" />
        ))}
        {won && <span className="ml-auto text-xs text-vote-ja">Vann</span>}
      </p>
      <p
        className="mt-1.5 text-[16px] leading-[1.45]"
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
      <header className="px-5">
        <p className="text-[13px] text-muted-foreground">I {where}</p>
        <h1 className="mt-1 text-[26px] font-bold">{party(s.parti).name}</h1>
        <p className="mt-2 text-[15px] leading-snug">
          När partierna inte var överens: hur ofta {s.parti} röstade som vart
          och ett av de andra.
        </p>
      </header>
      <ul className="mt-4 flex flex-col gap-2 px-3">
        {partners.map((p) => (
          <li key={p.party} className="rounded-2xl bg-card">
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
            </button>
            {open === p.party && (
              <ul className="border-t px-3 py-2">
                {p.recent.map((v) => (
                  <li key={v.dokId + v.punkt}>
                    <button
                      type="button"
                      onClick={() => nav.push({ kind: "arende", id: v.dokId })}
                      className="flex w-full items-baseline gap-2 py-1.5 text-left"
                    >
                      <span
                        className={cn(
                          "w-12 shrink-0 text-xs font-semibold",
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
                    </button>
                  </li>
                ))}
              </ul>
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
      <header className="px-5">
        <h1 className="text-[26px] font-bold">Källor</h1>
        <p className="mt-1 text-[15px] text-muted-foreground">
          Allt som ledde fram till beslutet, i ordning. Varje rad är Riksdagens
          egen.
        </p>
      </header>
      <ol className="mx-3 mt-4 rounded-2xl bg-card px-4 py-1">
        {rows.map((r) => (
          <li key={r.title} className="border-b py-2.5 last:border-0">
            {r.href ? (
              <a
                href={r.href}
                target="_blank"
                rel="noreferrer"
                className="flex items-start gap-2"
              >
                <span className="flex-1">
                  <span className="block text-[15px] font-semibold">
                    {r.title}
                  </span>
                  <span className="block text-[13px] text-muted-foreground">
                    {r.detail}
                  </span>
                </span>
                <ExternalLinkIcon className="mt-1 size-3.5 text-muted-foreground" />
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
