import { cn } from "@workspace/ui/lib/utils"

import { initials, party } from "@/lib/riksdag"

/** A speaker as a chat shows them: initials on their party's colour. */
export function Face({
  name,
  partyCode,
  className,
}: {
  name: string
  partyCode: string
  className?: string
}) {
  return (
    <span
      aria-hidden
      className={cn(
        "inline-grid size-[30px] shrink-0 place-items-center rounded-full text-[11px] font-bold text-white",
        className
      )}
      style={{ backgroundColor: party(partyCode).color }}
    >
      {initials(name).toUpperCase()}
    </span>
  )
}
