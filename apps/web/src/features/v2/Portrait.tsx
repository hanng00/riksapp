import { useState } from "react"
import type { Person } from "@workspace/shared"
import { cn } from "@workspace/ui/lib/utils"

import { initials, personName } from "@/lib/riksdag"

/** A portrait from Riksdagen, on a warm ground; initials where there is none. */
export function Portrait({ p, className }: { p: Person; className?: string }) {
  const [missing, setMissing] = useState(!p.id)
  return (
    <span
      className={cn(
        "grid shrink-0 place-items-center overflow-hidden bg-tint text-footnote font-semibold",
        className
      )}
    >
      {missing ? (
        <span aria-hidden>{initials(p.name)}</span>
      ) : (
        <img
          src={`/api/photo/${p.id}/192`}
          alt={personName(p.name)}
          onError={() => setMissing(true)}
          className="size-full object-cover object-[50%_12%] mix-blend-multiply"
        />
      )}
    </span>
  )
}
