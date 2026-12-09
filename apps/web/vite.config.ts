import { resolve } from "node:path"
import { cloudflare } from "@cloudflare/vite-plugin"
import tailwindcss from "@tailwindcss/vite"
import react from "@vitejs/plugin-react"
import { defineConfig } from "vite"

// The app and its Worker build together: `cf dev` serves both on one origin,
// and `cf build` bundles the client as the Worker's static assets. In dev the
// search index gets a fixed id, so apps/pipeline's dev server writes to it.
export default defineConfig(({ command }) => ({
  plugins: [
    react(),
    tailwindcss(),
    cloudflare({
      config:
        command === "serve"
          ? (c) => {
              const search = c.worker.env?.SEARCH
              if (search?.type === "d1") search.id ??= "riksapp-search-local"
              return c
            }
          : undefined,
    }),
  ],
  resolve: {
    alias: {
      "@": resolve(import.meta.dirname, "./src"),
    },
  },
}))
