import { useMemo, useState } from "react"
import { useQuery } from "@tanstack/react-query"
import type { Account, Reaction } from "@workspace/shared"
import { cn } from "@workspace/ui/lib/utils"

import { ListSkeleton } from "@/components/ListSkeleton"
import { EmptyState, ErrorState } from "@/components/States"
import { queries } from "@/lib/queries"
import {
  VOTES,
  VOTE_EMOJI,
  committee,
  formatNumber,
  formatShortDate,
  reportUrl,
} from "@/lib/riksdag"

type Filter = "all" | "rebel" | "absent"

const FILTERS: { id: Filter; label: string; keep: (r: Reaction) => boolean }[] =
  [
    { id: "all", label: "Alla", keep: () => true },
    { id: "rebel", label: "Mot partiet", keep: (r) => r.rebel },
    {
      id: "absent",
      label: "Frånvarande",
      keep: (r) => r.vote === "Frånvarande",
    },
  ]

/** "SoU24" → "Socialutskottets betänkande 24" */
function reportName(bet: string) {
  const m = /^(\D+)(\d+)$/.exec(bet)
  return m ? `${committee(m[1]!)}s betänkande ${m[2]}` : bet
}

/** Every vote the MP cast, as reactions, one row per report. */
export function VotesTab({ account, rm }: { account: Account; rm: string }) {
  const reactions = useQuery(queries.reactions(account.id, rm))
  const [filter, setFilter] = useState<Filter>("all")

  const all = useMemo(() => reactions.data ?? [], [reactions.data])
  const reports = useMemo(() => {
    const keep = FILTERS.find((f) => f.id === filter)!.keep
    return [...Map.groupBy(all.filter(keep), (r) => r.dok).values()]
  }, [all, filter])

  if (reactions.isPending) return <ListSkeleton avatar={false} />
  if (reactions.isError)
    return (
      <ErrorState error={reactions.error} onRetry={() => reactions.refetch()} />
    )
  if (all.length === 0)
    return <EmptyState title="Inga voteringar det här riksmötet" />

  const count = (id: Filter) =>
    all.filter(FILTERS.find((f) => f.id === id)!.keep).length
  const rebels = count("rebel")

  return (
    <div className="pb-6">
      <dl className="grid grid-cols-4 gap-1.5 px-4 pt-1">
        {VOTES.map(({ choice }) => (
          <div
            key={choice}
            className="rounded-2xl bg-muted px-1 py-2.5 text-center"
          >
            <dd className="text-lg leading-tight font-semibold tabular-nums">
              {VOTE_EMOJI[choice]}{" "}
              {formatNumber(all.filter((r) => r.vote === choice).length)}
            </dd>
            <dt className="text-[11px] text-muted-foreground">
              {choice.toLowerCase()}
            </dt>
          </div>
        ))}
      </dl>
      <p
        className={cn(
          "mx-4 mt-1.5 rounded-2xl px-3 py-2.5 text-sm",
          rebels ? "bg-highlight" : "bg-muted text-muted-foreground"
        )}
      >
        {rebels ? (
          <>
            Röstade <b>{rebels === 1 ? "en gång" : `${rebels} gånger`}</b>{" "}
            annorlunda än de flesta i {account.party}.
          </>
        ) : (
          `Röstade alltid som de flesta i ${account.party}.`
        )}
      </p>

      <div className="flex gap-1.5 px-4 pt-4 pb-1">
        {FILTERS.map((f) => (
          <button
            key={f.id}
            type="button"
            aria-pressed={filter === f.id}
            onClick={() => setFilter(f.id)}
            className="h-8 rounded-full border px-3 text-sm whitespace-nowrap aria-pressed:border-foreground aria-pressed:bg-foreground aria-pressed:text-background"
          >
            {f.label}{" "}
            <span className="tabular-nums opacity-60">
              {formatNumber(count(f.id))}
            </span>
          </button>
        ))}
      </div>

      {reports.length === 0 ? (
        <EmptyState
          title={
            filter === "rebel"
              ? "Röstade alltid som partiet"
              : "Aldrig frånvarande"
          }
        />
      ) : (
        <ul>
          {reports.map((points) => (
            <li key={points[0]!.dok}>
              <ReportRow points={points} />
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

const SHOWN = 8

function ReportRow({ points }: { points: Reaction[] }) {
  const { dok, bet, date } = points[0]!
  return (
    <a
      href={reportUrl(dok)}
      target="_blank"
      rel="noreferrer"
      className="flex items-center gap-3 border-b px-4 py-2.5 hover:bg-muted"
    >
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[15px]">{reportName(bet)}</span>
        <span className="text-xs text-muted-foreground">
          {formatShortDate(date)} ·{" "}
          {points.length === 1 ? "1 punkt" : `${points.length} punkter`}
        </span>
      </span>
      <span className="shrink-0 text-sm tracking-tight">
        {points.slice(0, SHOWN).map((r) => (
          <span
            key={r.punkt}
            title={`Punkt ${r.punkt}: ${r.vote}${r.rebel ? `, partiet ${r.partyLine}` : ""}`}
            className={cn(r.rebel && "rounded bg-highlight")}
          >
            {VOTE_EMOJI[r.vote]}
          </span>
        ))}
        {points.length > SHOWN && (
          <span className="text-muted-foreground">…</span>
        )}
      </span>
    </a>
  )
}
