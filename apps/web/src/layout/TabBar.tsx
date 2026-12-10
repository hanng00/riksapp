import { Link, useMatchRoute } from "@tanstack/react-router"
import { MessageCircleIcon, SunIcon, UsersIcon } from "lucide-react"

/** The app's three places, the same on every screen that has a list. */
const TABS = [
  { to: "/", label: "Chattar", Icon: MessageCircleIcon },
  { to: "/idag", label: "Idag", Icon: SunIcon },
  { to: "/ledamoter", label: "Ledamöter", Icon: UsersIcon },
] as const

export function TabBar() {
  const matchRoute = useMatchRoute()
  // An MP's phone and its chats are part of Ledamöter.
  const inMembers =
    !!matchRoute({ to: "/ledamoter" }) || !!matchRoute({ to: "/$iid", fuzzy: true })
  const current = inMembers
    ? "/ledamoter"
    : matchRoute({ to: "/idag" })
      ? "/idag"
      : "/"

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
