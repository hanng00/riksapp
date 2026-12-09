import type { CSSProperties } from "react"
import { cn } from "@workspace/ui/lib/utils"
import {
  Avatar,
  AvatarFallback,
  AvatarImage,
} from "@workspace/ui/components/avatar"

import { initials, party } from "@/lib/riksdag"

interface MpAvatarProps {
  name: string
  partyCode: string
  photo?: string
  className?: string
}

/** Portrait with a ring in the party's colour; initials while it loads. */
export function MpAvatar({ name, partyCode, photo, className }: MpAvatarProps) {
  const { color } = party(partyCode)
  return (
    <Avatar
      className={cn("size-10 ring-2 ring-offset-2 ring-offset-card", className)}
      style={{ "--tw-ring-color": color } as CSSProperties}
    >
      {photo && (
        <AvatarImage src={photo} alt="" className="object-cover object-top" />
      )}
      <AvatarFallback className="text-xs font-semibold text-muted-foreground">
        {initials(name)}
      </AvatarFallback>
    </Avatar>
  )
}
