import { useDeferredValue, useState } from "react"
import { Outlet, useRouterState } from "@tanstack/react-router"

import { FeedList } from "@/features/feed/FeedList"
import { SearchResults } from "@/features/feed/SearchResults"
import { SearchField, SidebarHeader } from "@/layout/SidebarHeader"
import { SplitView } from "@/layout/SplitView"

/**
 * The front door, for anyone: today's stories, every ärende and question as
 * a chat, and search. The open chat shows beside the list on a wide screen.
 */
export function FeedLayout() {
  // The committed location, not the one being loaded, so a screen's
  // transition snapshots the pane that was really showing.
  const open = useRouterState({
    select: (s) => (s.resolvedLocation ?? s.location).pathname !== "/",
  })
  const [query, setQuery] = useState("")
  const q = useDeferredValue(query.trim())

  return (
    <SplitView open={open}>
      <SplitView.Sidebar>
        <SidebarHeader title="RiksApp" accent>
          <SearchField
            label="Sök i riksdagen"
            placeholder="Sök, t.ex. gårdsförsäljning"
            value={query}
            onChange={setQuery}
          />
        </SidebarHeader>
        <SplitView.Body>{q ? <SearchResults q={q} /> : <FeedList />}</SplitView.Body>
      </SplitView.Sidebar>
      <SplitView.Detail
        empty={
          <SplitView.Empty title="Riksdagen som chattar">
            Varje ärende är en gruppchatt som slutar i en omröstning, och varje
            fråga till en minister är ett DM. Välj en chatt till vänster.
          </SplitView.Empty>
        }
      >
        <Outlet />
      </SplitView.Detail>
    </SplitView>
  )
}
