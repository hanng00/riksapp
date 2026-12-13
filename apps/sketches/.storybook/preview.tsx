import type { Preview } from "@storybook/react-vite"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router"

import "@workspace/ui/globals.css"

const queryClient = new QueryClient()

const preview: Preview = {
  parameters: { layout: "fullscreen" },
  decorators: [
    // The app's components link with TanStack Router: give each story one.
    (Story) => {
      const router = createRouter({
        routeTree: createRootRoute({ component: () => <Story /> }),
        history: createMemoryHistory(),
      })
      return (
        <QueryClientProvider client={queryClient}>
          <RouterProvider router={router} />
        </QueryClientProvider>
      )
    },
  ],
}
export default preview
