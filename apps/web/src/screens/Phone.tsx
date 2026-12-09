import { useSuspenseQuery } from "@tanstack/react-query"
import { Link, Outlet, useParams } from "@tanstack/react-router"
import type { Account } from "@workspace/shared"

import { MpAvatar } from "@/components/MpAvatar"
import {
  ConversationPane,
  EmptyConversation,
  ListPane,
} from "@/components/Panes"
import { queries } from "@/lib/queries"
import { usePhoneTab, useRiksmote, type PhoneTab } from "@/lib/search"
import { ChatList } from "@/screens/phone/ChatList"
import { ProfileTab } from "@/screens/phone/ProfileTab"
import { VotesTab } from "@/screens/phone/VotesTab"

const TABS: { id: PhoneTab; label: string; icon: string }[] = [
  { id: "chats", label: "Chattar", icon: "💬" },
  { id: "votes", label: "Reaktioner", icon: "👍" },
  { id: "profile", label: "Profil", icon: "👤" },
]

/** An MP's phone: three tabs beside the open chat; on a phone, one at a time. */
export function Phone() {
  const { iid } = useParams({ from: "/$iid" })
  const rm = useRiksmote()
  const tab = usePhoneTab()
  const chatOpen = useParams({ strict: false }).chatId !== undefined
  const { data: account } = useSuspenseQuery(queries.account(iid, rm))

  const firstName = account.name.split(" ")[0]

  return (
    <>
      <ListPane hidden={chatOpen}>
        <TitleBar
          title={TABS.find((t) => t.id === tab)!.label}
          // The profile is the account; it has its own way to switch.
          account={tab === "profile" ? undefined : account}
        />
        <div className="flex-1 overflow-y-auto">
          {tab === "chats" && <ChatList account={account} rm={rm} />}
          {tab === "votes" && <VotesTab account={account} rm={rm} />}
          {tab === "profile" && <ProfileTab account={account} rm={rm} />}
        </div>
        <nav aria-label="Flikar" className="flex border-t">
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
              className="group flex min-h-14 flex-1 flex-col items-center gap-0.5 pt-2 pb-3 text-[11px] text-muted-foreground aria-[current=page]:text-primary"
            >
              <span
                aria-hidden
                className="text-[22px] leading-none opacity-50 grayscale group-aria-[current=page]:opacity-100 group-aria-[current=page]:grayscale-0"
              >
                {t.icon}
              </span>
              {t.label}
            </Link>
          ))}
        </nav>
      </ListPane>
      <ConversationPane open={chatOpen}>
        {chatOpen ? (
          <Outlet />
        ) : (
          <EmptyConversation title={`${firstName}s chattar`}>
            Varje debatt är en gruppchatt och varje interpellation ett samtal
            med en minister. Välj en chatt till vänster.
          </EmptyConversation>
        )}
      </ConversationPane>
    </>
  )
}

function TitleBar({ title, account }: { title: string; account?: Account }) {
  return (
    <header className="flex min-h-[76px] items-center gap-2.5 px-4 pt-5 pb-2">
      <h1 className="flex-1 text-[30px] leading-tight font-bold tracking-tight">
        {title}
      </h1>
      {account && (
        <Link
          to="/ledamoter"
          search={(s) => ({ rm: s.rm })}
          className="flex min-h-11 items-center gap-2.5 rounded-xl text-right"
        >
          <span className="leading-tight">
            <span className="block max-w-36 truncate text-sm font-semibold">
              {account.name}
            </span>
            <span className="text-xs text-primary">Byt konto</span>
          </span>
          <MpAvatar
            name={account.name}
            partyCode={account.party}
            photo={account.photo}
          />
        </Link>
      )}
    </header>
  )
}
