import { StrictMode } from "react"
import { createRoot } from "react-dom/client"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { RouterProvider } from "@tanstack/react-router"

import "@workspace/ui/globals.css"
import "@/motion.css"
import { ApiError } from "@/lib/api"
import { createAppRouter } from "@/app/router"

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      // Retry Riksdagen hiccups, not answers like "no such MP".
      retry: (failures, error) =>
        failures < 2 && !(error instanceof ApiError && error.status < 500),
      refetchOnWindowFocus: false,
    },
  },
})

const router = createAppRouter(queryClient)

// Cloudflare Web Analytics: no cookies, no personal data, page views per
// path (SPA navigations included). Only when a site token is set at build.
const beacon = import.meta.env.VITE_CF_BEACON_TOKEN as string | undefined
if (beacon) {
  const s = document.createElement("script")
  s.defer = true
  s.src = "https://static.cloudflareinsights.com/beacon.min.js"
  s.dataset.cfBeacon = JSON.stringify({ token: beacon, spa: true })
  document.head.append(s)
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  </StrictMode>
)
