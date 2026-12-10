import { useMemo, type ReactNode } from "react"
import { useQuery } from "@tanstack/react-query"
import { Link, useParams } from "@tanstack/react-router"
import { ChevronLeftIcon } from "lucide-react"
import type { Chat, Message } from "@workspace/shared"
import { Skeleton } from "@workspace/ui/components/skeleton"

import { Face } from "@/components/Face"
import { MessageBubble } from "@/components/MessageBubble"
import { ErrorState } from "@/components/States"
import { VoteCard } from "@/features/members/VoteCard"
import { queries } from "@/lib/queries"
import {
  capitalize,
  formatDate,
  interpellationSubject,
  interpellationUrl,
  personName,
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
  el.querySelector("[data-bubble] > *")?.animate(
    [
      { boxShadow: "0 0 0 3px #ffcc00" },
      { boxShadow: "0 0 0 3px #ffcc00", offset: 0.4 },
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
  const firstName = account.data?.name.split(" ")[0] ?? "ledamoten"

  return (
    <>
      <header className="z-10 flex min-h-[60px] items-center gap-1 border-b bg-card py-1.5 pr-3 pl-1 md:px-4">
        <Link
          to="/$iid"
          params={{ iid }}
          aria-label="Tillbaka till chattarna"
          className="grid size-11 shrink-0 place-items-center text-primary md:hidden"
        >
          <ChevronLeftIcon className="size-7" />
        </Link>
        {chat.data ? (
          <ChatTitle chat={chat.data} ownerId={iid} />
        ) : (
          <Skeleton className="h-9 flex-1" />
        )}
      </header>

      <div key={chatId} className="flex-1 overflow-y-auto">
        <div className="mx-auto max-w-3xl px-3 pt-1 pb-7 md:px-8">
          {chat.isPending ? (
            <ChatSkeleton />
          ) : chat.isError ? (
            <ErrorState error={chat.error} onRetry={() => chat.refetch()} />
          ) : (
            <>
              <SystemLine>
                <b className="font-semibold text-foreground">
                  {chat.data.kind === "dm"
                    ? "Interpellationsdebatt"
                    : capitalize(chat.data.sub || "debatt")}
                </b>
                <br />
                {formatDate(chat.data.date)}
              </SystemLine>

              {!chat.data.complete && (
                <SystemLine>
                  Visar {firstName}s meddelanden och dem precis före och efter.
                  Hela debatten kommer i natt.
                </SystemLine>
              )}

              <Messages messages={chat.data.messages} ownerId={iid} />

              {chat.data.votes.length > 0 && (
                <>
                  <SystemLine>Debatten är slut. Kammaren röstar.</SystemLine>
                  <VoteCard
                    votes={chat.data.votes}
                    mine={ownVotes}
                    ownerParty={account.data?.party ?? ""}
                  />
                </>
              )}

              {chat.data.bet && (
                <SystemLine>
                  <a
                    href={
                      chat.data.kind === "dm"
                        ? interpellationUrl(chat.data.bet)
                        : reportUrl(chat.data.bet)
                    }
                    target="_blank"
                    rel="noreferrer"
                    className="text-primary"
                  >
                    {chat.data.kind === "dm"
                      ? "Interpellationen på riksdagen.se"
                      : "Betänkandet på riksdagen.se"}
                  </a>
                </SystemLine>
              )}
            </>
          )}
        </div>
      </div>

      <footer className="border-t bg-card px-3 py-2 md:px-4">
        <p className="rounded-full border px-4 py-1.5 text-[15px] text-muted-foreground">
          Bara talmannen kan ge ordet
        </p>
      </footer>
    </>
  )
}

function SystemLine({ children }: { children: ReactNode }) {
  return (
    <p className="mx-auto mt-4 mb-1.5 max-w-[88%] text-center text-xs text-muted-foreground">
      {children}
    </p>
  )
}

function ChatTitle({ chat, ownerId }: { chat: Chat; ownerId: string }) {
  const others = [
    ...new Map(chat.messages.map((m) => [m.from, m])).values(),
  ].filter((m) => m.from !== ownerId)
  const minister = chat.kind === "dm" ? others[0] : undefined

  return (
    <div className="flex min-w-0 flex-1 items-center gap-2.5">
      <span className="flex shrink-0 -space-x-2">
        {others.slice(0, 3).map((m) => (
          <Face
            key={m.from}
            name={m.name}
            partyCode={m.party}
            className="border-2 border-card"
          />
        ))}
      </span>
      <div className="min-w-0">
        <h1 className="truncate text-[15px] font-semibold" title={chat.title}>
          {minister ? personName(minister.name) : chat.title}
        </h1>
        <p className="truncate text-xs text-muted-foreground">
          {minister
            ? interpellationSubject(chat.title)
            : `${others.length + 1} talare`}
        </p>
      </div>
    </div>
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
  return messages.map((m, i) => {
    const prev = messages[i - 1]
    const next = messages[i + 1]
    // A gap in speech numbers means skipped speeches: start a new run.
    const first = prev?.from !== m.from || prev.nr !== m.nr - 1
    const last = next?.from !== m.from || next.nr !== m.nr + 1
    const replyTo =
      m.replyTo !== null && m.replyTo !== prev?.nr
        ? byNr.get(m.replyTo)
        : undefined
    return (
      <MessageBubble
        key={m.nr}
        message={m}
        mine={m.from === ownerId}
        first={first}
        last={last}
        replyTo={replyTo}
        onJumpTo={jumpTo}
      />
    )
  })
}

function ChatSkeleton() {
  return (
    <div aria-busy className="flex flex-col gap-3 pt-6">
      {["w-3/5", "w-4/5 self-end", "w-2/3", "w-1/2 self-end"].map((w, i) => (
        <Skeleton key={i} className={`h-16 rounded-[18px] ${w}`} />
      ))}
    </div>
  )
}
