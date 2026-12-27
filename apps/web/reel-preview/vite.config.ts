import { resolve } from "node:path"
import tailwindcss from "@tailwindcss/vite"
import react from "@vitejs/plugin-react"
import { defineConfig } from "vite"

// The reel prototype as static files, to look at without deploying the app:
// `pnpm --filter web preview:reel` writes them to dist/reel-preview.
export default defineConfig({
  root: import.meta.dirname,
  base: "./",
  publicDir: false,
  plugins: [react(), tailwindcss()],
  resolve: { alias: { "@": resolve(import.meta.dirname, "../src") } },
  build: {
    outDir: resolve(import.meta.dirname, "../dist/reel-preview"),
    emptyOutDir: true,
  },
})
