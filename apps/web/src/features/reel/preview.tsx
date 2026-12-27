/**
 * The reel tool as a page of its own, to try on a phone without deploying
 * the app: the same screens, with the ärende saved in the page instead of
 * fetched. Built by reel-preview/vite.config.ts; the app never loads it.
 */
import { StrictMode } from "react"
import { createRoot } from "react-dom/client"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router"
import { Case } from "@workspace/shared"

import "@workspace/ui/globals.css"
import "@/motion.css"
import saved from "../../../test/fixtures/HE01SoU3.json"

import { REEL, REEL_PATH } from "./model"
import ReelTool from "./ReelTool"

// The page can't have addresses of its own there, so the step is remembered.
const KEY = "reel-step"
const remembered = () => {
  try {
    return sessionStorage.getItem(KEY) ?? REEL_PATH
  } catch {
    return REEL_PATH
  }
}
const history = createMemoryHistory({ initialEntries: [remembered()] })
history.subscribe(({ location }) => {
  try {
    sessionStorage.setItem(KEY, location.pathname)
  } catch {
    // Storage is off: a reload starts from the draft.
  }
})

function Page() {
  return (
    <div className="h-svh bg-background">
      <ReelTool />
    </div>
  )
}

const router = createRouter({
  history,
  routeTree: createRootRoute({
    component: Page,
    // Every step is drawn by the page itself.
    notFoundComponent: () => null,
  }),
})

const queryClient = new QueryClient()
queryClient.setQueryData(["flow", "case", REEL.dokId], Case.parse(saved))

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router as never} />
    </QueryClientProvider>
  </StrictMode>
)
