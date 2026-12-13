import { useEffect, useState } from "react"
import {
  outcomeSentence,
  partyLine,
  type CasePoint,
  type VoteChoice,
} from "@workspace/shared"
import { cn } from "@workspace/ui/lib/utils"

import { PartyFaces } from "@/components/PartyFaces"
import { Term } from "@/components/Term"
import { VoteMembers } from "@/features/case/VoteMembers"
import { excerpt, formatNumber, voteColor } from "@/lib/riksdag"

type Choice = Exclude<VoteChoice, "Frånvarande">

const stored = (key: string): Choice | null => {
  const v = localStorage.getItem(key)
  return v === "Ja" || v === "Nej" || v === "Avstår" ? v : null
}

/**
 * One point of a report as a poll. Answering is optional: "Hur hade du
 * röstat?" invites you in, "Visa resultat" lets you skip straight to how the
 * chamber voted. Your answer stays on this device only.
 */
export function PollCard({
  caseId,
  point,
  of,
}: {
  caseId: string
  point: CasePoint
  /** How many points the report has. */
  of: number
}) {
  const key = `riksapp:poll:${caseId}:${point.punkt}`
  const [answer, setAnswer] = useState<Choice | null>(() => stored(key))
  const [revealed, setRevealed] = useState(false)
  const [proposalOpen, setProposalOpen] = useState(false)
  const showResult = answer !== null || revealed

  const choose = (c: Choice | null) => {
    if (c) localStorage.setItem(key, c)
    else localStorage.removeItem(key)
    setAnswer(c)
  }

  const reservation = point.against
  const options: { choice: Choice; label: string; detail: string }[] = [
    {
      choice: "Ja",
      label: "Ja · Utskottets förslag",
      detail: excerpt(point.proposal, 110),
    },
    {
      choice: "Nej",
      label: reservation ? `Nej · Reservation ${reservation.nr}` : "Nej",
      detail: reservation
        ? `Partiernas eget förslag (${reservation.parties.join(", ")})`
        : "Mot utskottets förslag",
    },
    { choice: "Avstår", label: "Avstår", detail: "Varken ja eller nej" },
  ]

  // Each party under the option most of its members chose.
  const partiesFor = (c: Choice) =>
    point.byParty
      .filter((p) => p.party !== "-" && partyLine(p) === c)
      .map((p) => p.party)
  const total = (c: Choice) => point.totals[c] ?? 0
  const present = total("Ja") + total("Nej") + total("Avstår")

  return (
    <article
      id={`punkt-${point.punkt}`}
      className="mt-2 scroll-mt-4 rounded-2xl bg-card p-4 shadow-card"
    >
      <p className="text-caption text-muted-foreground">
        Talmannen · Omröstning
      </p>
      <p className="mt-1 text-caption2 font-semibold tracking-wide text-paper-ink uppercase">
        <Term word="punkt">Punkt</Term> {point.punkt} av {of}
      </p>
      <h3 className="text-headline">{point.title}</h3>

      <p className="mt-1 text-subhead text-muted-foreground">
        <Term word="utskottets förslag">Utskottets förslag</Term>
        {reservation && (
          <>
            {" "}
            mot <Term word="reservation">reservation</Term> {reservation.nr} (
            {reservation.parties.join(", ")})
          </>
        )}
        .{" "}
        <button
          type="button"
          onClick={() => setProposalOpen(!proposalOpen)}
          className="text-primary"
        >
          {proposalOpen ? "Dölj förslaget" : "Läs förslaget"}
        </button>
      </p>
      {proposalOpen && (
        <p className="mt-2 animate-in rounded-lg bg-muted p-2.5 text-subhead duration-200 fade-in-0 slide-in-from-top-1">
          {point.proposal}
        </p>
      )}

      {point.preliminary.map((round, i) => {
        const [a, b] = [...round.options].sort((x, y) => y.votes - x.votes)
        return (
          <p key={i} className="mt-2 text-subhead">
            Först röstade kammaren om vilken reservation som fick möta utskottet
            (<Term word="förberedande votering">förberedande votering</Term>):{" "}
            <b className="font-semibold">
              {round.winner ?? a?.label} vann
              {b && ` över ${b.label}`}, {a?.votes}–{b?.votes}
            </b>
            .
          </p>
        )
      })}

      {!showResult ? (
        <fieldset className="mt-3">
          <legend className="text-subhead text-muted-foreground">
            Vilket alternativ håller du med?
          </legend>
          <div className="mt-2 flex flex-col gap-2">
            {options.map((o) => (
              <button
                key={o.choice}
                type="button"
                onClick={() => choose(o.choice)}
                className="press flex items-center gap-3 rounded-xl border px-3 py-2.5 text-left hover:bg-muted"
              >
                <span
                  aria-hidden
                  className="size-5 shrink-0 rounded-full border-2 border-muted-foreground/50"
                />
                <span className="min-w-0">
                  <span className="block font-semibold">{o.label}</span>
                  <span className="block text-subhead text-muted-foreground">
                    {o.detail}
                  </span>
                </span>
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => setRevealed(true)}
            className="mt-2 min-h-11 text-subhead text-primary"
          >
            Visa resultat utan att svara
          </button>
        </fieldset>
      ) : (
        <div className="mt-3 flex animate-in flex-col gap-3 duration-300 fade-in-0">
          {point.voted && present === 0 && (
            <p className="rounded-lg bg-muted p-2.5 text-subhead text-muted-foreground">
              Hur ledamöterna röstade läses in i natt.
            </p>
          )}
          {present > 0 &&
            options.map((o) => {
              const n = total(o.choice)
              const parties = partiesFor(o.choice)
              return (
                <div key={o.choice}>
                  <p className="flex items-center gap-2 text-subhead">
                    <span className="flex-1 font-medium">{o.label}</span>
                    {answer === o.choice && (
                      <span className="rounded bg-accent px-1.5 text-caption2 font-bold text-primary">
                        DU
                      </span>
                    )}
                    <b className="tabular-nums">
                      <CountUp to={n} />
                    </b>
                  </p>
                  <div className="mt-1 h-2 overflow-hidden rounded-full bg-muted">
                    <div
                      className="animate-grow-x h-full rounded-full"
                      style={{
                        width: `${present ? (n / present) * 100 : 0}%`,
                        backgroundColor: voteColor(o.choice),
                      }}
                    />
                  </div>
                  {parties.length > 0 && (
                    <p className="mt-1 flex items-center gap-2 text-caption text-muted-foreground">
                      <PartyFaces parties={parties} />
                      {parties.join(", ")}
                    </p>
                  )}
                </div>
              )
            })}
          <p className={cn("text-subhead font-semibold")}>
            {point.winner === "utskottet"
              ? "Utskottets förslag vann."
              : point.winner
                ? `${reservation ? `Reservation ${reservation.nr}` : "Reservationen"} vann.`
                : ""}
          </p>
          <Footnotes
            point={point}
            onUndo={answer ? () => choose(null) : undefined}
          />
        </div>
      )}
    </article>
  )
}

function Footnotes({
  point,
  onUndo,
}: {
  point: CasePoint
  onUndo?: () => void
}) {
  const [notesOpen, setNotesOpen] = useState(false)
  const [membersOpen, setMembersOpen] = useState(false)
  const absent = point.totals.Frånvarande ?? 0
  const outcome = outcomeSentence(point.outcome)
  return (
    <div className="text-caption text-muted-foreground">
      {point.margin && (
        <p className="mb-1 text-subhead text-foreground">
          {point.margin.margin === 0
            ? "Lika många röstade ja som nej."
            : `Avgjordes med ${formatNumber(point.margin.margin)} ${point.margin.margin === 1 ? "rösts" : "rösters"} marginal.`}
          {point.margin.absentCouldChange &&
            ` De ${formatNumber(absent)} frånvarande hade kunnat ändra utfallet.`}
        </p>
      )}
      {outcome && (
        <p className="mb-1 text-subhead text-foreground">{outcome}</p>
      )}
      <p className="flex flex-wrap items-center gap-x-1">
        <span>{formatNumber(absent)} frånvarande</span>
        {point.voteId && (
          <>
            ·
            <button
              type="button"
              onClick={() => setMembersOpen(!membersOpen)}
              className="underline decoration-dotted underline-offset-2"
            >
              {membersOpen ? "Dölj röster" : "Se röster"}
            </button>
          </>
        )}
        {point.notes.length > 0 && (
          <>
            ·
            <button
              type="button"
              onClick={() => setNotesOpen(!notesOpen)}
              className="underline decoration-dotted underline-offset-2"
            >
              {point.notes.length === 1
                ? "en anmälan om fel knapp"
                : `${point.notes.length} anmälningar om fel knapp`}
            </button>
          </>
        )}
        {onUndo && (
          <button
            type="button"
            onClick={onUndo}
            className="ml-auto min-h-8 text-subhead text-primary"
          >
            Ändra mitt svar
          </button>
        )}
      </p>
      {notesOpen && (
        <ul className="mt-1 animate-in list-disc pl-4 duration-200 fade-in-0 slide-in-from-top-1">
          {point.notes.map((n) => (
            <li key={n}>{n}</li>
          ))}
        </ul>
      )}
      {membersOpen && point.voteId && <VoteMembers voteId={point.voteId} />}
    </div>
  )
}

/** A number that counts up from 0 when it first shows, like a result coming in. */
function CountUp({ to, ms = 600 }: { to: number; ms?: number }) {
  const [n, setN] = useState(() =>
    matchMedia("(prefers-reduced-motion: reduce)").matches ? to : 0
  )
  useEffect(() => {
    const start = performance.now()
    let frame = requestAnimationFrame(function tick(now) {
      const t = Math.min(1, (now - start) / ms)
      setN(Math.round(to * (1 - (1 - t) ** 3)))
      if (t < 1) frame = requestAnimationFrame(tick)
    })
    return () => cancelAnimationFrame(frame)
  }, [to, ms])
  return formatNumber(n)
}
