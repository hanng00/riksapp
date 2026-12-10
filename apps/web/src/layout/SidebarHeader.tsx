import type { ReactNode } from "react"
import { SearchIcon } from "lucide-react"
import { Input } from "@workspace/ui/components/input"
import { cn } from "@workspace/ui/lib/utils"

/** A sidebar's large title, with an action at its side and anything below it. */
export function SidebarHeader({
  title,
  accent,
  action,
  children,
}: {
  title: string
  /** The app's name, in its colour, rather than a section's. */
  accent?: boolean
  action?: ReactNode
  children?: ReactNode
}) {
  return (
    <header className="px-4 pt-5 pb-2">
      <div className="flex min-h-11 items-center gap-2.5">
        <h1
          className={cn(
            "min-w-0 flex-1 truncate text-[30px] leading-tight font-bold tracking-tight",
            accent && "text-primary"
          )}
        >
          {title}
        </h1>
        {action}
      </div>
      {children}
    </header>
  )
}

/** The search field under a sidebar's title. */
export function SearchField({
  label,
  placeholder,
  value,
  onChange,
}: {
  label: string
  placeholder: string
  value: string
  onChange: (value: string) => void
}) {
  return (
    <label className="relative mt-2 block">
      <span className="sr-only">{label}</span>
      <SearchIcon className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
      <Input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="h-9 rounded-[10px] border-none bg-muted pl-9 text-base shadow-none"
      />
    </label>
  )
}

/** A row of pill links that pick what a list shows. */
export function ChipNav({ label, children }: { label: string; children: ReactNode }) {
  return (
    <nav
      aria-label={label}
      className="flex gap-1.5 overflow-x-auto px-4 py-2.5 [scrollbar-width:none]"
    >
      {children}
    </nav>
  )
}

/** The look of one chip; pass it to a Link's className. */
export const chipClass =
  "press flex h-8 shrink-0 items-center rounded-full border px-3 text-sm aria-[current=page]:border-foreground aria-[current=page]:bg-foreground aria-[current=page]:text-background"

/** Sections of one place, as a segmented control: a track with the current one raised. */
export function SegmentedNav({ label, children }: { label: string; children: ReactNode }) {
  return (
    <nav aria-label={label} className="mx-4 my-2 flex rounded-[10px] bg-muted p-0.5">
      {children}
    </nav>
  )
}

/** The look of one segment; pass it to a Link's className. */
export const segmentClass =
  "press flex h-8 flex-1 items-center justify-center rounded-lg text-[13px] font-medium text-muted-foreground transition-colors aria-[current=page]:bg-card aria-[current=page]:text-foreground aria-[current=page]:shadow-[0_1px_2px_rgb(0_0_0/0.12)]"
