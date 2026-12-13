/**
 * From first principles: a reader doesn't think in betänkanden, punkter and
 * reservationer. They think "someone wanted something; did they get it?".
 * So every contested punkt becomes a demand with a yes or no, and the vote
 * is shown as the chamber itself.
 */
import { useState, type ReactNode } from "react"
import { ChevronLeftIcon, ChevronRightIcon, EyeIcon, GavelIcon } from "lucide-react"
import type { Case, CasePoint } from "@workspace/shared"
import { cn } from "@workspace/ui/lib/utils"

import { formatDate } from "@/lib/riksdag"

import { focusPoint, votedPoints } from "./directions"
import { Hemicycle } from "./hemicycle"
import { PartyChip, partiesVoting, seated } from "./kit"
import { lead, parseProposal } from "./text"
import { SERIF, trimQuote } from "./text-parts"

/* ---------- The model: demands, not procedure ---------- */

export interface Demand {
  point: CasePoint
  /** Who asked: "Regeringen" or the reservation's parties. */
  government: boolean
  askers: string[]
  /** Everyone who voted for it in the end. */
  backers: string[]
  text: string
  got: boolean
  votesFor: number
  votesAgainst: number
}

export function demands(c: Case): Demand[] {
  return votedPoints(c).map((p) => {
    const gov = parseProposal(p.proposal).government
    const ja = p.totals.Ja ?? 0
    const nej = p.totals.Nej ?? 0
    if (gov)
      return {
        point: p,
        government: true,
        askers: [],
        backers: partiesVoting(p, "Ja"),
        text: lead(c.summary[0] ?? p.title)[0]!.replace(/^Riksdagen sa ja till regeringens förslag som innebär /, "…"),
        got: p.winner === "utskottet",
        votesFor: ja,
        votesAgainst: nej,
      }
    const res = c.report.reservations.find((r) => r.nr === p.against?.nr && r.punkt === p.punkt)
    return {
      point: p,
      government: false,
      askers: seated(res?.parties ?? p.against?.parties ?? []),
      backers: partiesVoting(p, "Nej"),
      text: res?.quote ? trimQuote(res.quote) : p.title,
      got: p.winner !== "utskottet",
      votesFor: nej,
      votesAgainst: ja,
    }
  })
}

const andList = (xs: string[]) =>
  xs.length < 2 ? (xs[0] ?? "") : `${xs.slice(0, -1).join(", ")} och ${xs.at(-1)}`

function Askers({ d, size = "md" }: { d: Demand; size?: "sm" | "md" }) {
  return d.government ? (
    <span className="inline-flex h-6 items-center gap-1 rounded-full bg-foreground px-2 text-[11px] font-bold text-background">
      <GavelIcon className="size-3" /> Regeringen
    </span>
  ) : (
    <span className="inline-flex gap-1">
      {d.askers.map((p) => (
        <PartyChip key={p} code={p} size={size} />
      ))}
    </span>
  )
}

/** "Ja" or "Nej" as a stamp: the answer is the loudest thing on the card. */
function Stamp({ got, big }: { got: boolean; big?: boolean }) {
  return (
    <span
      className={cn(
        "inline-grid place-items-center rounded-xl font-black tracking-tight text-white",
        big ? "h-16 px-5 text-[40px]" : "h-10 px-3 text-[22px]",
        got ? "bg-vote-ja" : "bg-vote-nej"
      )}
    >
      {got ? "Ja" : "Nej"}
    </span>
  )
}

/* =====================================================================
 * F1 · Ville / Fick: the ärende as a stack of demands and answers.
 * ===================================================================== */

