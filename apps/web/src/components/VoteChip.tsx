import type { VoteChoice } from "@workspace/shared"
import { cn } from "@workspace/ui/lib/utils"

import { voteColor } from "@/lib/riksdag"

/** A vote as a small reaction: coloured dot and the word. */
export function VoteChip({
  vote,
  className,
}: {
  vote: VoteChoice
  className?: string
}) {
  return (
    <span
      className={cn(
        "inline-flex h-6 items-center gap-1.5 rounded-full bg-card px-2.5 text-xs font-semibold shadow-[0_0_0_1px_var(--border)]",
        className
      )}
    >
      <span
        className="size-2 rounded-full"
        style={{ backgroundColor: voteColor(vote) }}
      />
      {vote}
    </span>
  )
}
