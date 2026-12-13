import { resolve } from "node:path"
import type { StorybookConfig } from "@storybook/react-vite"
import tailwindcss from "@tailwindcss/vite"

// Sketches import the app's own components from apps/web through "@", so
// every option is drawn with the real design system, never a copy of it.
const config: StorybookConfig = {
  stories: ["../src/**/*.stories.tsx"],
  framework: "@storybook/react-vite",
  viteFinal: async (c) => {
    c.plugins = [...(c.plugins ?? []), tailwindcss()]
    c.resolve = {
      ...c.resolve,
      alias: {
        ...(c.resolve?.alias as Record<string, string>),
        "@": resolve(import.meta.dirname, "../../web/src"),
      },
    }
    return c
  },
}
export default config
