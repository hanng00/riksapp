import { StrictMode } from "react"
import { createRoot } from "react-dom/client"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { RouterProvider } from "@tanstack/react-router"

import "@fontsource-variable/figtree"
import "@workspace/ui/globals.css"
import { ApiError } from "@/lib/api"
import { createAppRouter } from "@/router"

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

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  </StrictMode>
)
