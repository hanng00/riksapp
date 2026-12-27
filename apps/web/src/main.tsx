import { StrictMode } from "react"
import { createRoot } from "react-dom/client"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { RouterProvider } from "@tanstack/react-router"
import posthog from "posthog-js"

import "@workspace/ui/globals.css"
import "@/motion.css"
import { ApiError } from "@/lib/api"
import { createAppRouter } from "@/app/router"
import { seedPage } from "@/lib/seed"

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

seedPage(queryClient)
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

// PostHog: page views, clicks and funnels. Kept in memory only (no cookies,
// no localStorage), so like the beacon it needs no consent banner; a reload
// counts as a new visitor. Production builds only, so local dev stays out.
// The project key is public by design.
if (import.meta.env.PROD) {
  posthog.init("phc_ArrF2C7o56abTFnKbwx3GL7qGhAB1YQuGuv0JsMQcKz", {
    api_host: "https://eu.i.posthog.com",
    persistence: "memory",
    person_profiles: "identified_only",
    capture_pageview: "history_change",
    capture_pageleave: true,
  })
}

// WGO: page views, clicks, errors and load times. By default its script keeps
// a visitor id in localStorage and can load session replay, surveys and page
// edits when they are switched on in its dashboard; the flags below turn all
// of that off, so like the two above it stores nothing on the device.
// Production builds only. The write key is public by design.
if (import.meta.env.PROD) {
  const s = document.createElement("script")
  s.async = true
  s.src = "https://app.wgo-analytics.com/sdk/v1/wgo.js"
  s.dataset.writeKey = "wk_OmybQv4NNZDoD2Cs4MfGRgz8"
  s.dataset.endpoint = "https://app.wgo-analytics.com"
  s.dataset.cookieless = "true"
  s.dataset.record = "false"
  s.dataset.surveys = "false"
  s.dataset.flags = "false"
  document.head.append(s)
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  </StrictMode>
)
