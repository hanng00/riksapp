import { useQuery } from "@tanstack/react-query"
import type { Account } from "@workspace/shared"

import { MpAvatar } from "@/components/MpAvatar"
import { ListSkeleton } from "@/components/ListSkeleton"
import { EmptyState, ErrorState } from "@/components/States"
import { queries } from "@/lib/queries"
import { committee, formatShortDate, party } from "@/lib/riksdag"

/** Who the MP is, how their year looked, and what they posted (motions). */
export function ProfileTab({ account, rm }: { account: Account; rm: string }) {
  const posts = useQuery(queries.posts(account.id, rm))

  return (
    <div className="pb-8">
      <section className="flex flex-col items-center px-6 pt-6 text-center">
        <MpAvatar
          name={account.name}
          partyCode={account.party}
          photo={account.photo}
          className="size-28 text-2xl ring-4 ring-offset-4"
        />
        <h2 className="mt-4 text-xl font-bold">{account.name}</h2>
        <p className="text-muted-foreground">
          {party(account.party).name}, {account.valkrets}
          {account.born && `, född ${account.born}`}
        </p>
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
                className="rounded-full bg-muted px-3 py-1 text-[13px] font-medium"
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
          <ul className="mt-1 divide-y">
            {posts.data.map((p) => (
              <li key={p.id}>
                <a
                  href={p.url}
                  target="_blank"
                  rel="noreferrer"
                  className="block px-4 py-2.5 hover:bg-muted/60"
                >
                  <span className="line-clamp-2 text-[15px] font-medium first-letter:uppercase">
                    {p.title}
                  </span>
                  <span className="text-[13px] text-muted-foreground">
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
