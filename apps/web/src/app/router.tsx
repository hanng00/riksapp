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
import { V2Frame } from "@/features/v2/V2"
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
// a URL; the frame draws the bar and the layer. Static, so it wins over `/$iid`.
const str = (v: unknown) => (typeof v === "string" && v ? v : undefined)

const v2Route = createRoute({
  getParentRoute: () => rootRoute,
  path: "v2",
  errorComponent: RouteError,
})

const v2HomeRoute = createRoute({
  getParentRoute: () => v2Route,
  path: "/",
  validateSearch: (s: Record<string, unknown>): { vecka?: number } => {
    const v = Number(s.vecka)
    return Number.isInteger(v) && v > 0 ? { vecka: v } : {}
  },
  component: function V2Home() {
    const { vecka } = v2HomeRoute.useSearch()
    return <V2Frame s={{ kind: "hem", vecka: vecka ?? 0 }} />
  },
})

const v2SearchRoute = createRoute({
  getParentRoute: () => v2Route,
  path: "sok",
  component: () => <V2Frame s={{ kind: "sok" }} />,
})

const v2CaseRoute = createRoute({
  getParentRoute: () => v2Route,
  path: "arende/$dokId",
  component: function V2Case() {
    const { dokId } = v2CaseRoute.useParams()
    return <V2Frame s={{ kind: "arende", id: dokId }} />
  },
})

const v2VoteRoute = createRoute({
  getParentRoute: () => v2Route,
  path: "arende/$dokId/punkt/$punkt",
  component: function V2Vote() {
    const { dokId, punkt } = v2VoteRoute.useParams()
    return <V2Frame s={{ kind: "omrostning", id: dokId, punkt }} />
  },
})

const v2SourcesRoute = createRoute({
  getParentRoute: () => v2Route,
  path: "arende/$dokId/kallor",
  component: function V2Sources() {
    const { dokId } = v2SourcesRoute.useParams()
    return <V2Frame s={{ kind: "kallor", id: dokId }} />
  },
})

const v2PartyRoute = createRoute({
  getParentRoute: () => v2Route,
  path: "parti/$parti",
  validateSearch: (
    s: Record<string, unknown>
  ): { utskott?: string; med?: string; from?: string } => ({
    utskott: str(s.utskott),
    med: str(s.med),
    from: str(s.from),
  }),
  component: function V2Party() {
    const { parti } = v2PartyRoute.useParams()
    const { utskott, med, from } = v2PartyRoute.useSearch()
    return (
      <V2Frame
        s={{
          kind: "parti",
          parti,
          utskott: utskott ?? null,
          med,
          from: from ?? "",
        }}
      />
    )
  },
})

const routeTree = rootRoute.addChildren([
  homeRoute.addChildren([feedRoute, caseRoute, dmRoute, storyRoute]),
  v1Route.addChildren([
    v1HomeRoute,
    v1SearchRoute,
    v1DuRoute,
    v1CaseRoute,
    v1PartyRoute,
  ]),
  v2Route.addChildren([
    v2HomeRoute,
    v2SearchRoute,
    v2CaseRoute,
    v2VoteRoute,
    v2SourcesRoute,
    v2PartyRoute,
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
