import { cn } from "@workspace/ui/lib/utils"

import { party } from "@/lib/riksdag"

/** Parties as small overlapping circles in their colours, e.g. under a poll option. */
export function PartyFaces({
  parties,
  className,
}: {
  parties: string[]
  className?: string
}) {
  return (
    <span
      className={cn("inline-flex -space-x-1.5", className)}
      aria-label={parties.join(", ")}
    >
      {parties.map((p) => (
        <span
          key={p}
          aria-hidden
          title={party(p).name}
          className="grid size-6 place-items-center rounded-full border-2 border-card text-[9px] font-bold text-white"
          style={{ backgroundColor: party(p).color }}
        >
          {p}
        </span>
      ))}
    </span>
  )
}
