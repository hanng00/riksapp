import { cloudflare } from "@cloudflare/vite-plugin"
import { defineConfig } from "vite"

// Share local storage with apps/web, so `pnpm dev` there shows what this
// Workflow wrote. D1 databases are kept per Worker unless they have an id,
// so in dev both Workers give the search index the same one.
export default defineConfig(({ command }) => ({
  plugins: [
    cloudflare({
      persistState: { path: "../web/.cloudflare/state" },
      // apps/web's dev server takes the default 9229; starting together, both would.
      inspectorPort: 9230,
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
}))