export function VilleFick({ c }: { c: Case }) {
  const ds = demands(c).sort(
    (a, b) => Math.abs(a.votesFor - a.votesAgainst) - Math.abs(b.votesFor - b.votesAgainst)
  )
  const quiet = c.points.length - ds.length
  return (
    <div className="min-h-[812px] bg-[#f6f5f2]">
      <Back c={c} />
      <header className="px-5 pt-3 pb-5">
        <p className="text-[13px] text-muted-foreground">
          {c.committee} · {c.decided && formatDate(c.decided)}
        </p>
        <h1 className="mt-1.5 text-[28px] leading-[1.1] font-bold tracking-[-0.02em] text-balance">
          {c.headline ?? c.title}
        </h1>
      </header>
      <h2 className="px-5 text-[15px] font-semibold">
        {ds.length === 1 ? "En sak" : `${ds.length} saker`} gick till omröstning
      </h2>
      <p className="px-5 text-[13px] text-muted-foreground">Den jämnaste först</p>
      <div className="mt-3 flex flex-col gap-3 px-3 pb-6">
        {ds.map((d) => (
          <DemandCard key={d.point.punkt} d={d} />
        ))}
        {quiet > 0 && (
          <p className="rounded-2xl border border-dashed border-foreground/15 px-4 py-3 text-sm text-muted-foreground">
            {quiet} {quiet === 1 ? "punkt" : "punkter"} till, där ingen begärde omröstning. Alla höll med utskottet.
          </p>
        )}
      </div>
    </div>
  )
}

function DemandCard({ d }: { d: Demand }) {
  return (
    <article className="overflow-hidden rounded-3xl bg-card shadow-[0_1px_2px_rgb(0_0_0/0.06),0_8px_24px_-12px_rgb(0_0_0/0.12)]">
      <div className="px-4 pt-4">
        <p className="flex items-center gap-2 text-[13px] text-muted-foreground">
          <Askers d={d} /> ville
        </p>
        <p className="mt-2 text-[19px] leading-[1.4]" style={{ fontFamily: SERIF }}>
          {d.text}
        </p>
        <p className="mt-2 text-xs text-muted-foreground">om {d.point.title.toLowerCase()}</p>
      </div>
      <div className="mt-3 flex items-center gap-3 border-t bg-muted/40 px-4 py-3">
        <Stamp got={d.got} />
        <div className="min-w-0 flex-1 text-[13px] leading-snug">
          <b className="block text-[15px] tabular-nums">
            {d.votesFor} mot {d.votesAgainst}
          </b>
          <span className="text-muted-foreground">
            {d.got ? "Fick igenom det" : "Fick inte igenom det"}
            {Math.abs(d.votesFor - d.votesAgainst) <= 5 && ", knappt"}
          </span>
        </div>
        <Hemicycle point={d.point} size={92} labels={false} invert={!d.government} />
      </div>
    </article>
  )
}

function Back({ c }: { c: Case }) {
  return (
    <div className="flex h-11 items-center px-2 text-primary">
      <ChevronLeftIcon className="size-6" />
      <span className="text-[15px]">Ärenden</span>
      <span className="ml-auto text-xs text-muted-foreground">{c.bet}</span>
    </div>
  )
}

/* =====================================================================
 * F2 · Berättelsen: four beats, one idea each, swiped like stories.
 * ===================================================================== */

const BEATS = 4

function Beat({
  i,
  c,
  children,
  tone = "light",
}: {
  i: number
  c: Case
  children: ReactNode
  tone?: "light" | "dark"
}) {
  return (
    <div
      className={cn(
        "flex min-h-[800px] flex-col px-6 pt-4 pb-8",
        tone === "dark" ? "bg-[#14161a] text-white" : "bg-card"
      )}
    >
      <div className="flex gap-1">
        {Array.from({ length: BEATS }, (_, j) => (
          <span
            key={j}
            className={cn(
              "h-1 flex-1 rounded-full",
              j <= i ? (tone === "dark" ? "bg-white" : "bg-foreground") : tone === "dark" ? "bg-white/25" : "bg-foreground/15"
            )}
          />
        ))}
      </div>
      <p className={cn("mt-3 text-xs", tone === "dark" ? "text-white/60" : "text-muted-foreground")}>
        {c.headline}
      </p>
      <div className="flex flex-1 flex-col">{children}</div>
      <p
        className={cn(
          "flex items-center justify-end gap-1 text-sm font-medium",
          tone === "dark" ? "text-white/70" : "text-primary"
        )}
      >
        {i < BEATS - 1 ? "Tryck för nästa" : "Läs hela beslutet"} <ChevronRightIcon className="size-4" />
      </p>
    </div>
  )
}

