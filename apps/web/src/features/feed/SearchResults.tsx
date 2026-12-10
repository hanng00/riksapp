import { useQuery } from "@tanstack/react-query"
import { ftsQuery } from "@workspace/shared"

import { ListSkeleton } from "@/components/ListSkeleton"
import { EmptyState, ErrorState } from "@/components/States"
import { FeedRow } from "@/features/feed/FeedRow"
import { queries } from "@/lib/queries"

/** Search hits, cases first, then questions. */
export function SearchResults({ q }: { q: string }) {
  const searchable = ftsQuery(q) !== null
  const hits = useQuery({ ...queries.search(q), enabled: searchable })

  if (!searchable) return <EmptyState title="Skriv minst tre bokstäver" />
  if (hits.isPending) return <ListSkeleton rows={4} />
  if (hits.isError)
    return <ErrorState error={hits.error} onRetry={() => hits.refetch()} />
  if (hits.data.length === 0)
    return (
      <EmptyState title={`Inget om ”${q}”`}>
        Sökningen täcker ärenden, propositioner, interpellationer och skriftliga
        frågor sedan 2024.
      </EmptyState>
    )

  // Chunked by what you can open: cases first, then questions.
  const groups = [
    {
      title: "Ärenden",
      items: hits.data.filter((h) => h.kind === "bet" || h.kind === "prop"),
    },
    {
      title: "Frågor och interpellationer",
      items: hits.data.filter((h) => h.kind === "fr" || h.kind === "ip"),
    },
  ].filter((g) => g.items.length)

  return groups.map((g) => (
    <section key={g.title} aria-label={g.title}>
      <h2 className="px-4 pt-4 pb-1 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
        {g.title}
      </h2>
      <ul>
        {g.items.map((item) => (
          <li key={item.id}>
            <FeedRow item={item} />
          </li>
        ))}
      </ul>
    </section>
  ))
}
