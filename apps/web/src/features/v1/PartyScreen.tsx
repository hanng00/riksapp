import { useQuery } from "@tanstack/react-query"
import { Link, useParams, useSearch } from "@tanstack/react-router"
import { ChevronDownIcon, ChevronLeftIcon } from "lucide-react"
import {
  committeeName,
  type V1Party,
  type V1PartyVote,
} from "@workspace/shared"
import { Skeleton } from "@workspace/ui/components/skeleton"
import { cn } from "@workspace/ui/lib/utils"

import { Note } from "@/components/ChatLines"
import { ErrorState } from "@/components/States"
import { formatShortDate, party, PARTY_ORDER } from "@/lib/riksdag"
import { queries } from "@/lib/queries"
import { V1TabBar } from "@/features/v1/V1Layout"

const percent = (same: number, votes: number) =>
  `${Math.round((100 * same) / votes)}\u00a0%`
const verb: Record<string, string> = { Ja: "ja", Nej: "nej", Avstår: "avstod" }

/**
 * One party beside the others, in one committee: how often they voted the
 * same way when the parties disagreed, and the votes behind each share. Only
 * reached from an ärende (a why-line or a party face), so it answers a
 * question someone already has.
 */
export function PartyScreen() {
  const { parti } = useParams({ from: "/v1/parti/$parti" })
  const { utskott, med, fran } = useSearch({ from: "/v1/parti/$parti" })
  const ctx = useQuery(queries.v1Party(parti, utskott))
  const where = utskott ? committeeName(utskott).toLowerCase() : "alla utskott"

  return (
    <>
      <header className="z-10 flex min-h-[60px] items-center gap-2.5 border-b bg-card py-1.5 pr-3 pl-1 md:px-4">
        <Link
          to={fran ? "/v1/arende/$dokId" : "/v1"}
          params={fran ? { dokId: fran } : {}}
          className="flex min-h-11 shrink-0 items-center pr-1 text-body text-primary"
        >
          <ChevronLeftIcon className="size-7" />
          <span className="-ml-1">{fran ? "Ärendet" : "Hem"}</span>
        </Link>
        <span
          className="grid size-10 shrink-0 place-items-center rounded-full text-subhead font-bold text-white"
          style={{ backgroundColor: party(parti).color }}
        >
          {parti}
        </span>
        <div className="min-w-0">
          <h1 className="truncate text-subhead font-semibold">
            {party(parti).name}
          </h1>
          <p className="truncate text-caption text-muted-foreground">
            I {where}
          </p>
        </div>
      </header>

      <div className="flex-1 overflow-y-auto">
        <div className="mx-auto max-w-3xl px-3 pt-3 pb-8 md:px-8">
          <p className="px-1 text-subhead">
            Hur ofta {parti} röstade likadant som de andra partierna, i de
            omröstningar i {where} där partierna inte alla röstade likadant.
          </p>
          {utskott && (
            <p className="mt-1 px-1 text-subhead">
              <Link
                to="/v1/parti/$parti"
                params={{ parti }}
                search={{ med, fran }}
                className="text-primary"
              >
                Visa alla utskott
              </Link>
            </p>
          )}
          {ctx.isPending ? (
            <div className="mt-4 flex flex-col gap-2">
              {Array.from({ length: 7 }, (_, i) => (
                <Skeleton key={i} className="h-16 rounded-2xl" />
              ))}
            </div>
          ) : ctx.isError ? (
            <ErrorState error={ctx.error} onRetry={() => ctx.refetch()} />
          ) : (
            <Partners ctx={ctx.data} open={med} fran={fran} />
          )}
          <Note>
            Räknat på varje partis linje: det som flest av dess närvarande
            ledamöter röstade. Omröstningar sedan riksmötet 2022/23.
          </Note>
        </div>
      </div>
      <div className="md:hidden">
        <V1TabBar />
      </div>
    </>
  )
}

function Partners({
  ctx,
  open,
  fran,
}: {
  ctx: V1Party
  open?: string
  fran?: string
}) {
  // The riksdag's own order, not a ranking; the pair you came for first.
  const order = (p: string) => (p === open ? -1 : PARTY_ORDER.indexOf(p))
  const partners = [...ctx.partners].sort(
    (a, b) => order(a.party) - order(b.party)
  )
  if (!partners.length)
    return (
      <p className="mt-4 px-1 text-subhead text-muted-foreground">
        Inga omstridda omröstningar här.
      </p>
    )
  return (
    <ul className="mt-3 flex flex-col gap-2">
      {partners.map((p) => (
        <li key={p.party}>
          <details
            open={p.party === open}
            className="group rounded-2xl bg-card shadow-card"
          >
            <summary className="flex cursor-pointer list-none items-center gap-3 p-3 [&::-webkit-details-marker]:hidden">
              <span
                className="grid size-9 shrink-0 place-items-center rounded-full text-caption font-bold text-white"
                style={{ backgroundColor: party(p.party).color }}
              >
                {p.party}
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-baseline justify-between gap-2">
                  <span className="truncate text-subhead font-semibold">
                    {ctx.party} och {p.party}
                  </span>
                  <span className="shrink-0 text-subhead tabular-nums">
                    {percent(p.same, p.votes)}
                  </span>
                </span>
                <span className="mt-1 block h-1.5 overflow-hidden rounded-full bg-muted">
                  <span
                    className="block h-full rounded-full bg-foreground/70"
                    style={{ width: `${(100 * p.same) / p.votes}%` }}
                  />
                </span>
                <span className="mt-1 block text-caption text-muted-foreground">
                  Likadant i {p.same} av {p.votes} omröstningar
                </span>
              </span>
              <ChevronDownIcon className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" />
            </summary>
            <div className="border-t px-3 pt-2 pb-3">
              <Votes
                title="Senast likadant"
                votes={p.recent.filter((v) => v.same)}
                a={ctx.party}
                b={p.party}
                fran={fran}
              />
              <Votes
                title="Senast olika"
                votes={p.recent.filter((v) => !v.same)}
                a={ctx.party}
                b={p.party}
                fran={fran}
              />
            </div>
          </details>
        </li>
      ))}
    </ul>
  )
}

function Votes({
  title,
  votes,
  a,
  b,
  fran,
}: {
  title: string
  votes: V1PartyVote[]
  a: string
  b: string
  fran?: string
}) {
  if (!votes.length) return null
  return (
    <>
      <h3 className="mt-1.5 text-caption font-semibold tracking-wide text-muted-foreground uppercase">
        {title}
      </h3>
      <ul>
        {votes.map((v) => (
          <li key={v.dokId + v.punkt}>
            <Link
              to="/v1/arende/$dokId"
              params={{ dokId: v.dokId }}
              hash={`punkt-${v.punkt}`}
              className={cn(
                "press -mx-1 flex items-baseline gap-2 rounded-lg px-1 py-1.5 hover:bg-muted",
                v.dokId === fran && "bg-highlight"
              )}
            >
              <span className="min-w-0 flex-1">
                <span className="block truncate text-subhead">
                  {v.title ?? v.beteckning}
                </span>
                <span className="block text-caption text-muted-foreground">
                  Punkt {v.punkt} · {a} {verb[v.a] ?? v.a}, {b}{" "}
                  {verb[v.b] ?? v.b}
                </span>
              </span>
              {v.date && (
                <time
                  dateTime={v.date}
                  className="shrink-0 text-caption text-muted-foreground"
                >
                  {formatShortDate(v.date)}
                </time>
              )}
            </Link>
          </li>
        ))}
      </ul>
    </>
  )
}