export function StoryBeats({ c, beat }: { c: Case; beat: number }) {
  const p = focusPoint(c)
  const d = demands(c).find((x) => x.point === p)
  if (!p || !d) return null
  const others = d.government ? partiesVoting(p, "Nej") : partiesVoting(p, "Ja")
  const res = c.report.reservations.find((r) => r.nr === p.against?.nr && r.punkt === p.punkt)

  if (beat === 0)
    return (
      <Beat i={0} c={c}>
        <p className="mt-16 text-[13px] font-semibold text-muted-foreground">Frågan</p>
        <h2 className="mt-3 text-[32px] leading-[1.15] font-semibold text-balance" style={{ fontFamily: SERIF }}>
          {d.government ? "Ska regeringens förslag bli lag?" : `Ska riksdagen säga ja till det ${andList(d.askers)} vill?`}
        </h2>
        <p className="mt-5 text-[19px] leading-[1.5] text-foreground/80" style={{ fontFamily: SERIF }}>
          {d.text}
        </p>
        <span className="mt-6 flex items-center gap-2 text-sm text-muted-foreground">
          <Askers d={d} /> {d.government ? "föreslår" : "föreslår, i en reservation"}
        </span>
      </Beat>
    )

  if (beat === 1)
    return (
      <Beat i={1} c={c}>
        <p className="mt-16 text-[13px] font-semibold text-muted-foreground">Två svar</p>
        <div className="mt-4 flex flex-col gap-4">
          <Side label="Ja" parties={d.backers} text={d.text} />
          <p className="text-center text-sm font-semibold text-muted-foreground">eller</p>
          <Side
            label="Nej"
            parties={others}
            text={
              d.government
                ? (res?.quote && trimQuote(res.quote)) ?? "Avslå förslaget."
                : lead(parseProposal(p.proposal).prose[0] ?? "Låt det vara som det är.")[0]!
            }
          />
        </div>
      </Beat>
    )

  if (beat === 2)
    return (
      <Beat i={2} c={c} tone="dark">
        <p className="mt-16 text-[13px] font-semibold text-white/60">Kammaren röstade</p>
        <div className="mt-6 flex justify-center">
          <Hemicycle point={p} size={330} invert={!d.government} />
        </div>
        <p className="mt-6 text-center text-[64px] leading-none font-black tracking-tight tabular-nums">
          {d.votesFor}
          <span className="px-2 text-white/40">–</span>
          {d.votesAgainst}
        </p>
        <p className="mt-3 text-center text-lg">
          {d.got ? "Ja. " : "Nej. "}
          <span className="text-white/70">
            {d.government ? "Regeringen" : andList(d.askers)} {d.got ? "fick" : "fick inte"} igenom det.
          </span>
        </p>
        <Legend dark />
      </Beat>
    )

  const deciding = p.outcome?.deciding ?? []
  const why = c.why.filter((w) => w.punkt === p.punkt)
  return (
    <Beat i={3} c={c}>
      <p className="mt-16 text-[13px] font-semibold text-muted-foreground">Därför</p>
      <div className="mt-5 flex justify-center">
        <Hemicycle point={p} size={300} invert={!d.government} focus={deciding.length ? deciding : p.outcome?.abstentionDeciding} />
      </div>
      <p className="mt-5 text-[22px] leading-[1.35] font-semibold" style={{ fontFamily: SERIF }}>
        {deciding.length
          ? `${andList(deciding)} avgjorde. Om ett av partierna hade röstat tvärtom hade svaret blivit ${d.got ? "nej" : "ja"}.`
          : `${andList(p.outcome?.coalition ?? [])} röstade tillsammans, och det räckte.`}
      </p>
      {why.map((w) => (
        <p key={w.text} className="mt-3 text-[15px] leading-[1.5] text-foreground/75">
          {w.text}
        </p>
      ))}
    </Beat>
  )
}

function Side({ label, parties, text }: { label: "Ja" | "Nej"; parties: string[]; text: string }) {
  return (
    <div className={cn("rounded-3xl p-4", label === "Ja" ? "bg-vote-ja/10" : "bg-vote-nej/10")}>
      <p className="flex items-center gap-2">
        <Stamp got={label === "Ja"} />
        <span className="flex flex-wrap gap-1">
          {parties.map((x) => (
            <PartyChip key={x} code={x} />
          ))}
        </span>
      </p>
      <p className="mt-3 text-[17px] leading-[1.45]" style={{ fontFamily: SERIF }}>
        {text}
      </p>
    </div>
  )
}

