import { useQuery } from "@tanstack/react-query"
import { Link, useSearch } from "@tanstack/react-router"

import { ListSkeleton } from "@/components/ListSkeleton"
import { EmptyState, ErrorState } from "@/components/States"
import { FeedRow } from "@/features/feed/FeedRow"
import { StoriesBar } from "@/features/feed/StoriesBar"
import { ChipNav, chipClass } from "@/layout/SidebarHeader"
import { queries } from "@/lib/queries"
import type { FeedKind } from "@/lib/search"

const KINDS: { id: FeedKind | undefined; label: string }[] = [
  { id: undefined, label: "Alla" },
  { id: "arenden", label: "Ärenden" },
  { id: "fragor", label: "Frågor" },
]

export function FeedList() {
  const kind = useSearch({ from: "/home", select: (s) => s.kind })
  const feed = useQuery(queries.feed(kind))

  return (
    <>
      <StoriesBar />
      <ChipNav label="Visa">
        {KINDS.map((k) => (
          <Link
            key={k.label}
            to="/"
            search={{ kind: k.id }}
            aria-current={kind === k.id ? "page" : undefined}
            className={chipClass}
          >
            {k.label}
          </Link>
        ))}
      </ChipNav>
      {feed.isPending ? (
        <ListSkeleton />
      ) : feed.isError ? (
        <ErrorState error={feed.error} onRetry={() => feed.refetch()} />
      ) : feed.data.length === 0 ? (
        <EmptyState title="Inget här än">
          Listan fylls på varje natt från riksdagens öppna data.
        </EmptyState>
      ) : (
        <ul>
          {feed.data.map((item) => (
            <li key={item.id}>
              <FeedRow item={item} />
            </li>
          ))}
        </ul>
      )}
    </>
  )
}
