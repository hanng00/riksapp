import { useDeferredValue, useState, type ReactNode } from "react"
import { useQuery } from "@tanstack/react-query"
import { Link, Outlet, useRouterState, useSearch } from "@tanstack/react-router"
import {
  ChartColumnIcon,
  FileTextIcon,
  GavelIcon,
  MessageCircleIcon,
  MessageCircleQuestionIcon,
  MicIcon,
  SearchIcon,
  SunIcon,
  UsersIcon,
} from "lucide-react"
import { ftsQuery, type FeedItem, type Story } from "@workspace/shared"
import { Input } from "@workspace/ui/components/input"
import { cn } from "@workspace/ui/lib/utils"

import { Face } from "@/components/Face"
import { ListSkeleton } from "@/components/ListSkeleton"
import {
  ConversationPane,
  EmptyConversation,
  ListPane,
} from "@/components/Panes"
import { EmptyState, ErrorState } from "@/components/States"
import { queries } from "@/lib/queries"
import { formatShortDate, lastName } from "@/lib/riksdag"
import type { FeedKind } from "@/lib/search"

const today = () => new Date().toLocaleDateString("sv-SE")

/**
 * The front door, for anyone: today's stories, every ärende and question as
 * a chat, and search. The open chat shows beside the list on a wide screen.
 */
export function Home() {
  // The committed location, not the one being loaded, so a screen's
  // transition snapshots the pane that was really showing.
  const open = useRouterState({
    select: (s) => (s.resolvedLocation ?? s.location).pathname !== "/",
  })
  const [query, setQuery] = useState("")
  const q = useDeferredValue(query.trim())

  return (
    <>
      <ListPane hidden={open}>
        <header className="flex items-center gap-2 px-4 pt-5 pb-2">
          <h1 className="flex-1 text-[30px] leading-tight font-bold tracking-tight text-primary">
            RiksApp
          </h1>
        </header>
        <label className="relative mx-4 block">
          <span className="sr-only">Sök i riksdagen</span>
          <SearchIcon className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Sök, t.ex. gårdsförsäljning"
            className="h-9 rounded-[10px] border-none bg-muted pl-9 text-base shadow-none"
          />
        </label>
        <div className="flex-1 overflow-y-auto">
          {q ? <SearchResults q={q} /> : <Feed />}
        </div>
        <BottomNav current="chats" />
      </ListPane>
      <ConversationPane open={open}>
        {open ? (
          <Outlet />
        ) : (
          <EmptyConversation title="Riksdagen som chattar">
            Varje ärende är en gruppchatt som slutar i en omröstning, och varje
            fråga till en minister är ett DM. Välj en chatt till vänster.
          </EmptyConversation>
        )}
      </ConversationPane>
    </>
  )
}

const KINDS: { id: FeedKind | undefined; label: string }[] = [
  { id: undefined, label: "Alla" },
  { id: "arenden", label: "Ärenden" },
  { id: "fragor", label: "Frågor" },
]

