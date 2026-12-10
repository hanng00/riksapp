import { QueryClient } from "@tanstack/react-query"
import {
  createRootRouteWithContext,
  createRoute,
  createRouter,
  Outlet,
  retainSearchParams,
} from "@tanstack/react-router"
import { PhoneFrame } from "@/components/PhoneFrame"
import { queries } from "@/lib/queries"
import {
  CURRENT_RM,
  HomeSearch,
  PhoneSearch,
  RootSearch,
  StorySearch,
} from "@/lib/search"
import { AccountPicker } from "@/screens/AccountPicker"
import { CaseScreen } from "@/screens/CaseScreen"
import { ChatScreen } from "@/screens/ChatScreen"
import { DmScreen } from "@/screens/DmScreen"
import { Home } from "@/screens/home/Home"
import { NotFound } from "@/screens/NotFound"
import { Phone } from "@/screens/Phone"
import { RouteError } from "@/screens/RouteError"
import { StoryScreen } from "@/screens/StoryScreen"

const rootRoute = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  // The riksmöte travels with every link once picked.
  validateSearch: RootSearch,
  search: { middlewares: [retainSearchParams(["rm"])] },
  component: () => (
    <PhoneFrame>
      <Outlet />
    </PhoneFrame>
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
  component: Home,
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

const pickerRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "ledamoter",
  component: AccountPicker,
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
  component: Phone,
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
  homeRoute.addChildren([feedRoute, caseRoute, dmRoute, storyRoute]),
  pickerRoute,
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
