import type { ReactNode } from "react"
import { useRouterState } from "@tanstack/react-router"

/**
 * The app window. On a phone it is the screen; on a wide screen it is a
 * desktop messaging app, list on the left and the open chat on the right.
 * v2 is a paper, not an app window: it gets the whole page.
 */
export function AppShell({ children }: { children: ReactNode }) {
  const paper = useRouterState({
    select: (r) => /^\/v2(\/|$)/.test(r.location.pathname),
  })
  if (paper) return <div className="h-svh bg-background">{children}</div>
  return (
    <div className="h-svh xl:px-6 xl:py-5">
      <main className="mx-auto flex h-full max-w-[1600px] overflow-hidden bg-card xl:rounded-xl xl:shadow-[0_0_0_1px_var(--border),0_10px_40px_-12px_rgb(0_0_0/0.2)]">
        {children}
      </main>
    </div>
  )
}
