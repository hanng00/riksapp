import { useMemo } from "react"
import type { DebateVote, VoteChoice } from "@workspace/shared"

import { PARTY_ORDER, VOTES, voteColor } from "@/lib/riksdag"

const ROWS = 8
const INNER = 0.38

interface Seat {
  x: number
  y: number
  angle: number
}

/** Seat positions for n seats in concentric half-rings, left to right. */
function layout(n: number): Seat[] {
  const radii = Array.from(
    { length: ROWS },
    (_, i) => INNER + ((1 - INNER) * i) / (ROWS - 1)
  )
  const sum = radii.reduce((a, b) => a + b, 0)
  const perRow = radii.map((r) => Math.round((n * r) / sum))
  perRow[ROWS - 1]! += n - perRow.reduce((a, b) => a + b, 0)

  const seats: Seat[] = []
  radii.forEach((r, row) => {
    const k = perRow[row]!
    for (let j = 0; j < k; j++) {
      const angle = Math.PI * (1 - (k === 1 ? 0.5 : j / (k - 1)))
      seats.push({ x: r * Math.cos(angle), y: r * Math.sin(angle), angle })
    }
  })
  // Sweeping by angle fills the chamber in wedges, one party after another.
  return seats.sort((a, b) => b.angle - a.angle)
}

/** One vote per seat: parties in seating order, each party's votes grouped. */
function votesBySeat(vote: DebateVote): VoteChoice[] {
  const parties = [
    ...PARTY_ORDER.filter((p) => vote.byParty[p]),
    ...Object.keys(vote.byParty).filter((p) => !PARTY_ORDER.includes(p)),
  ]
  return parties.flatMap((p) =>
    VOTES.flatMap(({ choice }) =>
      Array<VoteChoice>(vote.byParty[p]?.[choice] ?? 0).fill(choice)
    )
  )
}

/**
 * The chamber as 349 seats, each coloured by how its member voted. The
 * signature view of RiksApp: a debate's "reactions", seen all at once.
 */
export function Hemicycle({ vote }: { vote: DebateVote }) {
  const seats = useMemo(() => votesBySeat(vote), [vote])
  const positions = useMemo(() => layout(seats.length), [seats.length])
  const dot = 0.043

  const summary = VOTES.map(
    ({ choice }) => `${choice}: ${vote.totals[choice] ?? 0}`
  ).join(", ")

  return (
    <svg
      viewBox="-1.04 -1.04 2.08 1.08"
      className="mx-auto w-full max-w-sm"
      role="img"
      aria-label={`Omröstning. ${summary}`}
    >
      {positions.map((p, i) => (
        <circle
          key={i}
          cx={p.x}
          cy={-p.y}
          r={dot / 2}
          fill={voteColor(seats[i]!)}
        />
      ))}
    </svg>
  )
}
