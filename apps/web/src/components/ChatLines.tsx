import type { ReactNode } from "react"

/** A date or stage between messages, like a messaging app's day divider. */
export function Divider({ children }: { children: ReactNode }) {
  return (
    <p className="mx-auto mt-5 mb-2 w-fit max-w-[90%] rounded-lg bg-card/90 px-3 py-1 text-center text-xs text-muted-foreground shadow-[0_1px_0.5px_rgb(0_0_0/0.06)]">
      {children}
    </p>
  )
}

/** A small line from the app itself, under or between messages. */
export function Note({ children }: { children: ReactNode }) {
  return (
    <p className="mx-auto mt-2 max-w-[88%] text-center text-xs text-muted-foreground">
      {children}
    </p>
  )
}
