import { createContext, use, useDeferredValue, useState } from "react"
import {
  Link,
  Outlet,
  useMatches,
  useRouterState,
} from "@tanstack/react-router"
import { HouseIcon, SearchIcon, UserIcon } from "lucide-react"

import { SearchField, SidebarHeader } from "@/layout/SidebarHeader"
import { SplitView } from "@/layout/SplitView"
import { DuPane } from "@/features/v1/DuPane"
import { HomeList } from "@/features/v1/HomeList"
import { SearchPane } from "@/features/v1/SearchPane"

export type V1Section = "hem" | "sok" | "du"

const TABS = [
  { section: "hem", to: "/v1", label: "Hem", Icon: HouseIcon },
  { section: "sok", to: "/v1/sok", label: "Sök", Icon: SearchIcon },
  { section: "du", to: "/v1/du", label: "Du", Icon: UserIcon },
] as const

/** The section the list shows: the tab's own path, else the last one opened. */
const Section = createContext<V1Section>("hem")
export const useV1Section = () => use(Section)

/** v1's places: Hem, Sök, Du. The same under the list and under an open ärende. */
export function V1TabBar() {
  const current = useV1Section()
  return (
    <nav aria-label="Flikar" className="flex border-t bg-card">
      {TABS.map(({ section, to, label, Icon }) => (
        <Link
          key={to}
          to={to}
          aria-current={current === section ? "page" : undefined}
          className="press flex min-h-14 flex-1 flex-col items-center gap-0.5 pt-2 pb-3 text-caption2 text-muted-foreground aria-[current=page]:text-primary"
        >
          <Icon className="size-[22px]" aria-hidden />
          {label}
        </Link>
      ))}
    </nav>
  )
}

/**
 * v1, beside the current app: Hem (what changed this week), Sök, and Du
 * (your MPs, you and the parties). An ärende or a party opens beside the
 * list on a wide screen, and over it on a phone.
 */
export function V1Layout() {
  const tab = useMatches({
    select: (ms): V1Section | null => {
      const ids: string[] = ms.map((m) => m.routeId)
      if (ids.includes("/v1/sok")) return "sok"
      if (ids.includes("/v1/du")) return "du"
      if (ids.includes("/v1/")) return "hem"
      return null
    },
  })
  // Adjusted while rendering, so an opened ärende keeps its list beside it.
  const [last, setLast] = useState<V1Section>("hem")
  if (tab && tab !== last) setLast(tab)
  const section = tab ?? last

  const open = useRouterState({
    select: (s) =>
      /^\/v1\/(arende|parti)\//.test(
        (s.resolvedLocation ?? s.location).pathname
      ),
  })
  // Kept here so a search survives opening one of its results.
  const [query, setQuery] = useState("")
  const q = useDeferredValue(query.trim())

  return (
    <Section value={section}>
      <SplitView open={open} tabs={<V1TabBar />}>
        <SplitView.Sidebar>
          {section === "hem" && (
            <>
              <SidebarHeader title="RiksApp" accent />
              <SplitView.Body>
                <HomeList />
              </SplitView.Body>
            </>
          )}
          {section === "sok" && (
            <>
              <SidebarHeader title="Sök">
                <SearchField
                  label="Sök bland ärendena"
                  placeholder="Sök, t.ex. gårdsförsäljning"
                  value={query}
                  onChange={setQuery}
                />
              </SidebarHeader>
              <SplitView.Body>
                <SearchPane q={q} />
              </SplitView.Body>
            </>
          )}
          {section === "du" && (
            <>
              <SidebarHeader title="Du" />
              <SplitView.Body>
                <DuPane />
              </SplitView.Body>
            </>
          )}
        </SplitView.Sidebar>
        <SplitView.Detail
          empty={
            <SplitView.Empty title="Vad hände i riksdagen?">
              Varje ärende börjar med vad som beslutades och varför. Välj ett
              till vänster.
            </SplitView.Empty>
          }
        >
          <Outlet />
        </SplitView.Detail>
      </SplitView>
    </Section>
  )
}
