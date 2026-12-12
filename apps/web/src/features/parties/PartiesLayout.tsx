import { useQuery } from "@tanstack/react-query"
import {
  Link,
  Outlet,
  useNavigate,
  useRouterState,
} from "@tanstack/react-router"
import { ALL_SCOPE } from "@workspace/shared"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@workspace/ui/components/select"

import { ListSkeleton } from "@/components/ListSkeleton"
import { ErrorState } from "@/components/States"
import { AgreementMatrix } from "@/features/parties/AgreementMatrix"
import { PartyDot } from "@/features/parties/PartyDot"
import {
  partiesIn,
  partners,
  percent,
  useScope,
} from "@/features/parties/agreement"
import { formatNumber, party } from "@/lib/riksdag"
import { queries } from "@/lib/queries"
import { SidebarHeader } from "@/layout/SidebarHeader"
import { SplitView } from "@/layout/SplitView"

/**
 * Partierna: how often each pair of parties voted the same way, from every
 * member's vote since 2022/23. The open party shows beside the list.
 */
export function PartiesLayout() {
  const open = useRouterState({
    select: (s) => (s.resolvedLocation ?? s.location).pathname !== "/partier",
  })
  const agreement = useQuery(queries.partyAgreement())
  const scope = useScope()
  const data = agreement.data
  const inView = data?.scopes.find((s) => s.id === scope)

  return (
    <SplitView open={open}>
      <SplitView.Sidebar>
        <SidebarHeader title="Partier" action={data && <ScopeSelect />}>
          <p className="text-[15px] text-muted-foreground">
            Hur ofta partierna röstade likadant när de inte var överens, sedan
            riksmötet 2022/23.
          </p>
        </SidebarHeader>
        <SplitView.Body>
          {agreement.isPending ? (
            <ListSkeleton rows={8} />
          ) : !data ? (
            <ErrorState
              error={agreement.error ?? new Error("Kunde inte läsa partierna.")}
              onRetry={() => agreement.refetch()}
            />
          ) : (
            <>
              {inView && (
                <p className="px-4 pb-2 text-xs text-muted-foreground">
                  {inView.name} · {formatNumber(inView.votes)} omstridda
                  voteringar
                </p>
              )}
              <AgreementMatrix data={data} scope={scope} />
              <ul className="mt-2">
                {partiesIn(data).map((p) => {
                  const [first, second] = partners(data, p, scope)
                  const last = partners(data, p, scope).at(-1)
                  return (
                    <li key={p}>
                      <Link
                        to="/partier/$parti"
                        params={{ parti: p }}
                        className="press flex items-center gap-3 px-4 py-2 hover:bg-muted aria-[current=page]:bg-muted"
                      >
                        <PartyDot party={p} />
                        <span className="flex min-w-0 flex-1 flex-col border-b py-1.5">
                          <span className="truncate text-[15px] font-semibold">
                            {party(p).name}
                          </span>
                          <span className="truncate text-[13px] text-muted-foreground">
                            {first
                              ? `Oftast med ${[first, second]
                                  .filter((x) => x !== undefined)
                                  .map((x) => `${x.party} ${percent(x.share)}`)
                                  .join(
                                    ", "
                                  )}${last && last !== first && last !== second ? ` · minst med ${last.party} ${percent(last.share)}` : ""}`
                              : "Inga omstridda voteringar"}
                          </span>
                        </span>
                      </Link>
                    </li>
                  )
                })}
              </ul>
            </>
          )}
        </SplitView.Body>
      </SplitView.Sidebar>
      <SplitView.Detail
        empty={
          <SplitView.Empty title="Vem röstar med vem?">
            I nästan varje omröstning röstar ett partis ledamöter likadant. Här
            syns hur ofta två partier hamnade på samma sida när partierna inte
            var överens. Välj ett parti till vänster.
          </SplitView.Empty>
        }
      >
        <Outlet />
      </SplitView.Detail>
    </SplitView>
  )
}

/** Which committee's votes the screens count: all, or one. */
function ScopeSelect() {
  const { data } = useQuery(queries.partyAgreement())
  const scope = useScope()
  const navigate = useNavigate()
  if (!data) return null
  return (
    <Select
      value={scope}
      onValueChange={(next) =>
        navigate({
          to: ".",
          search: (s) => ({
            ...s,
            utskott: next === ALL_SCOPE ? undefined : next,
          }),
        })
      }
    >
      <SelectTrigger
        size="sm"
        aria-label="Utskott"
        className="w-auto max-w-44 gap-1 border-none bg-transparent shadow-none"
      >
        <SelectValue>
          {data.scopes.find((s) => s.id === scope)?.name ?? "Alla utskott"}
        </SelectValue>
      </SelectTrigger>
      <SelectContent align="end">
        {data.scopes.map((s) => (
          <SelectItem key={s.id} value={s.id}>
            {s.name} ({formatNumber(s.votes)})
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}
