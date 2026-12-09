import { useDeferredValue, useMemo, useState } from "react"
import { useQuery } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import { SearchIcon } from "lucide-react"
import type { Account } from "@workspace/shared"
import { Input } from "@workspace/ui/components/input"
import {
  ToggleGroup,
  ToggleGroupItem,
} from "@workspace/ui/components/toggle-group"

import { ListSkeleton } from "@/components/ListSkeleton"
import { MpAvatar } from "@/components/MpAvatar"
import { PartyTag } from "@/components/PartyTag"
import { EmptyState, ErrorState } from "@/components/States"
import { queries } from "@/lib/queries"
import { PARTY_ORDER, party } from "@/lib/riksdag"

const normalize = (s: string) =>
  s.toLocaleLowerCase("sv").normalize("NFD").replace(/\p{M}/gu, "")

function matches(a: Account, query: string, partyCode: string) {
  if (partyCode && a.party !== partyCode) return false
  if (!query) return true
  const q = normalize(query)
  return normalize(a.name).includes(q) || normalize(a.valkrets).includes(q)
}

/** Home: pick whose phone to read. */
export function AccountPicker() {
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
    <main className="mx-auto flex min-h-svh max-w-xl flex-col px-4 pt-10 pb-16 sm:pt-16">
      <h1 className="text-[28px] leading-tight font-bold tracking-tight text-balance">
        Vems telefon vill du läsa?
      </h1>
      <p className="mt-2 text-muted-foreground">
        Riksdagens debatter som gruppchattar, voteringar som reaktioner. Allt
        hämtat från riksdagens öppna data.
      </p>

      <div className="sticky top-0 z-10 -mx-4 mt-6 flex flex-col gap-3 bg-background/95 px-4 py-3 backdrop-blur">
        <label className="relative">
          <span className="sr-only">Sök ledamot</span>
          <SearchIcon className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Sök på namn eller valkrets"
            autoFocus
            className="h-11 rounded-xl bg-card pl-9 text-base"
          />
        </label>
        <ToggleGroup
          type="single"
          value={partyCode}
          onValueChange={setPartyCode}
          aria-label="Filtrera på parti"
          className="flex w-full flex-wrap justify-start gap-1.5"
        >
          {PARTY_ORDER.filter((p) => p !== "-").map((p) => (
            <ToggleGroupItem
              key={p}
              value={p}
              title={party(p).name}
              className="h-8 rounded-full border bg-card px-3 text-[13px] font-semibold data-[state=on]:border-transparent data-[state=on]:text-white"
              style={
                partyCode === p ? { backgroundColor: party(p).ink } : undefined
              }
            >
              {p}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </div>

      <section
        aria-live="polite"
        className="mt-2 overflow-hidden rounded-2xl bg-card"
      >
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
          <ul className="divide-y">
            {visible.map((a) => (
              <li key={a.id}>
                <Link
                  to="/$iid"
                  params={{ iid: a.id }}
                  className="flex items-center gap-3 px-4 py-3 hover:bg-muted/60 focus-visible:bg-muted/60"
                >
                  <MpAvatar name={a.name} partyCode={a.party} photo={a.photo} />
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate font-semibold">{a.name}</span>
                    <span className="truncate text-sm text-muted-foreground">
                      {a.valkrets}
                    </span>
                  </span>
                  <PartyTag code={a.party} />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
      {accounts.data && (
        <p className="mt-3 text-center text-sm text-muted-foreground">
          {visible.length === accounts.data.length
            ? `${accounts.data.length} ledamöter`
            : `${visible.length} av ${accounts.data.length} ledamöter`}
        </p>
      )}
    </main>
  )
}
