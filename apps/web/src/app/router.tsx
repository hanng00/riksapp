import { lazy, Suspense } from "react"
import { QueryClient } from "@tanstack/react-query"
import {
  createRootRouteWithContext,
  createRoute,
  createRouter,
  redirect,
  useRouterState,
} from "@tanstack/react-router"
import { NotFound } from "@/app/NotFound"
import { RouteError } from "@/app/RouteError"
import { legacyHref } from "@/features/v2/legacy"
import { V2Shell, v2Transition } from "@/features/v2/V2"

// The reporter's reel tool: a prototype with no link to it, loaded on its own.
const ReelTool = lazy(() => import("@/features/reel/ReelTool"))

function Shell() {
  const reel = useRouterState({
    select: (r) => r.location.pathname.startsWith("/reel/"),
  })
  return (
    <div className="h-svh bg-background">
      {reel ? (
        <Suspense>
          <ReelTool />
        </Suspense>
      ) : (
        <V2Shell />
      )}
    </div>
  )
}

// The app: every layer is a URL; the shell reads the screen from the address
// and lays it out for a phone or a wide screen. Links from before (/v2/…,
// /v1/…, the chat app's /arende/… and /dm/…) are moved to their new address
// before anything renders.
const rootRoute = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  beforeLoad: ({ location }) => {
    const to = legacyHref(location.pathname, location.searchStr, location.hash)
    if (to !== null) throw redirect({ href: to, replace: true })
  },
  component: Shell,
  errorComponent: RouteError,
  notFoundComponent: NotFound,
})
const child = (path: string) =>
  createRoute({ getParentRoute: () => rootRoute, path, component: () => null })
const routeTree = rootRoute.addChildren(
  [
    "/",
    "sok",
    "arende/$dokId",
    "arende/$dokId/punkt/$punkt",
    "arende/$dokId/kallor",
    "parti/$parti",
    "trender",
    "trender/$id",
    "vecka/$week",
    "om",
    "ai",
    "reel/$dokId/$punkt",
    "reel/$dokId/$punkt/$steg",
    "$",
  ].map(child)
)

export function createAppRouter(queryClient: QueryClient) {
  return createRouter({
    routeTree,
    context: { queryClient },
    defaultPreload: "intent",
    // TanStack Query owns freshness; the router just asks it.
    defaultPreloadStaleTime: 0,
    scrollRestoration: true,
    // Layers push and pop like a phone's; motion.css says how.
    defaultViewTransition: {
      types: ({ fromLocation, toLocation, pathChanged }) =>
        !fromLocation || !pathChanged
          ? false
          : [v2Transition(fromLocation.pathname, toLocation.pathname)],
    },
  })
}

declare module "@tanstack/react-router" {
  interface Register {
    router: ReturnType<typeof createAppRouter>
  }
}
