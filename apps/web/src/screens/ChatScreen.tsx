import { useMemo } from "react"
import { useQuery } from "@tanstack/react-query"
import { Link, useParams } from "@tanstack/react-router"
import {
  ChevronLeftIcon,
  ExternalLinkIcon,
  MessagesSquareIcon,
  UserRoundIcon,
} from "lucide-react"
import type { Chat, Message } from "@workspace/shared"
import { Skeleton } from "@workspace/ui/components/skeleton"

import { ChamberVotes } from "@/components/ChamberVotes"
import { MessageBubble } from "@/components/MessageBubble"
import { ErrorState } from "@/components/States"
import { queries } from "@/lib/queries"
import {
  capitalize,
  formatDate,
  interpellationUrl,
  reportUrl,
} from "@/lib/riksdag"
import { useRiksmote } from "@/lib/search"

const prefersReducedMotion = () =>
  window.matchMedia("(prefers-reduced-motion: reduce)").matches

/** Scroll to a quoted message and flash it, so the reader sees where they landed. */
function jumpTo(nr: number) {
  const el = document.getElementById(`m-${nr}`)
  if (!el) return
  el.scrollIntoView({
    behavior: prefersReducedMotion() ? "auto" : "smooth",
    block: "center",
  })
  el.firstElementChild?.animate(
    [
      { backgroundColor: "var(--accent)" },
      { backgroundColor: "var(--accent)", offset: 0.6 },
      {},
    ],
    { duration: prefersReducedMotion() ? 0 : 1400 }
  )
}

export function ChatScreen() {
  const { iid, chatId } = useParams({ from: "/$iid/chats/$chatId" })
  const rm = useRiksmote()
  const chat = useQuery(queries.chat(iid, chatId, rm))
  const account = useQuery(queries.account(iid, rm))
  const reactions = useQuery(queries.reactions(iid, rm))

  const ownVotes = useMemo(
    () =>
      chat.data?.bet
        ? (reactions.data ?? []).filter((r) => r.dok === chat.data.bet)
        : [],
    [chat.data, reactions.data]
  )
  const ownerName = account.data?.name ?? ""

  return (
    <div className="flex h-full flex-col">
      <header className="flex items-center gap-2 border-b bg-card px-2 py-2 md:px-4">
        <Link
          to="/$iid"
          params={{ iid }}
          aria-label="Tillbaka till chattarna"
          className="grid size-10 shrink-0 place-items-center rounded-full text-muted-foreground hover:bg-muted md:hidden"
        >
          <ChevronLeftIcon className="size-5" />
        </Link>
        {chat.data ? (
          <ChatTitle chat={chat.data} />
        ) : (
          <Skeleton className="h-10 flex-1" />
        )}
      </header>

      <div key={chatId} className="flex-1 overflow-y-auto bg-wallpaper">
        <div className="mx-auto flex max-w-3xl flex-col px-3 pt-4 pb-10 md:px-6">
          {chat.isPending ? (
            <ChatSkeleton />
          ) : chat.isError ? (
            <ErrorState error={chat.error} onRetry={() => chat.refetch()} />
          ) : (
            <>
              <p className="self-center rounded-lg bg-card/80 px-3 py-1 text-xs font-medium text-muted-foreground">
                {formatDate(chat.data.date)}
              </p>

              {!chat.data.complete && (
                <p className="mt-3 self-center rounded-lg bg-card/80 px-3 py-2 text-center text-[13px] text-pretty text-muted-foreground">
                  Debatten är ny. Du ser{" "}
                  {ownerName.split(" ")[0] || "ledamotens"}s inlägg och svaren
                  runt dem tills hela debatten hämtas i natt.
                </p>
              )}

              <Messages messages={chat.data.messages} ownerId={iid} />

              {chat.data.votes.length > 0 && (
                <div className="mt-6">
                  <ChamberVotes
                    votes={chat.data.votes}
                    mine={ownVotes}
                    ownerName={ownerName}
                  />
                </div>
              )}
            </>
          )}
        </div>
      </div>

      <footer className="border-t bg-card px-4 py-3 text-center text-[13px] text-muted-foreground">
        Bara talmannen kan ge ordet.
      </footer>
    </div>
  )
}

function ChatTitle({ chat }: { chat: Chat }) {
  const speakers = new Set(chat.messages.map((m) => m.from)).size
  const Icon = chat.kind === "dm" ? UserRoundIcon : MessagesSquareIcon
  return (
    <>
      <span className="hidden size-10 shrink-0 place-items-center rounded-full bg-muted text-muted-foreground md:grid">
        <Icon className="size-[18px]" />
      </span>
      <div className="min-w-0 flex-1 md:pl-1">
        <h1
          className="line-clamp-1 leading-tight font-semibold"
          title={chat.title}
        >
          {chat.title}
        </h1>
        <p className="truncate text-[13px] text-muted-foreground">
          {capitalize(chat.sub || "debatt")}, {speakers} talare
        </p>
      </div>
      {chat.bet && (
        <a
          href={
            chat.kind === "dm"
              ? interpellationUrl(chat.bet)
              : reportUrl(chat.bet)
          }
          target="_blank"
          rel="noreferrer"
          className="flex shrink-0 items-center gap-1 rounded-full px-3 py-2 text-[13px] font-semibold text-primary hover:bg-accent"
        >
          {chat.kind === "dm" ? "Interpellationen" : "Betänkandet"}
          <ExternalLinkIcon className="size-3.5" />
        </a>
      )}
    </>
  )
}

function Messages({
  messages,
  ownerId,
}: {
  messages: Message[]
  ownerId: string
}) {
  const byNr = useMemo(
    () => new Map(messages.map((m) => [m.nr, m])),
    [messages]
  )
  return (
    <div className="flex flex-col">
      {messages.map((m, i) => {
        const prev = messages[i - 1]
        // A gap in speech numbers means skipped speeches: start a new group.
        const continued = prev?.from === m.from && prev.nr === m.nr - 1
        const replyTo =
          m.replyTo !== null && m.replyTo !== prev?.nr
            ? byNr.get(m.replyTo)
            : undefined
        return (
          <MessageBubble
            key={m.nr}
            message={m}
            mine={m.from === ownerId}
            continued={continued}
            replyTo={replyTo}
            onJumpTo={jumpTo}
          />
        )
      })}
    </div>
  )
}

function ChatSkeleton() {
  return (
    <div aria-busy className="flex flex-col gap-3 pt-6">
      {["w-3/5", "w-4/5 self-end", "w-2/3", "w-1/2 self-end"].map((w, i) => (
        <Skeleton key={i} className={`h-20 rounded-2xl bg-card/70 ${w}`} />
      ))}
    </div>
  )
}