function Legend({ dark }: { dark?: boolean }) {
  return (
    <p className={cn("mt-4 flex justify-center gap-3 text-xs", dark ? "text-white/60" : "text-muted-foreground")}>
      {(
        [
          ["För", "var(--vote-ja)"],
          ["Emot", "var(--vote-nej)"],
          ["Avstod", "var(--vote-avstar)"],
          ["Borta", "var(--vote-franvarande)"],
        ] as const
      ).map(([l, c]) => (
        <span key={l} className="flex items-center gap-1">
          <span className="size-2 rounded-full" style={{ background: c }} /> {l}
        </span>
      ))}
    </p>
  )
}

/* =====================================================================
 * F3 · Blindtest: read the two answers without party names, pick one,
 * then see whose words they were and how the chamber went.
 * ===================================================================== */

export function Blindtest({ c, revealed: initial = false }: { c: Case; revealed?: boolean }) {
  const p = focusPoint(c)
  const d = demands(c).find((x) => x.point === p)
  const [pick, setPick] = useState<"A" | "B" | null>(initial ? "A" : null)
  if (!p || !d) return null
  const others = d.government ? partiesVoting(p, "Nej") : partiesVoting(p, "Ja")
  const res = c.report.reservations.find((r) => r.nr === p.against?.nr && r.punkt === p.punkt)
  const B = d.government
    ? (res?.quote && trimQuote(res.quote)) ?? "Avslå förslaget."
    : lead(parseProposal(p.proposal).prose[0] ?? "Låt det vara som det är, och säg nej till förslaget.")[0]!
  const options = [
    { key: "A" as const, text: d.text, parties: d.backers, won: d.got, votes: d.votesFor },
    { key: "B" as const, text: B, parties: others, won: !d.got, votes: d.votesAgainst },
  ]
  return (
    <div className="min-h-[812px] bg-[#f6f5f2]">
      <Back c={c} />
      <div className="px-5 pt-2">
        <p className="flex items-center gap-1.5 text-[13px] font-semibold text-muted-foreground">
          <EyeIcon className="size-4" /> {pick ? "Avslöjat" : "Utan partinamn"}
        </p>
        <h1 className="mt-1 text-[24px] leading-[1.2] font-bold text-balance">{p.title}</h1>
        <p className="mt-1 text-[15px] text-muted-foreground">
          {pick ? "Så här låg det till." : "Vilket svar håller du med om?"}
        </p>
      </div>
      <div className="mt-4 flex flex-col gap-3 px-3">
        {options.map((o) => (
          <button
            key={o.key}
            type="button"
            onClick={() => setPick(o.key)}
            className={cn(
              "rounded-3xl bg-card p-4 text-left shadow-[0_1px_2px_rgb(0_0_0/0.06)] transition",
              pick === o.key && "ring-2 ring-primary"
            )}
          >
            <p className="flex items-center gap-2 text-[13px] font-semibold text-muted-foreground">
              <span className="grid size-6 place-items-center rounded-full bg-foreground text-xs text-background">
                {o.key}
              </span>
              {pick === o.key && "Ditt val"}
              {pick && (
                <span className="ml-auto flex gap-1">
                  {o.parties.map((x) => (
                    <PartyChip key={x} code={x} size="sm" />
                  ))}
                </span>
              )}
            </p>
            <p className="mt-2 text-[18px] leading-[1.45]" style={{ fontFamily: SERIF }}>
              {o.text}
            </p>
            {pick && (
              <p className="mt-3 flex items-center gap-2 border-t pt-3 text-sm">
                <b className="tabular-nums">{o.votes} röster</b>
                <span className={cn("ml-auto font-semibold", o.won ? "text-vote-ja" : "text-muted-foreground")}>
                  {o.won ? "Vann" : "Förlorade"}
                </span>
              </p>
            )}
          </button>
        ))}
      </div>
      {pick && (
        <div className="mt-4 flex flex-col items-center px-5 pb-8">
          <Hemicycle point={p} size={300} invert={!d.government} />
          <Legend />
          <p className="mt-4 text-center text-[15px] leading-[1.5]">
            Du höll med <b>{andList(options.find((o) => o.key === pick)!.parties)}</b>.
          </p>
        </div>
      )}
    </div>
  )
}
