import { useState } from "react"
import type { DebateVote, Reaction } from "@workspace/shared"
import { cn } from "@workspace/ui/lib/utils"

import { PARTY_ORDER, VOTE_EMOJI, VOTES } from "@/lib/riksdag"

/** Points shown before "show all": most reports are decided in a few. */
const FIRST = 3

interface VoteCardProps {
  votes: DebateVote[]
  /** The phone owner's votes on this report. */
  mine: Reaction[]
  ownerParty: string
}

/**
 * How the chamber reacted to the debate: a tally per point, the owner's own
 * reaction beside it, and the party breakdown for whoever wants it.
 */
export function VoteCard({ votes, mine, ownerParty }: VoteCardProps) {
  const own = new Map(mine.map((r) => [r.punkt, r]))
  const [all, setAll] = useState(votes.length <= FIRST + 1)
  const [open, setOpen] = useState<string>()
  const shown = all
    ? votes
    : votes.filter((v, i) => i < FIRST || own.get(v.punkt)?.rebel)

  return (
    <section className="rounded-[18px] border bg-muted px-3.5 py-3">
      <h2 className="text-[15px] font-semibold">
        📊{" "}
        {votes.length === 1 ? "En omröstning" : `${votes.length} omröstningar`}
      </h2>
      <p className="text-xs text-muted-foreground">
        👍 ja till utskottets förslag, 👎 nej, 🤷 avstod, 💤 frånvarande
      </p>

      <ul className="mt-2">
        {shown.map((v) => {
          const r = own.get(v.punkt)
          const expanded = open === v.punkt
          return (
            <li key={v.punkt} className="border-t first:border-t-0">
              <button
                type="button"
                aria-expanded={expanded}
                onClick={() => setOpen(expanded ? undefined : v.punkt)}
                className={cn(
                  "-mx-2 flex w-[calc(100%+1rem)] items-baseline gap-2 rounded-lg px-2 py-1.5 text-left text-sm",
                  r?.rebel && "bg-highlight"
                )}
              >
                <span className="w-16 shrink-0">Punkt {v.punkt}</span>
                <span className="flex flex-1 gap-2.5 text-xs text-muted-foreground tabular-nums">
                  {VOTES.filter(({ choice }) => v.totals[choice]).map(
                    ({ choice }) => (
                      <span key={choice}>
                        {VOTE_EMOJI[choice]} {v.totals[choice]}
                      </span>
                    )
                  )}
                </span>
                {r && (
                  <span
                    className="shrink-0 whitespace-nowrap"
                    title={`Du: ${r.vote}. ${ownerParty}: ${r.partyLine ?? "–"}`}
                  >
                    Du {VOTE_EMOJI[r.vote]}
                    {r.rebel && r.partyLine && (
                      <span className="text-muted-foreground">
                        {" "}
                        · {ownerParty} {VOTE_EMOJI[r.partyLine]}
                      </span>
                    )}
                  </span>
                )}
              </button>
              {expanded && <ByParty vote={v} />}
            </li>
          )
        })}
      </ul>

      {!all && (
        <button
          type="button"
          onClick={() => setAll(true)}
          className="mt-1 min-h-8 text-[13px] text-primary"
        >
          Visa alla {votes.length} punkter
        </button>
      )}
    </section>
  )
}

function ByParty({ vote }: { vote: DebateVote }) {
  const parties = PARTY_ORDER.filter((p) => vote.byParty[p])
  return (
    <table className="mb-2 w-full text-xs tabular-nums">
      <thead className="text-muted-foreground">
        <tr>
          <th className="py-1 text-left font-normal">Parti</th>
          {VOTES.map(({ choice }) => (
            <th key={choice} className="text-right font-normal">
              {VOTE_EMOJI[choice]}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {parties.map((p) => (
          <tr key={p} className="border-t">
            <td className="py-1">{p === "-" ? "Vilde" : p}</td>
            {VOTES.map(({ choice }) => (
              <td key={choice} className="text-right">
                {vote.byParty[p]![choice] ?? 0}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  )
}
