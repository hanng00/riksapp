import { QueryClient } from "@tanstack/react-query"
import {
  createRootRouteWithContext,
  createRoute,
  createRouter,
  Outlet,
  retainSearchParams,
} from "@tanstack/react-router"
import { queries } from "@/lib/queries"
import { CURRENT_RM, PhoneSearch, RootSearch } from "@/lib/search"
import { AccountPicker } from "@/screens/AccountPicker"
import { ChatScreen } from "@/screens/ChatScreen"
import { NoChatSelected } from "@/screens/NoChatSelected"
import { NotFound } from "@/screens/NotFound"
import { Phone } from "@/screens/Phone"
import { RouteError } from "@/screens/RouteError"

const rootRoute = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  // The riksmöte travels with every link once picked.
  validateSearch: RootSearch,
  search: { middlewares: [retainSearchParams(["rm"])] },
  component: Outlet,
  notFoundComponent: NotFound,
})

const pickerRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/",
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

const noChatRoute = createRoute({
  getParentRoute: () => phoneRoute,
  path: "/",
  component: NoChatSelected,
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
  pickerRoute,
  phoneRoute.addChildren([noChatRoute, chatRoute]),
])

export function createAppRouter(queryClient: QueryClient) {
  return createRouter({
    routeTree,
    context: { queryClient },
    defaultPreload: "intent",
    // TanStack Query owns freshness; the router just asks it.
    defaultPreloadStaleTime: 0,
    scrollRestoration: true,
  })
}

declare module "@tanstack/react-router" {
  interface Register {
    router: ReturnType<typeof createAppRouter>
  }
}
