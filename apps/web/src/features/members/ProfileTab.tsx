import { useQuery } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import type { Account } from "@workspace/shared"

import { MpAvatar } from "@/components/MpAvatar"
import { ListSkeleton } from "@/components/ListSkeleton"
import { RiksmoteSelect } from "@/components/RiksmoteSelect"
import { EmptyState, ErrorState } from "@/components/States"
import { queries } from "@/lib/queries"
import { committee, formatShortDate, party } from "@/lib/riksdag"

/** Who the MP is, how their year looked, and what they posted (motions). */
export function ProfileTab({ account, rm }: { account: Account; rm: string }) {
  const posts = useQuery(queries.posts(account.id, rm))

  return (
    <div className="pb-8">
      <section className="flex flex-col items-center px-6 pt-4 text-center">
        <MpAvatar
          name={account.name}
          partyCode={account.party}
          photo={account.photo}
          className="size-24 text-2xl ring-[3px] ring-offset-[3px]"
        />
        <h2 className="mt-3 text-[22px] font-bold">{account.name}</h2>
        <p className="text-sm text-muted-foreground">
          {party(account.party).name}, {account.valkrets}
          {account.born && `, född ${account.born}`}
        </p>
        <div className="mt-3 flex items-center gap-1.5">
          <Link
            to="/ledamoter"
            search={(s) => ({ rm: s.rm })}
            className="flex h-8 items-center rounded-full border px-3 text-sm text-primary"
          >
            Byt konto
          </Link>
          <span className="rounded-full border">
            <RiksmoteSelect />
          </span>
        </div>
      </section>

      {account.groups.length > 0 && (
        <section className="mt-6 px-4">
          <h3 className="text-[13px] font-semibold text-muted-foreground">
            Grupper
          </h3>
          <ul className="mt-2 flex flex-wrap gap-1.5">
            {account.groups.map((g) => (
              <li
                key={g}
                className="rounded-full border px-2.5 py-0.5 text-[13px]"
              >
                {committee(g)}
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="mt-6">
        <h3 className="px-4 text-[13px] font-semibold text-muted-foreground">
          Inlägg (motioner)
        </h3>
        {posts.isPending ? (
          <ListSkeleton rows={3} avatar={false} />
        ) : posts.isError ? (
          <ErrorState error={posts.error} onRetry={() => posts.refetch()} />
        ) : posts.data.length === 0 ? (
          <EmptyState title="Inga motioner det här riksmötet" />
        ) : (
          <ul className="mt-1">
            {posts.data.map((p) => (
              <li key={p.id}>
                <a
                  href={p.url}
                  target="_blank"
                  rel="noreferrer"
                  className="block border-b px-4 py-2.5 hover:bg-muted"
                >
                  <span className="line-clamp-2 text-[15px] first-letter:uppercase">
                    {p.title}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {formatShortDate(p.date)},{" "}
                    {p.firstSigner ? "skrev först" : "skrev under"}
                    {p.signers > 1 && ` med ${p.signers - 1} till`}
                  </span>
                </a>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
