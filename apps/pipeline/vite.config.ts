import { cloudflare } from "@cloudflare/vite-plugin"
import { defineConfig } from "vite"

// Share local storage with apps/web, so `pnpm dev` there shows what this
// Workflow wrote.
export default defineConfig({
  plugins: [cloudflare({ persistState: { path: "../web/.cloudflare/state" } })],
})
