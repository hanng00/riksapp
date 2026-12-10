import { useSuspenseQuery } from "@tanstack/react-query"
import { Link, Outlet, useParams } from "@tanstack/react-router"
import type { Account } from "@workspace/shared"

import { MpAvatar } from "@/components/MpAvatar"
import { ChatList } from "@/features/members/ChatList"
import { ProfileTab } from "@/features/members/ProfileTab"
import { VotesTab } from "@/features/members/VotesTab"
import { SegmentedNav, SidebarHeader, segmentClass } from "@/layout/SidebarHeader"
import { SplitView } from "@/layout/SplitView"
import { queries } from "@/lib/queries"
import { usePhoneTab, useRiksmote, type PhoneTab } from "@/lib/search"

const TABS: { id: PhoneTab; label: string }[] = [
  { id: "chats", label: "Chattar" },
  { id: "votes", label: "Reaktioner" },
  { id: "profile", label: "Profil" },
]

/**
 * An MP's year as a phone: their chats, their votes as reactions and their
 * profile, with the open chat beside them. Part of Ledamöter.
 */
export function MemberLayout() {
  const { iid } = useParams({ from: "/$iid" })
  const rm = useRiksmote()
  const tab = usePhoneTab()
  const chatOpen = useParams({ strict: false }).chatId !== undefined
  const { data: account } = useSuspenseQuery(queries.account(iid, rm))

  return (
    <SplitView open={chatOpen}>
      <SplitView.Sidebar>
        <SidebarHeader
          title={account.name}
          action={<SwitchAccount account={account} />}
        />
        <SegmentedNav label="Visa">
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
              className={segmentClass}
            >
              {t.label}
            </Link>
          ))}
        </SegmentedNav>
        <SplitView.Body>
          {tab === "chats" && <ChatList account={account} rm={rm} />}
          {tab === "votes" && <VotesTab account={account} rm={rm} />}
          {tab === "profile" && <ProfileTab account={account} rm={rm} />}
        </SplitView.Body>
      </SplitView.Sidebar>
      <SplitView.Detail
        empty={
          <SplitView.Empty title={`${account.name.split(" ")[0]}s chattar`}>
            Varje debatt är en gruppchatt och varje interpellation ett samtal
            med en minister. Välj en chatt till vänster.
          </SplitView.Empty>
        }
      >
        <Outlet />
      </SplitView.Detail>
    </SplitView>
  )
}

/** The MP's face, which leads back to Ledamöter to pick another. */
function SwitchAccount({ account }: { account: Account }) {
  return (
    <Link
      to="/ledamoter"
      search={(s) => ({ rm: s.rm })}
      aria-label="Byt ledamot"
      className="press shrink-0 rounded-full"
    >
      <MpAvatar name={account.name} partyCode={account.party} photo={account.photo} />
    </Link>
  )
}
