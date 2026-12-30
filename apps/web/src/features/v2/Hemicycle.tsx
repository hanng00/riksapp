/**
 * The chamber as it sits: 349 seats in a half circle, parties left to right
 * in seating order, every seat coloured by how its member voted. One picture
 * holds the whole relation: party → side → vote.
 */
import type { CasePoint } from "@workspace/shared"

import { party, PARTY_ORDER } from "@/lib/riksdag"

type Vote = "Ja" | "Nej" | "Avstår" | "Frånvarande"
const ORDER: Vote[] = ["Ja", "Avstår", "Nej", "Frånvarande"]
const FILL: Record<Vote, string> = {
  Ja: "var(--vote-ja)",
  Nej: "var(--vote-nej)",
  Avstår: "var(--vote-avstar)",
  Frånvarande: "var(--vote-franvarande)",
}

interface Seat {
  x: number
  y: number
  angle: number
}

/** Seat positions for n seats in `rows` arcs, ordered left to right. */
function seats(n: number, rows: number, inner: number): Seat[] {
  const radii = Array.from(
    { length: rows },
    (_, i) => inner + ((1 - inner) * i) / (rows - 1)
  )
  const total = radii.reduce((a, r) => a + r, 0)
  const counts = radii.map((r) => Math.round((n * r) / total))
  counts[rows - 1]! += n - counts.reduce((a, c) => a + c, 0)
  const out: Seat[] = []
  radii.forEach((r, i) => {
    const k = counts[i]!
    for (let j = 0; j < k; j++) {
      const angle = Math.PI - (Math.PI * j) / (k - 1)
      out.push({ x: r * Math.cos(angle), y: r * Math.sin(angle), angle })
    }
  })
  // Left to right, then outer rows first, so each party gets a wedge.
  return out.sort((a, b) => b.angle - a.angle || b.y - a.y)
}

const CACHE = new Map<string, Seat[]>()
const layout = (n: number, rows: number) => {
  const key = `${n}:${rows}`
  if (!CACHE.has(key)) CACHE.set(key, seats(n, rows, 0.42))
  return CACHE.get(key)!
}

/**
 * The chamber parted by a vote: those who voted `left` first, then those who
 * were away or abstained, then the other side, each in seating order.
 */
function parted(p: CasePoint, left: "Ja" | "Nej") {
  const at = (v: Vote) => (v === left ? 0 : v === "Ja" || v === "Nej" ? 2 : 1)
  return members(p).sort((a, b) => at(a.vote) - at(b.vote))
}

/** Each member's vote, grouped by party in seating order. */
function members(p: CasePoint) {
  const byParty = [...p.byParty].sort(
    (a, b) => PARTY_ORDER.indexOf(a.party) - PARTY_ORDER.indexOf(b.party)
  )
  const out: { party: string; vote: Vote }[] = []
  for (const b of byParty)
    for (const v of ORDER)
      for (let i = 0; i < (b[v] ?? 0); i++)
        out.push({ party: b.party, vote: v })
  return out
}

export function Hemicycle({
  point,
  size = 320,
  labels = true,
  focus,
  invert = false,
  left,
}: {
  point: CasePoint
  size?: number
  labels?: boolean
  /** Parties to keep bright; the rest fade. */
  focus?: string[]
  /** Colour by "for the demand": a reservation's backers voted Nej. */
  invert?: boolean
  /** Seat by side instead, this one to the left, in the parties' colours. */
  left?: "Ja" | "Nej"
}) {
  const ms = left ? parted(point, left) : members(point)
  const rows = size < 120 ? 6 : 11
  const pos = layout(ms.length, rows)
  const r = size < 120 ? 0.035 : 0.028
  // Seats of the same party sit side by side, so the wedge's middle seat
  // tells where to put the party's label.
  const wedges = new Map<string, Seat[]>()
  ms.forEach((m, i) => {
    if (!wedges.has(m.party)) wedges.set(m.party, [])
    wedges.get(m.party)!.push(pos[i]!)
  })
  const pad = labels ? 0.16 : 0.04
  return (
    <svg
      viewBox={`${-1 - pad} ${-1 - pad} ${2 + 2 * pad} ${1 + pad + 0.02}`}
      width={size}
      className="block overflow-visible"
      role="img"
      aria-label={`Ja ${point.totals.Ja}, nej ${point.totals.Nej}, avstår ${point.totals.Avstår ?? 0}`}
    >
      <g transform="scale(1,-1)">
        {ms.map((m, i) => (
          <circle
            key={i}
            cx={pos[i]!.x}
            cy={pos[i]!.y}
            r={r}
            fill={
              left && (m.vote === "Ja" || m.vote === "Nej")
                ? party(m.party).color
                : FILL[
                    invert && m.vote === "Ja"
                      ? "Nej"
                      : invert && m.vote === "Nej"
                        ? "Ja"
                        : m.vote
                  ]
            }
            opacity={focus && !focus.includes(m.party) ? 0.18 : 1}
          />
        ))}
      </g>
      {labels &&
        [...wedges].map(([code, ss]) => {
          if (code === "-") return null
          const mid = ss.reduce((a, s) => a + s.angle, 0) / ss.length
          return (
            <text
              key={code}
              x={1.09 * Math.cos(mid)}
              y={-1.09 * Math.sin(mid)}
              textAnchor="middle"
              dominantBaseline="middle"
              fontSize={0.075}
              fontWeight={700}
              style={{ fill: party(code).ink }}
              opacity={focus && !focus.includes(code) ? 0.3 : 1}
            >
              {code}
            </text>
          )
        })}
    </svg>
  )
}
