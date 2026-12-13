import { useQuery } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import { GavelIcon } from "lucide-react"
import { ftsQuery, shortDay, type FeedItem } from "@workspace/shared"

import { ListSkeleton } from "@/components/ListSkeleton"
import { EmptyState, ErrorState } from "@/components/States"
import { queries } from "@/lib/queries"

const today = () => new Date().toLocaleDateString("sv-SE")

/** Where a report stands, from its dates alone. */
const stateOf = (i: FeedItem) =>
  i.done && i.done <= today()
    ? `Beslutat ${shortDay(i.done)}`
    : i.done
      ? `Utskottets förslag klart · röstas ${shortDay(i.done)}`
      : "Utskottets förslag klart"

/** Search, over the same index as the current app; ärenden open in v1. */
export function SearchPane({ q }: { q: string }) {
  const searchable = ftsQuery(q) !== null
  const hits = useQuery({ ...queries.search(q), enabled: searchable })

  if (!q)
    return (
      <EmptyState title="Sök bland ärendena">
        Ett ord räcker, t.ex. abort, gårdsförsäljning eller kärnkraft.
      </EmptyState>
    )
  if (!searchable) return <EmptyState title="Skriv minst tre bokstäver" />
  if (hits.isPending) return <ListSkeleton rows={4} />
  if (hits.isError)
    return <ErrorState error={hits.error} onRetry={() => hits.refetch()} />
  const reports = hits.data.filter((h) => h.kind === "bet")
  if (reports.length === 0)
    return (
      <EmptyState title={`Inget ärende om ”${q}”`}>
        Sökningen täcker riksdagens ärenden sedan 2024.
      </EmptyState>
    )

  return reports.map((h) => (
    <Link
      key={h.id}
      to="/v1/arende/$dokId"
      params={{ dokId: h.id }}
      className="press flex min-h-[64px] items-center gap-3 px-4 py-2 hover:bg-muted data-[status=active]:bg-muted"
    >
      <span className="grid size-11 shrink-0 place-items-center rounded-full bg-riksdag text-white">
        <GavelIcon className="size-5" />
      </span>
      <span className="-mb-2 min-w-0 flex-1 self-stretch border-b pb-2">
        <span className="block truncate text-subhead font-semibold">
          {h.preview || h.title}
        </span>
        <span className="line-clamp-2 text-subhead text-muted-foreground">
          {stateOf(h)}
        </span>
      </span>
    </Link>
  ))
}
