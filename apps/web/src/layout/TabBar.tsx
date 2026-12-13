import { Link, useMatches } from "@tanstack/react-router"
import { MessageCircleIcon, SunIcon, UsersIcon, VoteIcon } from "lucide-react"

/** The app's places, the same on every screen that has a list. */
const TABS = [
  { to: "/", label: "Chattar", Icon: MessageCircleIcon },
  { to: "/idag", label: "Idag", Icon: SunIcon },
  { to: "/ledamoter", label: "Ledamöter", Icon: UsersIcon },
  { to: "/partier", label: "Partier", Icon: VoteIcon },
] as const

export function TabBar() {
  // The section is the route the screen sits under, not the URL's shape:
  // "/arende/x" and an MP's "/0123…" both have one segment and a child.
  const current = useMatches({
    select: (ms) => {
      const ids: string[] = ms.map((m) => m.routeId)
      if (ids.includes("/ledamoter") || ids.includes("/$iid"))
        return "/ledamoter"
      if (ids.includes("/home/idag")) return "/idag"
      if (ids.includes("/partier")) return "/partier"
      return "/"
    },
  })

  return (
    <nav aria-label="Flikar" className="flex border-t">
      {TABS.map(({ to, label, Icon }) => (
        <Link
          key={to}
          to={to}
          // Keep the riksmöte; drop everything section-specific.
          search={(s) => ({ rm: s.rm })}
          aria-current={current === to ? "page" : undefined}
          className="press flex min-h-14 flex-1 flex-col items-center gap-0.5 pt-2 pb-3 text-[11px] text-muted-foreground aria-[current=page]:text-primary"
        >
          <Icon className="size-[22px]" aria-hidden />
          {label}
        </Link>
      ))}
    </nav>
  )
}
