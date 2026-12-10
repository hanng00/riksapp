import { useDeferredValue, useMemo, useState } from "react"
import { useQuery } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import type { Account, InboxItem, Reaction, Speaker } from "@workspace/shared"
import { Input } from "@workspace/ui/components/input"
import { cn } from "@workspace/ui/lib/utils"

import { Face } from "@/components/Face"
import { ListSkeleton } from "@/components/ListSkeleton"
import { EmptyState, ErrorState } from "@/components/States"
import { queries } from "@/lib/queries"
import {
  VOTE_EMOJI,
  formatShortDate,
  interpellationSubject,
  lastName,
  personName,
} from "@/lib/riksdag"

type Filter = "all" | "group" | "dm"

const FILTERS: { id: Filter; label: string }[] = [
  { id: "all", label: "Alla" },
  { id: "group", label: "Debatter" },
  { id: "dm", label: "Interpellationer" },
]

/** The MP's chats, newest first, like any messaging app's list. */
export function ChatList({ account, rm }: { account: Account; rm: string }) {
  const inbox = useQuery(queries.inbox(account.id, rm))
  const reactions = useQuery(queries.reactions(account.id, rm))
  const [filter, setFilter] = useState<Filter>("all")
  const [query, setQuery] = useState("")
  const q = useDeferredValue(query.trim().toLocaleLowerCase("sv"))

  const votesByReport = useMemo(
    () => Map.groupBy(reactions.data ?? [], (r) => r.dok),
    [reactions.data]
  )

  if (inbox.isPending) return <ListSkeleton />
  if (inbox.isError)
    return <ErrorState error={inbox.error} onRetry={() => inbox.refetch()} />

  const count = (f: Filter) =>
    f === "all"
      ? inbox.data.length
      : inbox.data.filter((i) => i.kind === f).length
  const visible = inbox.data.filter(
    (i) =>
      (filter === "all" || i.kind === filter) &&
      (!q || i.title.toLocaleLowerCase("sv").includes(q))
  )

  return (
    <>
      <div className="px-4">
        <Input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Sök"
          aria-label="Sök chattar"
          className="h-9 rounded-[10px] border-none bg-muted text-base shadow-none"
        />
      </div>
      <div className="flex items-center gap-1.5 overflow-x-auto px-4 py-2.5 [scrollbar-width:none]">
        {FILTERS.map((f) => (
          <button
            key={f.id}
            type="button"
            aria-pressed={filter === f.id}
            onClick={() => setFilter(f.id)}
            className="h-8 shrink-0 rounded-full border px-3 text-sm whitespace-nowrap aria-pressed:border-foreground aria-pressed:bg-foreground aria-pressed:text-background"
          >
            {f.label}{" "}
            <span className="tabular-nums opacity-60">{count(f.id)}</span>
          </button>
        ))}
      </div>

      {visible.length === 0 ? (
        inbox.data.length === 0 ? (
          <EmptyState title="Inga chattar det här riksmötet">
            {account.name.split(" ")[0]} höll inga anföranden. Byt riksmöte
            under Profil.
          </EmptyState>
        ) : (
          <EmptyState title="Inga chattar matchar" />
        )
      ) : (
        <ul>
          {visible.map((item) => (
            <li key={item.id}>
              <ChatRow
                item={item}
                owner={account}
                votes={item.bet ? votesByReport.get(item.bet) : undefined}
              />
            </li>
          ))}
        </ul>
      )}
    </>
  )
}

function ChatRow({
  item,
  owner,
  votes,
}: {
  item: InboxItem
  owner: Account
  votes?: Reaction[]
}) {
  const others = (item.summary?.speakers ?? []).filter((s) => s.id !== owner.id)
  const dm = item.kind === "dm"
  const minister = dm ? others[0] : undefined
  const rebel = votes?.some((v) => v.rebel)
  const last = item.summary?.last
  const preview = last
    ? `${last.from === owner.id ? "Du" : lastName(last.name)}: ${last.text}`
    : item.ownMessages === 1
      ? "Ett inlägg av dig"
      : `${item.ownMessages} inlägg av dig`

  return (
    <Link
      to="/$iid/chats/$chatId"
      params={{ iid: owner.id, chatId: item.id }}
      className="press flex min-h-[72px] items-center gap-3 px-4 py-2.5 hover:bg-muted data-[status=active]:bg-muted"
    >
      <span className="relative shrink-0">
        <ChatIcon faces={minister ? [minister] : others} owner={owner} />
        {votes?.[0] && (
          <span
            title={`Du röstade ${votes[0].vote}`}
            className="absolute -right-1 -bottom-1 grid size-6 place-items-center rounded-full border bg-card text-sm"
          >
            {VOTE_EMOJI[votes[0].vote]}
          </span>
        )}
      </span>
      <span className="-mb-2.5 min-w-0 flex-1 self-stretch border-b pb-2.5">
        <span className="flex items-baseline gap-2">
          <span className="flex-1 truncate text-[15px] font-semibold">
            {minister ? personName(minister.name) : item.title}
          </span>
          <time
            dateTime={item.date}
            className="shrink-0 text-[13px] text-muted-foreground"
          >
            {formatShortDate(item.date)}
          </time>
        </span>
        <span className="line-clamp-2 text-sm text-muted-foreground">
          {rebel && <Pill highlight>Röstade mot partiet</Pill>}
          {dm && <Pill>Interpellation</Pill>}
          {dm && `${interpellationSubject(item.title)} · `}
          {preview}
        </span>
      </span>
    </Link>
  )
}

/** One face for a conversation with a minister, two overlapping for a debate. */
function ChatIcon({ faces, owner }: { faces: Speaker[]; owner: Account }) {
  if (faces.length >= 2)
    return (
      <span className="relative block size-[52px]">
        {faces.slice(0, 2).map((f, i) => (
          <Face
            key={f.id}
            name={f.name}
            partyCode={f.party}
            className={cn(
              "absolute size-[34px] border-2 border-card text-xs",
              i === 0 ? "top-0 left-0" : "right-0 bottom-0"
            )}
          />
        ))}
      </span>
    )
  const face = faces[0] ?? owner
  return (
    <Face
      name={face.name}
      partyCode={face.party}
      className="size-[52px] text-[17px]"
    />
  )
}

function Pill({
  children,
  highlight,
}: {
  children: string
  highlight?: boolean
}) {
  return (
    <span
      className={cn(
        "mr-1 inline-block rounded-md border px-1.5 text-[11px] leading-[18px]",
        highlight
          ? "border-transparent bg-highlight text-foreground"
          : "bg-muted text-muted-foreground"
      )}
    >
      {children}
    </span>
  )
}
