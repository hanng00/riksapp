import { useQuery } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import { MessagesSquareIcon, UserRoundIcon } from "lucide-react"
import type { InboxItem } from "@workspace/shared"

import { ListSkeleton } from "@/components/ListSkeleton"
import { EmptyState, ErrorState } from "@/components/States"
import { queries } from "@/lib/queries"
import { formatShortDate } from "@/lib/riksdag"

const monthFormat = new Intl.DateTimeFormat("sv-SE", {
  month: "long",
  year: "numeric",
})

/** Chats grouped by month, newest first. */
function byMonth(items: InboxItem[]) {
  return Map.groupBy(items, (i) => monthFormat.format(new Date(i.date)))
}

export function ChatList({ iid, rm }: { iid: string; rm: string }) {
  const inbox = useQuery(queries.inbox(iid, rm))

  if (inbox.isPending) return <ListSkeleton />
  if (inbox.isError)
    return <ErrorState error={inbox.error} onRetry={() => inbox.refetch()} />
  if (inbox.data.length === 0)
    return (
      <EmptyState title="Inga chattar det här riksmötet">
        Ledamoten höll inga anföranden. Byt riksmöte uppe till höger.
      </EmptyState>
    )

  return (
    <div>
      {[...byMonth(inbox.data)].map(([month, items]) => (
        <section key={month} aria-label={month}>
          <h2 className="sticky top-0 z-[1] bg-card/95 px-4 pt-3 pb-1 text-[13px] font-semibold text-muted-foreground backdrop-blur first-letter:uppercase">
            {month}
          </h2>
          <ul>
            {items.map((item) => (
              <li key={item.id}>
                <ChatRow iid={iid} item={item} />
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  )
}

function ChatRow({ iid, item }: { iid: string; item: InboxItem }) {
  const Icon = item.kind === "dm" ? UserRoundIcon : MessagesSquareIcon
  return (
    <Link
      to="/$iid/chats/$chatId"
      params={{ iid, chatId: item.id }}
      className="flex gap-3 px-4 py-2.5 hover:bg-muted/60 data-[status=active]:bg-accent"
    >
      <span className="mt-0.5 grid size-10 shrink-0 place-items-center rounded-full bg-muted text-muted-foreground">
        <Icon className="size-[18px]" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-baseline gap-2">
          <span className="line-clamp-2 flex-1 text-[15px] leading-snug font-semibold">
            {item.title}
          </span>
          <time
            dateTime={item.date}
            className="shrink-0 text-xs text-muted-foreground"
          >
            {formatShortDate(item.date)}
          </time>
        </span>
        <span className="mt-0.5 block text-[13px] text-muted-foreground">
          {item.kind === "dm" ? "Interpellation" : "Debatt"},{" "}
          {item.ownMessages === 1 ? "ett inlägg" : `${item.ownMessages} inlägg`}
        </span>
      </span>
    </Link>
  )
}
