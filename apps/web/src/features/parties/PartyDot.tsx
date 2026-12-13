import { cn } from "@workspace/ui/lib/utils"

import { party } from "@/lib/riksdag"

/** A party as a round badge in its colour, the size of an avatar. */
export function PartyDot({
  party: code,
  className,
}: {
  party: string
  className?: string
}) {
  return (
    <span
      aria-hidden
      className={cn(
        "grid size-10 shrink-0 place-items-center rounded-full text-[13px] font-bold text-white",
        className
      )}
      style={{ backgroundColor: party(code).color }}
    >
      {code}
    </span>
  )
}
