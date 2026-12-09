import { cn } from "@workspace/ui/lib/utils"

import { party } from "@/lib/riksdag"

/** A party's short name in its own colour; the full name on hover and for screen readers. */
export function PartyTag({
  code,
  className,
}: {
  code: string
  className?: string
}) {
  const meta = party(code)
  return (
    <abbr
      title={meta.name}
      className={cn(
        "inline-flex h-5 shrink-0 items-center rounded-md px-1.5 text-[11px] font-bold no-underline",
        className
      )}
      style={{
        color: meta.ink,
        backgroundColor: `color-mix(in srgb, ${meta.color} 14%, transparent)`,
      }}
    >
      {code === "-" ? "Vilde" : code}
    </abbr>
  )
}
