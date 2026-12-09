import { useMemo, useState } from "react"
import { useQuery } from "@tanstack/react-query"
import type { Reaction } from "@workspace/shared"
import {
  ToggleGroup,
  ToggleGroupItem,
} from "@workspace/ui/components/toggle-group"

import { ListSkeleton } from "@/components/ListSkeleton"
import { EmptyState, ErrorState } from "@/components/States"
import { VoteChip } from "@/components/VoteChip"
import { queries } from "@/lib/queries"
import { formatNumber, formatShortDate, reportUrl } from "@/lib/riksdag"

type Filter = "all" | "rebel" | "absent"

const FILTERS: Record<Filter, (r: Reaction) => boolean> = {
  all: () => true,
  rebel: (r) => r.rebel,
  absent: (r) => r.vote === "Frånvarande",
}

const times = (n: number) => (n === 1 ? "en gång" : `${formatNumber(n)} gånger`)

/** Every vote the MP cast, with the ones against the party easy to find. */
export function VotesTab({ iid, rm }: { iid: string; rm: string }) {
  const reactions = useQuery(queries.reactions(iid, rm))
  const [filter, setFilter] = useState<Filter>("all")
  const counts = useMemo(() => {
    const all = reactions.data ?? []
    return {
      all: all.length,
      rebel: all.filter(FILTERS.rebel).length,
      absent: all.filter(FILTERS.absent).length,
    }
  }, [reactions.data])

  if (reactions.isPending) return <ListSkeleton avatar={false} />
  if (reactions.isError)
    return (
      <ErrorState error={reactions.error} onRetry={() => reactions.refetch()} />
    )
  if (counts.all === 0)
    return <EmptyState title="Inga voteringar det här riksmötet" />

  const visible = reactions.data.filter(FILTERS[filter])

  return (
    <div className="pb-6">
      <p className="px-4 pt-4 text-[15px] leading-relaxed text-pretty">
        Röstade {times(counts.all)}. Var frånvarande {times(counts.absent)} och
        gick emot partiet{" "}
        <strong className={counts.rebel ? "text-destructive" : undefined}>
          {times(counts.rebel)}
        </strong>
        .
      </p>

      <ToggleGroup
        type="single"
        value={filter}
        onValueChange={(v) => v && setFilter(v as Filter)}
        aria-label="Visa röster"
        className="sticky top-0 z-[1] flex w-full gap-1.5 bg-card/95 px-4 py-3 backdrop-blur"
      >
        <FilterItem value="all" label="Alla" count={counts.all} />
        <FilterItem value="rebel" label="Mot partiet" count={counts.rebel} />
        <FilterItem value="absent" label="Frånvarande" count={counts.absent} />
      </ToggleGroup>

      {visible.length === 0 ? (
        <EmptyState
          title={
            filter === "rebel"
              ? "Röstade alltid som partiet"
              : "Aldrig frånvarande"
          }
        />
      ) : (
        <ul className="divide-y">
          {visible.map((r) => (
            <li
              key={`${r.dok}-${r.punkt}`}
              className="flex items-center gap-3 px-4 py-2.5"
            >
              <div className="min-w-0 flex-1">
                <a
                  href={reportUrl(r.dok)}
                  target="_blank"
                  rel="noreferrer"
                  className="text-[15px] font-semibold hover:underline"
                >
                  {r.bet}, punkt {r.punkt}
                </a>
                <p className="text-[13px] text-muted-foreground">
                  {formatShortDate(r.date)}
                  {r.rebel && r.partyLine && `, partiet röstade ${r.partyLine}`}
                </p>
              </div>
              <VoteChip
                vote={r.vote}
                className={r.rebel ? "ring-2 ring-destructive" : undefined}
              />
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function FilterItem({
  value,
  label,
  count,
}: {
  value: Filter
  label: string
  count: number
}) {
  return (
    <ToggleGroupItem
      value={value}
      className="h-8 rounded-full border px-3 text-[13px] font-semibold data-[state=on]:border-transparent data-[state=on]:bg-primary data-[state=on]:text-primary-foreground"
    >
      {label}{" "}
      <span className="tabular-nums opacity-70">{formatNumber(count)}</span>
    </ToggleGroupItem>
  )
}
