import { useSuspenseQuery } from "@tanstack/react-query"
import { Link, Outlet, useParams } from "@tanstack/react-router"
import { ChevronLeftIcon } from "lucide-react"
import { cn } from "@workspace/ui/lib/utils"

import { MpAvatar } from "@/components/MpAvatar"
import { RiksmoteSelect } from "@/components/RiksmoteSelect"
import { queries } from "@/lib/queries"
import { party } from "@/lib/riksdag"
import { usePhoneTab, useRiksmote, type PhoneTab } from "@/lib/search"
import { ChatList } from "@/screens/phone/ChatList"
import { ProfileTab } from "@/screens/phone/ProfileTab"
import { VotesTab } from "@/screens/phone/VotesTab"

const TABS: { id: PhoneTab; label: string }[] = [
  { id: "chats", label: "Chattar" },
  { id: "votes", label: "Röster" },
  { id: "profile", label: "Profil" },
]

/**
 * An MP's phone. Wide screens show the list and the open chat side by side;
 * narrow screens show one at a time.
 */
export function Phone() {
  const { iid } = useParams({ from: "/$iid" })
  const rm = useRiksmote()
  const tab = usePhoneTab()
  const chatOpen = useParams({ strict: false }).chatId !== undefined
  const { data: account } = useSuspenseQuery(queries.account(iid, rm))

  return (
    <div className="mx-auto flex h-svh max-w-6xl md:p-4 lg:p-6">
      <div className="flex min-w-0 flex-1 overflow-hidden bg-card md:rounded-3xl md:shadow-[0_0_0_1px_var(--border),0_12px_40px_-12px_rgb(26_31_41/0.18)]">
        <aside
          aria-label={`${account.name}s telefon`}
          className={cn(
            "flex w-full flex-col md:w-[380px] md:shrink-0 md:border-r",
            chatOpen && "hidden md:flex"
          )}
        >
          <header className="flex items-center gap-2 px-2 pt-3 pb-2">
            <Link
              to="/"
              search={(s) => ({ rm: s.rm })}
              aria-label="Byt ledamot"
              className="grid size-10 place-items-center rounded-full text-muted-foreground hover:bg-muted"
            >
              <ChevronLeftIcon className="size-5" />
            </Link>
            <MpAvatar
              name={account.name}
              partyCode={account.party}
              photo={account.photo}
              className="size-9"
            />
            <div className="min-w-0 flex-1 pl-1">
              <p className="truncate leading-tight font-semibold">
                {account.name}
              </p>
              <p className="truncate text-[13px] text-muted-foreground">
                {party(account.party).name}
              </p>
            </div>
            <RiksmoteSelect />
          </header>

          <nav aria-label="Telefonens flikar" className="flex border-b px-2">
            {TABS.map((t) => (
              <Link
                key={t.id}
                to="/$iid"
                params={{ iid }}
                search={(s) => ({
                  ...s,
                  tab: t.id === "chats" ? undefined : t.id,
                })}
                aria-current={tab === t.id ? "page" : undefined}
                className="relative flex-1 py-3 text-center text-sm font-semibold text-muted-foreground hover:text-foreground aria-[current=page]:text-primary"
              >
                {t.label}
                {tab === t.id && (
                  <span className="absolute inset-x-4 bottom-0 h-0.5 rounded-full bg-primary" />
                )}
              </Link>
            ))}
          </nav>

          <div className="flex-1 overflow-y-auto">
            {tab === "chats" && <ChatList iid={iid} rm={rm} />}
            {tab === "votes" && <VotesTab iid={iid} rm={rm} />}
            {tab === "profile" && <ProfileTab account={account} rm={rm} />}
          </div>
        </aside>

        <section
          className={cn("min-w-0 flex-1", !chatOpen && "hidden md:block")}
        >
          <Outlet />
        </section>
      </div>
    </div>
  )
}
