import type { Meta, StoryObj } from "@storybook/react-vite"
import { useState, type ReactNode } from "react"
import { CalendarIcon, ChevronDownIcon, FileTextIcon, PinIcon } from "lucide-react"
import { cn } from "@workspace/ui/lib/utils"
import type { Case } from "@workspace/shared"

import { Term } from "@/components/Term"
import { excerpt, formatDate } from "@/lib/riksdag"
import { mainPoint } from "@/features/v1/CaseOverview"

import { Board, caseArg, CASE_KEYS, CASES, type CaseKey, Phone } from "./kit"
import {
  inForce,
  Lead,
  MotionVerdicts,
  paragraphRole,
  Prose,
  PartyQuote,
  SERIF,
  splitSummary,
} from "./text-parts"

/**
 * The same three texts every ärende has (the decision in short, the
 * committee's proposal, the reservations' own words), set four ways.
 */
const meta: Meta<{ case: CaseKey }> = {
  title: "Läsbarhet/Samma text, fyra sätt",
  args: { case: CASE_KEYS[0] },
  argTypes: { case: caseArg },
}
export default meta

const pointOf = (c: Case) =>
  c.points.find((p) => p.voted && c.report.reservations.some((r) => r.punkt === p.punkt)) ??
  mainPoint(c) ??
  c.points[0]!

const Card = ({ children }: { children: ReactNode }) => (
  <article className="mt-3 rounded-2xl bg-card p-4 shadow-[0_1px_0.5px_rgb(0_0_0/0.08)]">
    {children}
  </article>
)

/* T0: what /v1 shows today. */
function Now({ c }: { c: Case }) {
  const p = pointOf(c)
  return (
    <div className="px-3 pb-6">
      <Card>
        <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <PinIcon className="size-3.5" /> Beslutat {c.decided && formatDate(c.decided)}
        </p>
        <h2 className="mt-1 text-[19px] leading-snug font-semibold">{c.headline}</h2>
        <p className="mt-1.5 text-[15px]">{c.summary[0]}</p>
        <p className="mt-1 text-sm text-primary">Läs mer</p>
      </Card>
      <Card>
        <p className="text-sm font-semibold">Punkt {p.punkt} · Utskottets förslag</p>
        <p className="mt-1 text-[15px] leading-snug">{excerpt(p.proposal, 220)}</p>
      </Card>
      {c.report.reservations
        .filter((r) => r.punkt === p.punkt)
        .map((r) => (
          <Card key={r.nr}>
            <p className="text-xs font-semibold">
              Reservation {r.nr} <span className="font-normal text-muted-foreground">{r.parties.join(", ")}</span>
            </p>
            <p className="mt-1 text-[15px] leading-snug">”{r.quote}”</p>
          </Card>
        ))}
    </div>
  )
}

/* T1 Rytm: no new parts, just lead sentence, line length, spacing and chips. */
function Rhythm({ c }: { c: Case }) {
  const p = pointOf(c)
  const { main, aside } = splitSummary(c.summary)
  return (
    <div className="px-3 pb-6">
      <Card>
        <p className="text-xs text-muted-foreground">
          Beslutat {c.decided && formatDate(c.decided)}
        </p>
        <h2 className="mt-1.5 text-[21px] leading-[1.25] font-bold tracking-[-0.01em] text-balance">
          {c.headline}
        </h2>
        <div className="mt-3 flex flex-col gap-3">
          <Lead text={main[0] ?? ""} />
          <Prose paras={main.slice(1)} />
        </div>
        {aside.map((t) => (
          <p key={t} className="mt-3 border-t pt-2.5 text-[13px] text-muted-foreground">
            {t}
          </p>
        ))}
      </Card>
      <Card>
        <h3 className="text-[15px] font-semibold">
          Punkt {p.punkt}: {p.title}
        </h3>
        <p className="mt-0.5 mb-2.5 text-xs text-muted-foreground">Utskottets förslag</p>
        <MotionVerdicts text={p.proposal} />
      </Card>
      <Card>
        <h3 className="mb-3 text-[15px] font-semibold">Partierna som ville annat</h3>
        <div className="flex flex-col gap-4">
          {c.report.reservations
            .filter((r) => r.punkt === p.punkt && r.quote)
            .map((r) => (
              <PartyQuote key={r.nr} parties={r.parties} text={r.quote!} title={`Reservation ${r.nr}`} />
            ))}
        </div>
      </Card>
    </div>
  )
}

