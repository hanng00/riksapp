import { Link } from "@tanstack/react-router"
import type { PartyAgreement } from "@workspace/shared"

import { partiesIn, partners, percent } from "@/features/parties/agreement"
import { party } from "@/lib/riksdag"

/**
 * Every pair of parties as one cell: how often they took the same line in
 * the contested votes in view. Darker is more often.
 */
export function AgreementMatrix({
  data,
  scope,
}: {
  data: PartyAgreement
  scope: string
}) {
  const parties = partiesIn(data)
  const share = new Map(
    parties.map((p) => [
      p,
      new Map(partners(data, p, scope).map((x) => [x.party, x.share])),
    ])
  )
  // Most pairs agree 25–100 % of the time: spread that range over the shades.
  const shade = (s: number) =>
    Math.round(Math.min(1, Math.max(0, (s - 0.25) / 0.75)) * 85 + 5)
  const columns = `2.25rem repeat(${parties.length}, minmax(0, 1fr))`

  return (
    <div
      role="table"
      aria-label="Hur ofta partierna röstade likadant"
      className="px-4 pb-2"
    >
      <div
        role="row"
        className="grid gap-0.5"
        style={{ gridTemplateColumns: columns }}
      >
        <span role="columnheader" />
        {parties.map((p) => (
          <span
            key={p}
            role="columnheader"
            title={party(p).name}
            className="pb-1 text-center text-[11px] font-semibold"
            style={{ color: party(p).ink }}
          >
            {p}
          </span>
        ))}
      </div>
      {parties.map((row) => (
        <div
          key={row}
          role="row"
          className="mt-0.5 grid gap-0.5"
          style={{ gridTemplateColumns: columns }}
        >
          <Link
            role="rowheader"
            to="/partier/$parti"
            params={{ parti: row }}
            title={party(row).name}
            className="press grid place-items-center text-[11px] font-semibold"
            style={{ color: party(row).ink }}
          >
            {row}
          </Link>
          {parties.map((col) => {
            const s = row === col ? null : share.get(row)?.get(col)
            return (
              <span
                key={col}
                role="cell"
                title={
                  s === undefined || s === null
                    ? undefined
                    : `${row} och ${col}: samma linje i ${percent(s)} av voteringarna`
                }
                className="grid aspect-square place-items-center rounded-md text-[11px] tabular-nums"
                style={
                  s === null
                    ? { backgroundColor: "var(--muted)" }
                    : s === undefined
                      ? undefined
                      : {
                          backgroundColor: `color-mix(in oklab, var(--primary) ${shade(s)}%, var(--muted))`,
                          color: shade(s) > 50 ? "white" : undefined,
                        }
                }
              >
                {s === null || s === undefined ? "" : Math.round(s * 100)}
              </span>
            )
          })}
        </div>
      ))}
      <p className="mt-2 text-xs text-muted-foreground">
        Procent av de omstridda voteringarna där båda partierna röstade
        likadant.
      </p>
    </div>
  )
}
