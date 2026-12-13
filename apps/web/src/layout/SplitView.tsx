import { createContext, use, type ReactNode } from "react"
import { cn } from "@workspace/ui/lib/utils"

import { TabBar } from "@/layout/TabBar"

/** Whether the detail pane holds something; on a phone it then has the screen. */
const DetailOpen = createContext(false)
/** The tab bar under the list; v1 brings its own. */
const Tabs = createContext<ReactNode>(null)

/**
 * The two panes of a messaging app: a sidebar list and the open item. On a
 * phone only one shows: the list, or the item once one is open.
 *
 *   <SplitView open={open}>
 *     <SplitView.Sidebar>…</SplitView.Sidebar>
 *     <SplitView.Detail empty={<SplitView.Empty title="…">…</SplitView.Empty>}>
 *       <Outlet />
 *     </SplitView.Detail>
 *   </SplitView>
 */
export function SplitView({
  open,
  tabs,
  children,
}: {
  /** An item is open: on a phone, give it the screen. */
  open: boolean
  /** In place of the app's tab bar. */
  tabs?: ReactNode
  children: ReactNode
}) {
  return (
    <DetailOpen value={open}>
      <Tabs value={tabs ?? <TabBar />}>{children}</Tabs>
    </DetailOpen>
  )
}

/** The list side: a header, its scrolling content, and the app's tab bar. */
function Sidebar({ children }: { children: ReactNode }) {
  const open = use(DetailOpen)
  return (
    <aside
      style={{ viewTransitionName: "list" }}
      className={cn(
        "flex w-full min-w-0 flex-col md:w-[380px] md:shrink-0 md:border-r lg:w-[420px]",
        open && "hidden md:flex"
      )}
    >
      {children}
      {use(Tabs)}
    </aside>
  )
}

/** The sidebar's scrolling part. */
function Body({
  children,
  className,
}: {
  children: ReactNode
  className?: string
}) {
  return (
    <div aria-live="polite" className={cn("flex-1 overflow-y-auto", className)}>
      {children}
    </div>
  )
}

/** The open item, or `empty` beside the list while nothing is open. */
function Detail({
  empty,
  children,
}: {
  empty: ReactNode
  children?: ReactNode
}) {
  const open = use(DetailOpen)
  return (
    <section
      style={{ viewTransitionName: "conversation" }}
      className={cn(
        "min-w-0 flex-1 flex-col bg-wallpaper",
        open ? "flex" : "hidden md:flex"
      )}
    >
      {open ? children : empty}
    </section>
  )
}

/** The detail pane before anything is open: say what this is and what to do. */
function Empty({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="grid flex-1 place-items-center p-10 text-center">
      <div className="max-w-sm">
        <p className="text-[28px] font-light tracking-tight">{title}</p>
        <p className="mt-3 text-sm text-muted-foreground">{children}</p>
      </div>
    </div>
  )
}

SplitView.Sidebar = Sidebar
SplitView.Body = Body
SplitView.Detail = Detail
SplitView.Empty = Empty
