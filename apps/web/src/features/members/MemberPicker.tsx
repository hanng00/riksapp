import { useDeferredValue, useMemo, useState } from "react"
import { useQuery } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import type { Account } from "@workspace/shared"
import {
  ToggleGroup,
  ToggleGroupItem,
} from "@workspace/ui/components/toggle-group"

import { ListSkeleton } from "@/components/ListSkeleton"
import { MpAvatar } from "@/components/MpAvatar"
import { EmptyState, ErrorState } from "@/components/States"
import { queries } from "@/lib/queries"
import { SearchField, SidebarHeader } from "@/layout/SidebarHeader"
import { SplitView } from "@/layout/SplitView"
import { PARTY_ORDER, party } from "@/lib/riksdag"

const normalize = (s: string) =>
  s.toLocaleLowerCase("sv").normalize("NFD").replace(/\p{M}/gu, "")

function matches(a: Account, query: string, partyCode: string) {
  if (partyCode && a.party !== partyCode) return false
  if (!query) return true
  const q = normalize(query)
  return normalize(a.name).includes(q) || normalize(a.valkrets).includes(q)
}

/** Ledamöter: pick whose phone to read. */
export function MemberPicker() {
  const accounts = useQuery(queries.accounts())
  const [query, setQuery] = useState("")
  const [partyCode, setPartyCode] = useState("")
  const deferredQuery = useDeferredValue(query)

  const visible = useMemo(
    () =>
      (accounts.data ?? []).filter((a) =>
        matches(a, deferredQuery.trim(), partyCode)
      ),
    [accounts.data, deferredQuery, partyCode]
  )

  return (
    <SplitView open={false}>
      <SplitView.Sidebar>
        <SidebarHeader title="Ledamöter">
          <p className="text-[15px] text-muted-foreground">
            Logga in som en ledamot och läs deras år som chattar.
          </p>
          <SearchField
            label="Sök ledamot"
            placeholder="Sök namn eller valkrets"
            value={query}
            onChange={setQuery}
          />
          <ToggleGroup
            type="single"
            value={partyCode}
            onValueChange={setPartyCode}
            aria-label="Filtrera på parti"
            className="-mx-4 flex w-auto justify-start gap-1.5 overflow-x-auto px-4 py-2.5 [scrollbar-width:none]"
          >
            {PARTY_ORDER.filter((p) => p !== "-").map((p) => (
              <ToggleGroupItem
                key={p}
                value={p}
                title={party(p).name}
                className="h-8 shrink-0 rounded-full border px-3 text-[13px] font-semibold data-[state=on]:border-transparent data-[state=on]:text-white"
                style={
                  partyCode === p
                    ? { backgroundColor: party(p).ink }
                    : undefined
                }
              >
                {p}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </SidebarHeader>

        <SplitView.Body>
          {accounts.isPending ? (
            <ListSkeleton rows={10} />
          ) : accounts.isError ? (
            <ErrorState
              error={accounts.error}
              onRetry={() => accounts.refetch()}
            />
          ) : visible.length === 0 ? (
            <EmptyState title="Ingen ledamot matchar">
              Prova ett annat namn, eller ta bort partifiltret.
            </EmptyState>
          ) : (
            <ul>
              {visible.map((a) => (
                <li key={a.id}>
                  <Link
                    to="/$iid"
                    params={{ iid: a.id }}
                    className="press flex items-center gap-3 px-4 py-2 hover:bg-muted"
                  >
                    <MpAvatar
                      name={a.name}
                      partyCode={a.party}
                      photo={a.photo}
                    />
                    <span className="flex min-w-0 flex-1 flex-col border-b py-1.5">
                      <span className="truncate text-[15px] font-semibold">
                        {a.name}
                      </span>
                      <span className="truncate text-[13px] text-muted-foreground">
                        {party(a.party).name}, {a.valkrets}
                      </span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </SplitView.Body>
      </SplitView.Sidebar>
      <SplitView.Detail
        empty={
          <SplitView.Empty title="RiksApp">
          Riksdagen som en telefon. Logga in som en ledamot och läs deras år:
          debatter är gruppchattar, interpellationer samtal med en minister och
          voteringar reaktioner. Allt är ordagrant från riksdagens öppna data.
          </SplitView.Empty>
        }
      />
    </SplitView>
  )
}
