import { QueryClient } from "@tanstack/react-query"
import {
  createRootRouteWithContext,
  createRoute,
  createRouter,
  Outlet,
  retainSearchParams,
} from "@tanstack/react-router"
import { AppShell } from "@/app/AppShell"
import { NotFound } from "@/app/NotFound"
import { RouteError } from "@/app/RouteError"
import { queries } from "@/lib/queries"
import {
  CURRENT_RM,
  HomeSearch,
  PartiesSearch,
  PhoneSearch,
  RootSearch,
  StorySearch,
} from "@/lib/search"
import { CaseScreen } from "@/features/case/CaseScreen"
import { DmScreen } from "@/features/dm/DmScreen"
import { FeedLayout } from "@/features/feed/FeedLayout"
import { ChatScreen } from "@/features/members/ChatScreen"
import { MemberLayout } from "@/features/members/MemberLayout"
import { MemberPicker } from "@/features/members/MemberPicker"
import { StoryScreen } from "@/features/today/StoryScreen"
import { V1CaseScreen } from "@/features/v1/CaseScreen"
import { PartiesLayout } from "@/features/parties/PartiesLayout"
import { PartyScreen } from "@/features/parties/PartyScreen"

const rootRoute = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  // The riksmöte travels with every link once picked.
  validateSearch: RootSearch,
  search: { middlewares: [retainSearchParams(["rm"])] },
  component: () => (
    <AppShell>
      <Outlet />
    </AppShell>
  ),
  notFoundComponent: NotFound,
})

// The front door, for anyone: the list of cases and questions, with the
// open one beside it. Static paths here win over an MP's `/$iid`.
const homeRoute = createRoute({
  getParentRoute: () => rootRoute,
  id: "home",
  validateSearch: HomeSearch,
  search: { middlewares: [retainSearchParams(["kind"])] },
  component: FeedLayout,
  errorComponent: RouteError,
})

const feedRoute = createRoute({
  getParentRoute: () => homeRoute,
  path: "/",
  loader: ({ context: { queryClient } }) => {
    void queryClient.prefetchQuery(queries.today())
  },
})

const caseRoute = createRoute({
  getParentRoute: () => homeRoute,
  path: "arende/$dokId",
  loader: ({ context: { queryClient }, params }) => {
    void queryClient.prefetchQuery(queries.case(params.dokId))
  },
  component: CaseScreen,
})

// v1: the ärende landing being tried out beside the current screen.
const v1CaseRoute = createRoute({
  getParentRoute: () => homeRoute,
  path: "v1/arende/$dokId",
  loader: ({ context: { queryClient }, params }) => {
    void queryClient.prefetchQuery(queries.case(params.dokId))
  },
  component: V1CaseScreen,
})

const dmRoute = createRoute({
  getParentRoute: () => homeRoute,
  path: "dm/$dokId",
  loader: ({ context: { queryClient }, params }) => {
    void queryClient.prefetchQuery(queries.dm(params.dokId))
  },
  component: DmScreen,
})

const storyRoute = createRoute({
  getParentRoute: () => homeRoute,
  path: "idag",
  validateSearch: StorySearch,
  component: StoryScreen,
})

const pickerRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "ledamoter",
  component: MemberPicker,
})

// Partierna: who votes with whom. Static, so it wins over an MP's `/$iid`.
const partiesRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "partier",
  validateSearch: PartiesSearch,
  search: { middlewares: [retainSearchParams(["utskott"])] },
  loader: ({ context: { queryClient } }) => {
    void queryClient.prefetchQuery(queries.partyAgreement())
  },
  component: PartiesLayout,
  errorComponent: RouteError,
})

const partyRoute = createRoute({
  getParentRoute: () => partiesRoute,
  path: "$parti",
  component: PartyScreen,
})

const phoneRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "$iid",
  validateSearch: PhoneSearch,
  search: { middlewares: [retainSearchParams(["tab"])] },
  loaderDeps: ({ search }) => ({ rm: search.rm ?? CURRENT_RM }),
  loader: ({ context: { queryClient }, params, deps }) => {
    void queryClient.prefetchQuery(queries.inbox(params.iid, deps.rm))
    return queryClient.ensureQueryData(queries.account(params.iid, deps.rm))
  },
  component: MemberLayout,
  errorComponent: RouteError,
})

const chatRoute = createRoute({
  getParentRoute: () => phoneRoute,
  path: "chats/$chatId",
  loaderDeps: ({ search }) => ({ rm: search.rm ?? CURRENT_RM }),
  loader: ({ context: { queryClient }, params, deps }) => {
    void queryClient.prefetchQuery(queries.reactions(params.iid, deps.rm))
    void queryClient.prefetchQuery(
      queries.chat(params.iid, params.chatId, deps.rm)
    )
  },
  component: ChatScreen,
})

const routeTree = rootRoute.addChildren([
  homeRoute.addChildren([
    feedRoute,
    caseRoute,
    v1CaseRoute,
    dmRoute,
    storyRoute,
  ]),
  pickerRoute,
  partiesRoute.addChildren([partyRoute]),
  phoneRoute.addChildren([chatRoute]),
])

/** Deeper paths are further in: "/" → "/arende/x" pushes, back pops. */
function direction(from: string, to: string) {
  const depth = (p: string) => p.split("/").filter(Boolean).length
  const d = depth(to) - depth(from)
  return d > 0 ? "push" : d < 0 ? "pop" : "swap"
}

export function createAppRouter(queryClient: QueryClient) {
  return createRouter({
    routeTree,
    context: { queryClient },
    defaultPreload: "intent",
    // TanStack Query owns freshness; the router just asks it.
    defaultPreloadStaleTime: 0,
    scrollRestoration: true,
    // Screens push and pop like a phone's; motion.css says how.
    defaultViewTransition: {
      types: ({ fromLocation, toLocation, pathChanged }) =>
        fromLocation && pathChanged
          ? [direction(fromLocation.pathname, toLocation.pathname)]
          : false,
    },
  })
}

declare module "@tanstack/react-router" {
  interface Register {
    router: ReturnType<typeof createAppRouter>
  }
}