/* T2 Struktur: each paragraph names its job; facts become badges. */
function Structure({ c }: { c: Case }) {
  const p = pointOf(c)
  const date = inForce(c.summary)
  const { main, aside } = splitSummary(c.summary)
  return (
    <div className="px-3 pb-6">
      <Card>
        <h2 className="text-[20px] leading-[1.25] font-bold text-balance">{c.headline}</h2>
        <div className="mt-2.5 flex flex-wrap gap-1.5">
          {c.decided && <Badge icon={<PinIcon className="size-3" />}>Beslutat {formatDate(c.decided)}</Badge>}
          {date && <Badge icon={<CalendarIcon className="size-3" />}>Gäller från {date}</Badge>}
          <Badge icon={<FileTextIcon className="size-3" />}>
            {c.points.length} {c.points.length === 1 ? "punkt" : "punkter"} · {c.report.reservations.length} reservationer
          </Badge>
        </div>
        <p className="mt-4 text-[15px] leading-[1.55]">{main[0]}</p>
        <div className="mt-3 divide-y border-y">
          {main.slice(1).map((t, i) => (
            <Fold key={t} title={paragraphRole(t, i + 1)} text={t} />
          ))}
        </div>
        {aside.length > 0 && (
          <p className="mt-3 text-xs text-muted-foreground">{aside.join(" ")}</p>
        )}
      </Card>
      <Card>
        <p className="text-xs font-semibold text-muted-foreground">
          <Term word="punkt">Punkt</Term> {p.punkt} av {c.points.length}
        </p>
        <h3 className="mb-3 text-[17px] leading-snug font-semibold">{p.title}</h3>
        <MotionVerdicts text={p.proposal} />
        <div className="mt-4 flex flex-col gap-3 border-t pt-3">
          {c.report.reservations
            .filter((r) => r.punkt === p.punkt && r.quote)
            .map((r) => (
              <PartyQuote key={r.nr} parties={r.parties} text={r.quote!} title={`ville i stället (res. ${r.nr})`} />
            ))}
        </div>
      </Card>
    </div>
  )
}

/** A paragraph behind its own heading: the heading says whether to open it. */
function Fold({ title, text }: { title: string; text: string }) {
  const [open, setOpen] = useState(false)
  return (
    <div className="py-2.5">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        className="flex w-full items-center gap-2 text-left text-sm font-semibold"
      >
        <span className="flex-1">{title}</span>
        {!open && (
          <span className="max-w-[60%] truncate font-normal text-muted-foreground">
            {text}
          </span>
        )}
        <ChevronDownIcon className={cn("size-4 text-muted-foreground transition-transform", open && "rotate-180")} />
      </button>
      {open && <p className="mt-1.5 text-[14px] leading-[1.55] text-foreground/80">{text}</p>}
    </div>
  )
}

const Badge = ({ icon, children }: { icon: ReactNode; children: ReactNode }) => (
  <span className="inline-flex h-6 items-center gap-1 rounded-full bg-muted px-2 text-xs text-foreground/80">
    {icon}
    {children}
  </span>
)

/* T3 Läsläge: prose in the phone's own serif, UI stays sans. */
function Reading({ c }: { c: Case }) {
  const p = pointOf(c)
  const { main, aside } = splitSummary(c.summary)
  return (
    <div className="bg-card px-5 pt-6 pb-8">
      <p className="text-xs text-muted-foreground">
        {c.committee} · beslutat {c.decided && formatDate(c.decided)}
      </p>
      <h2
        className="mt-2 text-[26px] leading-[1.15] font-semibold text-balance"
        style={{ fontFamily: SERIF }}
      >
        {c.headline}
      </h2>
      <p className="mt-4 text-[18px] leading-[1.55]" style={{ fontFamily: SERIF }}>
        {main[0]}
      </p>
      <Prose paras={main.slice(1)} serif className="mt-3.5" />
      {aside.length > 0 && <p className="mt-3 text-xs text-muted-foreground">{aside.join(" ")}</p>}

      <hr className="my-6" />
      <h3 className="text-[15px] font-semibold">
        Punkt {p.punkt}: {p.title}
      </h3>
      <div className="mt-3">
        <MotionVerdicts text={p.proposal} />
      </div>
      <div className="mt-5 flex flex-col gap-5">
        {c.report.reservations
          .filter((r) => r.punkt === p.punkt && r.quote)
          .map((r) => (
            <PartyQuote key={r.nr} serif parties={r.parties} text={r.quote!} title={`Reservation ${r.nr}`} />
          ))}
      </div>
    </div>
  )
}

export const SideBySide: StoryObj<{ case: CaseKey }> = {
  name: "Sida vid sida",
  render: ({ case: k }) => {
    const c = CASES[k]
    return (
      <Board>
        <Phone label="T0 · Nu (/v1)">
          <Now c={c} />
        </Phone>
        <Phone label="T1 · Rytm: ingress, luft, motioner som chips">
          <Rhythm c={c} />
        </Phone>
        <Phone label="T2 · Struktur: varje stycke säger vad det är">
          <Structure c={c} />
        </Phone>
        <Phone label="T3 · Läsläge: systemets serif för brödtext">
          <Reading c={c} />
        </Phone>
      </Board>
    )
  },
}
