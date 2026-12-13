import { useQuery } from "@tanstack/react-query"
import { Link, useParams } from "@tanstack/react-router"
import { ChevronLeftIcon } from "lucide-react"
import { Skeleton } from "@workspace/ui/components/skeleton"

import { EmptyState, ErrorState } from "@/components/States"
import { PartyDot } from "@/features/parties/PartyDot"
import { partners, percent, useScope } from "@/features/parties/agreement"
import { formatNumber, party } from "@/lib/riksdag"
import { queries } from "@/lib/queries"

/** One party: every other party, by how often the two voted the same way. */
export function PartyScreen() {
  const { parti } = useParams({ from: "/partier/$parti" })
  const agreement = useQuery(queries.partyAgreement())
  const scope = useScope()
  const data = agreement.data
  const inView = data?.scopes.find((s) => s.id === scope)
  const list = data ? partners(data, parti, scope) : []
  const meta = party(parti)

  return (
    <>
      <header className="z-10 flex min-h-[60px] items-center gap-2.5 border-b bg-card py-1.5 pr-3 pl-1 md:px-4">
        <Link
          to="/partier"
          aria-label="Tillbaka till partierna"
          className="grid size-11 shrink-0 place-items-center text-primary md:hidden"
        >
          <ChevronLeftIcon className="size-7" />
        </Link>
        <PartyDot party={parti} />
        <div className="min-w-0">
          <h1 className="truncate text-[15px] font-semibold">{meta.name}</h1>
          <p className="truncate text-xs text-muted-foreground">
            {inView
              ? `${inView.name} · ${formatNumber(inView.votes)} omstridda voteringar`
              : "Röstar med"}
          </p>
        </div>
      </header>

      <div key={parti} className="flex-1 overflow-y-auto">
        <div className="mx-auto max-w-3xl px-3 pt-3 pb-7 md:px-8">
          {agreement.isPending ? (
            <Skeleton className="h-80 rounded-2xl" />
          ) : agreement.isError ? (
            <ErrorState
              error={agreement.error}
              onRetry={() => agreement.refetch()}
            />
          ) : list.length === 0 ? (
            <EmptyState title="Inga omstridda voteringar">
              {meta.name} har inga omstridda voteringar i det här utskottet.
            </EmptyState>
          ) : (
            <article className="rounded-2xl bg-card p-4 shadow-[0_1px_0.5px_rgb(0_0_0/0.08)]">
              <p className="text-xs text-muted-foreground">
                Omstridda voteringar
              </p>
              <h2 className="text-[17px] leading-snug font-semibold">
                Hur ofta {parti} röstade som de andra partierna
              </h2>
              <ul className="mt-3 flex flex-col gap-3">
                {list.map((x) => (
                  <li key={x.party}>
                    <Link
                      to="/partier/$parti"
                      params={{ parti: x.party }}
                      className="press block"
                    >
                      <p className="flex items-center gap-2 text-sm">
                        <PartyDot
                          party={x.party}
                          className="size-6 text-[9px]"
                        />
                        <span className="flex-1 font-medium">
                          {party(x.party).name}
                        </span>
                        <b className="tabular-nums">{percent(x.share)}</b>
                      </p>
                      <div className="mt-1 h-2 overflow-hidden rounded-full bg-muted">
                        <div
                          className="animate-grow-x h-full rounded-full"
                          style={{
                            width: `${x.share * 100}%`,
                            backgroundColor: party(x.party).color,
                          }}
                        />
                      </div>
                      <p className="mt-1 text-xs text-muted-foreground">
                        Samma linje i {formatNumber(x.same)} av{" "}
                        {formatNumber(x.votes)}
                      </p>
                    </Link>
                  </li>
                ))}
              </ul>
              <p className="mt-4 text-xs text-muted-foreground">
                En votering är omstridd när partierna inte alla röstade
                likadant. Ett partis linje är det som flest av dess närvarande
                ledamöter röstade.
              </p>
            </article>
          )}
        </div>
      </div>
    </>
  )
}