function Feed() {
  const kind = useSearch({ from: "/home", select: (s) => s.kind })
  const feed = useQuery(queries.feed(kind))

  return (
    <>
      <StoriesBar />
      <nav
        aria-label="Visa"
        className="flex gap-1.5 overflow-x-auto px-4 py-2.5 [scrollbar-width:none]"
      >
        {KINDS.map((k) => (
          <Link
            key={k.label}
            to="/"
            search={{ kind: k.id }}
            aria-current={kind === k.id ? "page" : undefined}
            className="flex h-8 shrink-0 items-center rounded-full border px-3 text-sm aria-[current=page]:border-foreground aria-[current=page]:bg-foreground aria-[current=page]:text-background"
          >
            {k.label}
          </Link>
        ))}
      </nav>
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

function SearchResults({ q }: { q: string }) {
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

const KIND_LABEL: Record<FeedItem["kind"], string> = {
  bet: "Ärende",
  prop: "Proposition",
  ip: "Interpellation",
  fr: "Skriftlig fråga",
}

/** «hit» → <mark>hit</mark>, for a search snippet. */
function Snippet({ text }: { text: string }) {
  return text.split(/(«[^»]*»)/).map((part, i) =>
    part.startsWith("«") ? (
      <mark key={i} className="rounded-sm bg-highlight px-0.5 text-foreground">
        {part.slice(1, -1)}
      </mark>
    ) : (
      part
    )
  )
}

function FeedRow({ item }: { item: FeedItem }) {
  const dm = item.kind === "ip" || item.kind === "fr"
  const done = item.done && item.done <= today() ? item.done : null
  const when = done ?? item.date
  const [asker, minister] = [item.from ?? "", item.to ?? ""]
  const partyOf = (s: string) => s.match(/\(([^)]+)\)$/)?.[1] ?? ""
  const nameOf = (s: string) => s.replace(/\s*\([^)]*\)$/, "")

  const title = dm
    ? `${lastName(nameOf(asker))} → ${minister ? lastName(nameOf(minister)) : "minister"}`
    : item.kind === "bet"
      ? item.preview
      : item.title
  const status = dm
    ? done
      ? `Besvarad · ${item.title}`
      : item.title
    : item.kind === "bet"
      ? `${done ? "Beslutat" : "Inte beslutat än"} · ${item.title}`
      : "Från regeringen"

  return (
    <Link
      to={dm ? "/dm/$dokId" : "/arende/$dokId"}
      params={{ dokId: item.id }}
      className="press flex min-h-[72px] items-center gap-3 px-4 py-2.5 hover:bg-muted data-[status=active]:bg-muted"
    >
      {dm ? (
        <span className="relative block size-[52px] shrink-0">
          <Face
            name={nameOf(asker)}
            partyCode={partyOf(asker)}
            className="absolute top-0 left-0 size-[34px] border-2 border-card text-xs"
          />
          <Face
            name={nameOf(minister) || "?"}
            partyCode={partyOf(minister)}
            className="absolute right-0 bottom-0 size-[34px] border-2 border-card text-xs"
          />
        </span>
      ) : (
        <span className="grid size-[52px] shrink-0 place-items-center rounded-full bg-[#6b4fbb] text-white">
          {item.kind === "bet" ? (
            <GavelIcon className="size-6" />
          ) : (
            <FileTextIcon className="size-6" />
          )}
        </span>
      )}
      <span className="-mb-2.5 min-w-0 flex-1 self-stretch border-b pb-2.5">
        <span className="flex items-baseline gap-2">
          <span className="flex-1 truncate text-[15px] font-semibold">
            {title}
          </span>
          <time
            dateTime={when}
            className="shrink-0 text-[13px] text-muted-foreground"
          >
            {formatShortDate(when)}
          </time>
        </span>
        <span className="line-clamp-2 text-sm text-muted-foreground">
          <Pill>{KIND_LABEL[item.kind]}</Pill>
          {item.snippet ? <Snippet text={item.snippet} /> : status}
        </span>
      </span>
    </Link>
  )
}

function Pill({ children }: { children: ReactNode }) {
  return (
    <span className="mr-1.5 inline-block rounded bg-muted px-1.5 text-[11px] leading-[18px] font-semibold">
      {children}
    </span>
  )
}

const STORY_ICON: Record<Story["kind"], typeof MicIcon> = {
  vote: ChartColumnIcon,
  debate: MicIcon,
  ip: MessageCircleIcon,
  prop: FileTextIcon,
  fr: MessageCircleQuestionIcon,
}

/** "Idag i Riksdagen": one ring per thing that happened, like stories. */
function StoriesBar() {
  const today = useQuery(queries.today())
  if (!today.data?.stories.length) return null
  return (
    <section aria-label="Idag i Riksdagen" className="pt-3">
      <h2 className="flex items-baseline px-4 text-[15px] font-semibold">
        <span className="flex-1">
          {today.data.date === new Date().toLocaleDateString("sv-SE")
            ? "Idag i Riksdagen"
            : "Senast i Riksdagen"}
        </span>
        <span className="text-xs font-normal text-muted-foreground">
          {formatShortDate(today.data.date)}
        </span>
      </h2>
      <ul className="flex gap-3 overflow-x-auto px-4 pt-2 pb-1 [scrollbar-width:none]">
        {today.data.stories.map((s, i) => {
          const Icon = STORY_ICON[s.kind]
          return (
            <li key={i}>
              <Link
                to="/idag"
                search={{ i }}
                className="flex w-[68px] flex-col items-center gap-1 text-center"
              >
                <span className="grid size-[62px] place-items-center rounded-full border-[2.5px] border-primary p-[2px]">
                  <span
                    className={cn(
                      "grid size-full place-items-center rounded-full text-white",
                      s.kind === "vote" ? "bg-[#8a6a1f]" : "bg-[#1f2933]"
                    )}
                  >
                    <Icon className="size-6" />
                  </span>
                </span>
                <span className="w-full truncate text-[11px] leading-tight">
                  {s.label}
                </span>
                <span className="w-full truncate text-[11px] leading-tight text-muted-foreground">
                  {s.kind === "vote" || s.kind === "debate"
                    ? s.detail
                    : `${s.count} ${s.count === 1 ? "ny" : "nya"}`}
                </span>
              </Link>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

/** The app's three places. */
export function BottomNav({
  current,
}: {
  current: "chats" | "today" | "people"
}) {
  const items = [
    { id: "chats", to: "/", label: "Chattar", Icon: MessageCircleIcon },
    { id: "today", to: "/idag", label: "Idag", Icon: SunIcon },
    { id: "people", to: "/ledamoter", label: "Ledamöter", Icon: UsersIcon },
  ] as const
  return (
    <nav aria-label="Flikar" className="flex border-t">
      {items.map(({ id, to, label, Icon }) => (
        <Link
          key={id}
          to={to}
          aria-current={current === id ? "page" : undefined}
          className="group flex min-h-14 flex-1 flex-col items-center gap-0.5 pt-2 pb-3 text-[11px] text-muted-foreground aria-[current=page]:text-primary"
        >
          <Icon className="size-[22px]" aria-hidden />
          {label}
        </Link>
      ))}
    </nav>
  )
}
