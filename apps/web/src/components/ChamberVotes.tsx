import { useState } from "react"
import type { DebateVote, Reaction } from "@workspace/shared"
import { cn } from "@workspace/ui/lib/utils"

import { Hemicycle } from "@/components/Hemicycle"
import { VoteChip } from "@/components/VoteChip"
import { VOTES, formatNumber, voteColor } from "@/lib/riksdag"

interface ChamberVotesProps {
  votes: DebateVote[]
  /** The phone owner's votes on this report, by point. */
  mine: Reaction[]
  ownerName: string
}

/** How the chamber reacted: one row per point, the open one drawn as the chamber. */
export function ChamberVotes({ votes, mine, ownerName }: ChamberVotesProps) {
  const firstName = ownerName.split(" ")[0]
  const byPoint = new Map(mine.map((r) => [r.punkt, r]))
  const rebelPoint = mine.find((r) => r.rebel)?.punkt
  const [openPoint, setOpenPoint] = useState<string | undefined>(
    rebelPoint ?? votes[0]?.punkt
  )

  return (
    <section
      aria-labelledby="chamber-votes"
      className="rounded-2xl bg-card p-4 shadow-[0_1px_0.5px_rgb(26_31_41/0.08)]"
    >
      <h2 id="chamber-votes" className="text-[15px] font-semibold">
        Kammaren röstade
      </h2>
      <p className="text-[13px] text-muted-foreground">
        {votes.length === 1 ? "En omröstning" : `${votes.length} omröstningar`}{" "}
        om betänkandet.
      </p>

      <ul className="mt-3 flex flex-col divide-y">
        {votes.map((v) => {
          const own = byPoint.get(v.punkt)
          const open = v.punkt === openPoint
          return (
            <li key={v.punkt} className="py-2">
              <button
                type="button"
                aria-expanded={open}
                onClick={() => setOpenPoint(open ? undefined : v.punkt)}
                className="flex w-full items-center gap-3 rounded-md text-left"
              >
                <span className="w-16 shrink-0 text-[13px] font-semibold">
                  Punkt {v.punkt}
                </span>
                <TotalsBar vote={v} />
                {own && (
                  <VoteChip
                    vote={own.vote}
                    className={cn(own.rebel && "ring-2 ring-destructive")}
                  />
                )}
              </button>

              {open && (
                <div className="mt-3">
                  <Hemicycle vote={v} />
                  <Legend vote={v} />
                  {own && (
                    <p className="mt-2 text-center text-[13px] text-muted-foreground">
                      {own.rebel
                        ? `${firstName} röstade ${own.vote}, mot partiets ${own.partyLine}.`
                        : own.vote === "Frånvarande"
                          ? `${firstName} var inte där.`
                          : `${firstName} röstade ${own.vote}, som partiet.`}
                    </p>
                  )}
                </div>
              )}
            </li>
          )
        })}
      </ul>
    </section>
  )
}

function TotalsBar({ vote }: { vote: DebateVote }) {
  const total = VOTES.reduce(
    (n, { choice }) => n + (vote.totals[choice] ?? 0),
    0
  )
  return (
    <span
      className="flex h-2 flex-1 overflow-hidden rounded-full bg-muted"
      aria-hidden
    >
      {VOTES.map(({ choice }) => (
        <span
          key={choice}
          style={{
            width: `${(100 * (vote.totals[choice] ?? 0)) / total}%`,
            backgroundColor: voteColor(choice),
          }}
        />
      ))}
    </span>
  )
}

function Legend({ vote }: { vote: DebateVote }) {
  return (
    <dl className="mt-1 flex flex-wrap justify-center gap-x-4 gap-y-1 text-[13px]">
      {VOTES.map(({ choice, color }) => (
        <div key={choice} className="flex items-center gap-1.5">
          <span
            className="size-2.5 rounded-full"
            style={{ backgroundColor: color }}
          />
          <dt className="text-muted-foreground">{choice}</dt>
          <dd className="font-semibold tabular-nums">
            {formatNumber(vote.totals[choice] ?? 0)}
          </dd>
        </div>
      ))}
    </dl>
  )
}
