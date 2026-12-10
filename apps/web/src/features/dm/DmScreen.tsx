import { useEffect, useState } from "react"
import { useQuery } from "@tanstack/react-query"
import { Link, useParams } from "@tanstack/react-router"
import { ChevronLeftIcon, LockIcon } from "lucide-react"
import {
  spansSummerBreak,
  type Dm,
  type DmQuestion,
  type Person,
} from "@workspace/shared"
import { Skeleton } from "@workspace/ui/components/skeleton"
import { cn } from "@workspace/ui/lib/utils"

import { Face } from "@/components/Face"
import { Divider, Note } from "@/components/ChatLines"
import { ErrorState } from "@/components/States"
import { Term } from "@/components/Term"
import { queries } from "@/lib/queries"
import { excerpt, formatDate, formatShortDate, party } from "@/lib/riksdag"

/**
 * Everything one MP asked one minister, as a DM: the question goes out, the
 * answer comes back, and the wait between them is part of the story.
 */
export function DmScreen() {
  const { dokId } = useParams({ from: "/home/dm/$dokId" })
  const dm = useQuery(queries.dm(dokId))

  return (
    <>
      <header className="z-10 flex min-h-[60px] items-center gap-2.5 border-b bg-card py-1.5 pr-3 pl-1 md:px-4">
        <Link
          to="/"
          aria-label="Tillbaka till chattarna"
          className="grid size-11 shrink-0 place-items-center text-primary md:hidden"
        >
          <ChevronLeftIcon className="size-7" />
        </Link>
        {dm.data ? (
          <>
            <Face
              name={dm.data.minister.name}
              partyCode={dm.data.minister.party}
              className="size-10 text-sm"
            />
            <div className="min-w-0">
              <h1 className="truncate text-[15px] font-semibold">
                {named(dm.data.minister)}
              </h1>
              <p className="truncate text-xs text-muted-foreground">
                {dm.data.minister.role && `${dm.data.minister.role} · `}frågor
                från {named(dm.data.asker)}
              </p>
            </div>
          </>
        ) : (
          <Skeleton className="h-9 flex-1" />
        )}
      </header>

      <div key={dokId} className="flex-1 overflow-y-auto">
        <div className="mx-auto max-w-3xl px-3 pt-1 pb-7 md:px-8">
          {dm.isPending ? (
            <div aria-busy className="flex flex-col gap-3 pt-6">
              <Skeleton className="h-20 w-3/5 self-end rounded-[18px]" />
              <Skeleton className="h-24 w-2/3 rounded-[18px]" />
            </div>
          ) : dm.isError ? (
            <ErrorState error={dm.error} onRetry={() => dm.refetch()} />
          ) : (
            <Conversation dm={dm.data} opened={dokId} />
          )}
        </div>
      </div>

      <footer className="flex items-center justify-center gap-2 border-t bg-card px-3 py-3 text-sm text-muted-foreground">
        <LockIcon className="size-4" aria-hidden />
        {dm.data
          ? `Du läser ${dm.data.asker.name.split(" ")[0]}s frågor till ministern.`
          : "Allt här är offentligt."}
      </footer>
    </>
  )
}

const named = (p: Person) => (p.party ? `${p.name} (${p.party})` : p.name)

function Conversation({ dm, opened }: { dm: Dm; opened: string }) {
  const kinds = new Set(dm.questions.map((q) => q.kind))
  // Open where the question you tapped is, not at the oldest one.
  useEffect(() => {
    document.getElementById(`q-${opened}`)?.scrollIntoView({ block: "start" })
  }, [opened])
  return (
    <>
      <p className="mx-auto mt-4 max-w-[88%] rounded-lg bg-[#fff6d6] px-3 py-2 text-center text-xs text-[#5c4a00]">
        {kinds.has("fr") && (
          <>
            <Term word="skriftlig fråga">Skriftlig fråga</Term>: en ledamot
            frågar en minister, som svarar skriftligt.{" "}
          </>
        )}
        {kinds.has("ip") && (
          <>
            <Term word="interpellation">Interpellation</Term>: ministern svarar
            i en debatt i kammaren.{" "}
          </>
        )}
        Allt här är offentligt.
      </p>
      {dm.questions.map((q) => (
        <Exchange key={q.id} q={q} asker={dm.asker} minister={dm.minister} />
      ))}
    </>
  )
}

function Exchange({
  q,
  asker,
  minister,
}: {
  q: DmQuestion
  asker: Person
  minister: Person
}) {
  const a = q.answer
  return (
    <>
      <div id={`q-${q.id}`} className="scroll-mt-2">
        <Divider>{formatDate(q.date)}</Divider>
      </div>
      <Bubble
        mine
        label={`${q.kind === "ip" ? "Interpellation" : "Fråga"} ${q.nr}`}
        title={q.title}
        paras={q.text}
        time={formatShortDate(q.date)}
        from={asker}
      />
      {a ? (
        <>
          <Divider>
            {formatDate(a.date)}
            {q.kind === "ip" && " · i kammaren"}
          </Divider>
          <Bubble
            label={
              a.by.id !== minister.id ? `Svar av ${named(a.by)}` : undefined
            }
            paras={a.text}
            time={formatShortDate(a.date)}
            from={a.by}
          />
          <Note>
            Svar efter {a.days} {a.days === 1 ? "dag" : "dagar"}
            {spansSummerBreak(q.date, a.date) && ", varav sommaruppehåll"}
            {a.speeches && ` · ${a.speeches} anföranden i debatten`}
          </Note>
          {a.joined && a.joined.length > 0 && (
            <Note>
              {a.joined.map(named).join(" och ")} gick med i samtalet.
            </Note>
          )}
        </>
      ) : (
        <Note>Inget svar än.</Note>
      )}
    </>
  )
}

function Bubble({
  mine,
  label,
  title,
  paras,
  time,
  from,
}: {
  mine?: boolean
  label?: string
  title?: string
  paras: string[]
  time: string
  from: Person
}) {
  const full = paras.join(" ")
  const short = excerpt(full, 280)
  const [open, setOpen] = useState(short === full)
  return (
    <article
      className={cn("mt-2 flex items-end gap-2", mine && "flex-row-reverse")}
    >
      {!mine && (
        <Face name={from.name} partyCode={from.party} className="mb-1" />
      )}
      <div
        className={cn(
          "max-w-[min(80%,34rem)] rounded-[18px] px-3 py-2 text-[15px] leading-[1.35]",
          mine
            ? "bg-bubble-me text-white"
            : "bg-bubble-them shadow-[0_1px_0.5px_rgb(0_0_0/0.08)]"
        )}
      >
        {label && (
          <p
            className={cn("text-xs font-semibold", mine ? "text-white/80" : "")}
            style={mine ? undefined : { color: party(from.party).ink }}
          >
            {label}
          </p>
        )}
        {title && <p className="font-semibold">{title}</p>}
        {(open ? paras : [short]).map((p, i) => (
          <p key={i} className="mt-1">
            {p}
          </p>
        ))}
        <p
          className={cn(
            "mt-1 flex justify-end gap-3 text-[11px]",
            mine ? "text-white/75" : "text-muted-foreground"
          )}
        >
          {!open && (
            <button
              type="button"
              onClick={() => setOpen(true)}
              className="underline"
            >
              Läs hela
            </button>
          )}
          <span>{time}</span>
        </p>
      </div>
    </article>
  )
}
