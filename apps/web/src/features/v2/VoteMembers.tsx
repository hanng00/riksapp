import { useQuery } from "@tanstack/react-query"
import {
  correctionOf,
  readCorrections,
  type VoteChoice,
} from "@workspace/shared"

import { queries } from "@/lib/queries"
import { party, voteColor } from "@/lib/riksdag"

const verb: Record<VoteChoice, string> = {
  Ja: "ja",
  Nej: "nej",
  Avstår: "avstod",
  Frånvarande: "frånvarande",
}

/** What a member who was recorded wrong wanted to do. */
const wanted: Record<VoteChoice, string> = {
  Ja: "ville rösta ja",
  Nej: "ville rösta nej",
  Avstår: "ville avstå",
  Frånvarande: "ville inte delta",
}

/**
 * "Se röster": every member's vote, party by party. Whoever voted against
 * their party's line is listed first, with what they voted. Members who
 * reported in the protocol (`notes`) that they were recorded wrong are
 * told as that, not as breaking the line.
 */
export function VoteMembers({
  voteId,
  notes,
}: {
  voteId: string
  notes: string[]
}) {
  const vote = useQuery(queries.vote(voteId))
  if (vote.isPending)
    return <p className="mt-2 text-xs text-muted-foreground">Hämtar röster …</p>
  if (vote.isError)
    return (
      <p className="mt-2 text-xs text-muted-foreground">
        Rösterna för den här omröstningen är inte inlästa än.
      </p>
    )
  const { corrections } = readCorrections(notes)
  return (
    <div className="mt-2 flex animate-in flex-col gap-3 duration-300 fade-in-0 slide-in-from-top-1">
      {vote.data.parties.map((p) => {
        const meta = party(p.party)
        const members = p.members.map((m) => ({
          ...m,
          correction: correctionOf(corrections, { ...m, party: p.party }),
        }))
        const broke = members.filter((m) => m.deviated && !m.correction).length
        const corrected = members.filter((m) => m.correction).length
        return (
          <section key={p.party}>
            <h4 className="flex items-center gap-2 text-xs font-semibold">
              <span
                aria-hidden
                className="size-2.5 rounded-full"
                style={{ backgroundColor: meta.color }}
              />
              {meta.name}
              {p.line && (
                <span className="font-normal text-muted-foreground">
                  · partiet röstade {verb[p.line]}
                  {broke > 0 && `, ${broke} bröt partilinjen`}
                  {corrected > 0 &&
                    `, ${corrected} anmälde att rösten blev fel`}
                </span>
              )}
            </h4>
            <ul className="mt-1 flex flex-wrap gap-1">
              {members.map((m) => (
                <li
                  key={m.id}
                  className={
                    m.deviated || m.correction
                      ? "rounded-full border border-foreground/40 px-2 py-0.5 text-xs font-semibold"
                      : "rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground"
                  }
                >
                  <span
                    aria-hidden
                    className="mr-1 inline-block size-1.5 rounded-full align-middle"
                    style={{ backgroundColor: voteColor(m.vote) }}
                  />
                  {m.name}
                  {m.correction
                    ? ` (${verb[m.vote]}, ${wanted[m.correction.meant]})`
                    : m.deviated && ` (${verb[m.vote]})`}
                </li>
              ))}
            </ul>
          </section>
        )
      })}
    </div>
  )
}
