import { useQuery } from "@tanstack/react-query"
import { Link, useSearch } from "@tanstack/react-router"
import { FileTextIcon, GavelIcon } from "lucide-react"
import { shortDay, type V1Home, type V1HomeItem } from "@workspace/shared"
import { cn } from "@workspace/ui/lib/utils"

import { ListSkeleton } from "@/components/ListSkeleton"
import { EmptyState, ErrorState } from "@/components/States"
import { formatNumber } from "@/lib/riksdag"
import { queries } from "@/lib/queries"

const span = (from: string, to: string) =>
  `${shortDay(from).replace(/^\S+ /, "")} – ${shortDay(to).replace(/^\S+ /, "")}`

/**
 * Hem: the ärenden whose state changed in the week, newest first, each with
 * what changed rather than what it is called. The week ends: no endless list.
 */
export function HomeList() {
  const vecka = useSearch({ strict: false, select: (s) => s.vecka ?? 0 })
  const home = useQuery(queries.v1Home(vecka))

  if (home.isPending) return <ListSkeleton rows={6} />
  if (home.isError)
    return <ErrorState error={home.error} onRetry={() => home.refetch()} />
  const d = home.data
  // What changed, in order of weight: decided, then due for a vote, then
  // new from the committees. Newest first within each.
  const groups = [
    { title: "Beslutat", items: d.items.filter((i) => i.decided) },
    {
      title: "Klart för omröstning",
      items: d.items
        .filter((i) => i.scheduled)
        .sort((x, y) => x.scheduled!.localeCompare(y.scheduled!)),
    },
    {
      title: "Nya förslag från utskotten",
      items: d.items.filter((i) => !i.decided && !i.scheduled),
    },
  ].filter((g) => g.items.length)

  return (
    <>
      <WeekSignal home={d} vecka={vecka} />
      {d.items.length === 0 && (
        <EmptyState title="Inget nytt den här veckan">
          Utskotten lämnade inga förslag och kammaren beslutade inget.
        </EmptyState>
      )}
      {groups.map((g) => (
        <section key={g.title} aria-label={g.title}>
          <h2 className="sticky top-0 z-[1] flex justify-between bg-background/95 px-4 pt-3 pb-1 text-xs font-semibold tracking-wide text-muted-foreground uppercase backdrop-blur">
            {g.title}
            <span className="font-normal">{g.items.length}</span>
          </h2>
          {g.items.map((i) => (
            <Row key={i.id} item={i} />
          ))}
        </section>
      ))}
      <div className="flex flex-col items-center gap-2 px-6 pt-8 pb-10 text-center">
        <p className="font-semibold">Det var allt från veckan</p>
        <p className="text-sm text-muted-foreground">
          Du har sett allt som hände {span(d.from, d.to)}.
        </p>
        <div className="mt-1 flex gap-2">
          {vecka > 0 && (
            <Link
              to="/v1"
              search={{ vecka: vecka - 1 || undefined }}
              className="press rounded-full border px-3 py-1.5 text-sm"
            >
              Nyare
            </Link>
          )}
          <Link
            to="/v1"
            search={{ vecka: vecka + 1 }}
            className="press rounded-full border px-3 py-1.5 text-sm"
          >
            Veckan innan
          </Link>
        </div>
      </div>
    </>
  )
}

/** The week in one card: what was decided, what is coming, how close it was. */
function WeekSignal({ home, vecka }: { home: V1Home; vecka: number }) {
  const s = home.signal
  const parts = [
    `${formatNumber(s.decided)} ${s.decided === 1 ? "beslut" : "beslut"}`,
    `${formatNumber(s.published)} ${s.published === 1 ? "nytt förslag" : "nya förslag"} från utskotten`,
    s.votes > 0 &&
      `${formatNumber(s.votes)} ${s.votes === 1 ? "omröstning" : "omröstningar"}${
        s.close > 0
          ? `, ${s.close} avgjord${s.close === 1 ? "" : "a"} med under 10 röster`
          : ""
      }`,
  ].filter(Boolean)
  return (
    <section
      aria-label="Veckan i korthet"
      className="mx-3 mt-1 mb-2 rounded-2xl bg-card p-3.5 shadow-[0_1px_0.5px_rgb(0_0_0/0.08)]"
    >
      <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
        {vecka === 0 ? "Den här veckan" : "Veckan"} · {span(home.from, home.to)}
      </p>
      <p className="mt-1 text-[15px] leading-snug">{parts.join(" · ")}.</p>
      {s.next && (
        <p className="mt-1.5 text-sm text-muted-foreground">
          Nästa omröstning:{" "}
          <span className="text-foreground">{shortDay(s.next.date)}</span>,{" "}
          {s.next.reports} {s.next.reports === 1 ? "ärende" : "ärenden"}.
        </p>
      )}
    </section>
  )
}

function Row({ item }: { item: V1HomeItem }) {
  return (
    <Link
      to="/v1/arende/$dokId"
      params={{ dokId: item.id }}
      className="press flex min-h-[64px] items-center gap-3 px-4 py-2 hover:bg-muted data-[status=active]:bg-muted"
    >
      <span
        className={cn(
          "grid size-11 shrink-0 place-items-center rounded-full",
          item.decided
            ? "bg-[#6b4fbb] text-white"
            : "border bg-card text-muted-foreground"
        )}
      >
        {item.decided ? (
          <GavelIcon className="size-5" />
        ) : (
          <FileTextIcon className="size-5" />
        )}
      </span>
      <span className="-mb-2 min-w-0 flex-1 self-stretch border-b pb-2">
        <span className="block truncate text-[15px] font-semibold">
          {item.title}
        </span>
        <span
          className={cn(
            "line-clamp-2 text-sm",
            item.decided ? "text-foreground" : "text-muted-foreground"
          )}
        >
          {item.decided
            ? item.line
            : item.scheduled
              ? `Röstas ${shortDay(item.scheduled)} · ${item.committee}`
              : `${item.committee} · ${shortDay(item.changed)}`}
        </span>
      </span>
    </Link>
  )
}
