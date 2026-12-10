import type { ReactNode } from "react"
import { cn } from "@workspace/ui/lib/utils"

/**
 * The two panes of a messaging app. On a phone only one shows: the list,
 * or the conversation once one is open.
 */
export function ListPane({
  hidden,
  children,
}: {
  /** A conversation is open: on a phone, give it the screen. */
  hidden?: boolean
  children: ReactNode
}) {
  return (
    <aside
      style={{ viewTransitionName: "list" }}
      className={cn(
        "flex w-full min-w-0 flex-col md:w-[380px] md:shrink-0 md:border-r lg:w-[420px]",
        hidden && "hidden md:flex"
      )}
    >
      {children}
    </aside>
  )
}

export function ConversationPane({
  open,
  children,
}: {
  open: boolean
  children: ReactNode
}) {
  return (
    <section
      style={{ viewTransitionName: "conversation" }}
      className={cn(
        "min-w-0 flex-1 flex-col bg-wallpaper",
        open ? "flex" : "hidden md:flex"
      )}
    >
      {children}
    </section>
  )
}

/** The right pane before anything is open: say what this is and what to do. */
export function EmptyConversation({
  title,
  children,
}: {
  title: string
  children: ReactNode
}) {
  return (
    <div className="grid flex-1 place-items-center p-10 text-center">
      <div className="max-w-sm">
        <p className="text-[28px] font-light tracking-tight">{title}</p>
        <p className="mt-3 text-sm text-muted-foreground">{children}</p>
      </div>
    </div>
  )
}
