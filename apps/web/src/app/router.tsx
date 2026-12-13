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
  V1HomeSearch,
  V1PartySearch,
} from "@/lib/search"
import { CaseScreen } from "@/features/case/CaseScreen"
import { DmScreen } from "@/features/dm/DmScreen"
import { FeedLayout } from "@/features/feed/FeedLayout"
import { ChatScreen } from "@/features/members/ChatScreen"
import { MemberLayout } from "@/features/members/MemberLayout"
import { MemberPicker } from "@/features/members/MemberPicker"
import { StoryScreen } from "@/features/today/StoryScreen"
import { V2Shell, v2Transition } from "@/features/v2/V2"
import { V1CaseScreen } from "@/features/v1/CaseScreen"
import { V1Layout } from "@/features/v1/V1Layout"
import { PartyScreen as V1PartyScreen } from "@/features/v1/PartyScreen"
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

// v1, tried out beside the current app: Hem · Sök · Du, the ärende landing,
// and a party in context. Static, so it wins over an MP's `/$iid`.
const v1Route = createRoute({
  getParentRoute: () => rootRoute,
  path: "v1",
  validateSearch: V1HomeSearch,
  search: { middlewares: [retainSearchParams(["vecka"])] },
  component: V1Layout,
  errorComponent: RouteError,
})

const v1HomeRoute = createRoute({
  getParentRoute: () => v1Route,
  path: "/",
  loaderDeps: ({ search }) => ({ vecka: search.vecka ?? 0 }),
  loader: ({ context: { queryClient }, deps }) => {
    void queryClient.prefetchQuery(queries.v1Home(deps.vecka))
  },
})

const v1SearchRoute = createRoute({
  getParentRoute: () => v1Route,
  path: "sok",
})

const v1DuRoute = createRoute({
  getParentRoute: () => v1Route,
  path: "du",
})

const v1CaseRoute = createRoute({
  getParentRoute: () => v1Route,
  path: "arende/$dokId",
  loader: ({ context: { queryClient }, params }) => {
    void queryClient.prefetchQuery(queries.case(params.dokId))
  },
  component: V1CaseScreen,
})

const v1PartyRoute = createRoute({
  getParentRoute: () => v1Route,
  path: "parti/$parti",
  validateSearch: V1PartySearch,
  loaderDeps: ({ search }) => ({ utskott: search.utskott }),
  loader: ({ context: { queryClient }, params, deps }) => {
    void queryClient.prefetchQuery(queries.v1Party(params.parti, deps.utskott))
  },
  component: V1PartyScreen,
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

// v2: the flows as the app, beside v1 until the switch-over. Every layer is
// a URL; the shell reads the screen from the address and lays it out for a
// phone or a wide screen. Static, so it wins over `/$iid`.
const v2Route = createRoute({
  getParentRoute: () => rootRoute,
  path: "v2",
  component: V2Shell,
  errorComponent: RouteError,
})
const v2Child = (path: string) =>
  createRoute({ getParentRoute: () => v2Route, path, component: () => null })
const v2Children = [
  "/",
  "sok",
  "arende/$dokId",
  "arende/$dokId/punkt/$punkt",
  "arende/$dokId/kallor",
  "parti/$parti",
  "trender",
  "trender/$id",
  "vecka/$week",
].map(v2Child)

const routeTree = rootRoute.addChildren([
  homeRoute.addChildren([feedRoute, caseRoute, dmRoute, storyRoute]),
  v1Route.addChildren([
    v1HomeRoute,
    v1SearchRoute,
    v1DuRoute,
    v1CaseRoute,
    v1PartyRoute,
  ]),
  v2Route.addChildren(v2Children),
  pickerRoute,
  partiesRoute.addChildren([partyRoute]),
  phoneRoute.addChildren([chatRoute]),
])

const isV2 = (p: string) => p === "/v2" || p.startsWith("/v2/")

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
        !fromLocation || !pathChanged
          ? false
          : isV2(fromLocation.pathname) && isV2(toLocation.pathname)
            ? [v2Transition(fromLocation.pathname, toLocation.pathname)]
            : [direction(fromLocation.pathname, toLocation.pathname)],
    },
  })
}

declare module "@tanstack/react-router" {
  interface Register {
    router: ReturnType<typeof createAppRouter>
  }
}
