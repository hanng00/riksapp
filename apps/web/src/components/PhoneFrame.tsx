import type { ReactNode } from "react"

/**
 * The app window. On a phone it is the screen; on a wide screen it is a
 * desktop messaging app, list on the left and the open chat on the right.
 */
export function PhoneFrame({ children }: { children: ReactNode }) {
  return (
    <div className="h-svh xl:px-6 xl:py-5">
      <main className="mx-auto flex h-full max-w-[1600px] overflow-hidden bg-card xl:rounded-xl xl:shadow-[0_0_0_1px_var(--border),0_10px_40px_-12px_rgb(0_0_0/0.2)]">
        {children}
      </main>
    </div>
  )
}
