/** Query definitions: one key and fetcher per resource, reused by loaders and screens. */
import { queryOptions } from "@tanstack/react-query"
import { api } from "./api"

const MINUTE = 60 * 1000
const HOUR = 60 * MINUTE

export const queries = {
  accounts: () =>
    queryOptions({
      queryKey: ["accounts"],
      queryFn: api.accounts,
      staleTime: 6 * HOUR,
    }),
  account: (id: string, rm: string) =>
    queryOptions({
      queryKey: ["account", id, rm],
      queryFn: () => api.account(id, rm),
      staleTime: HOUR,
    }),
  inbox: (id: string, rm: string) =>
    queryOptions({
      queryKey: ["inbox", id, rm],
      queryFn: () => api.inbox(id, rm),
      staleTime: HOUR,
    }),
  chat: (id: string, chatId: string, rm: string) =>
    queryOptions({
      queryKey: ["chat", id, chatId, rm],
      queryFn: () => api.chat(id, chatId, rm),
      staleTime: Infinity,
    }),
  reactions: (id: string, rm: string) =>
    queryOptions({
      queryKey: ["reactions", id, rm],
      queryFn: () => api.reactions(id, rm),
      staleTime: HOUR,
    }),
  posts: (id: string, rm: string) =>
    queryOptions({
      queryKey: ["posts", id, rm],
      queryFn: () => api.posts(id, rm),
      staleTime: HOUR,
    }),
  feed: (kind?: string) =>
    queryOptions({
      queryKey: ["feed", kind ?? "alla"],
      queryFn: () => api.feed(kind),
      staleTime: 10 * MINUTE,
    }),
  search: (q: string) =>
    queryOptions({
      queryKey: ["search", q],
      queryFn: () => api.search(q),
      staleTime: HOUR,
    }),
  v1Valkretsar: () =>
    queryOptions({
      queryKey: ["v1", "valkretsar"],
      queryFn: api.v1Valkretsar,
      staleTime: HOUR,
    }),
  v1Valkrets: (namn: string) =>
    queryOptions({
      queryKey: ["v1", "valkrets", namn],
      queryFn: () => api.v1Valkrets(namn),
      staleTime: HOUR,
    }),
  v1Lines: (points: string[]) =>
    queryOptions({
      queryKey: ["v1", "lines", points],
      queryFn: () => api.v1Lines(points),
      staleTime: HOUR,
    }),
  v1Home: (vecka: number) =>
    queryOptions({
      queryKey: ["v1", "home", vecka],
      queryFn: () => api.v1Home(vecka),
      staleTime: 10 * 60_000,
    }),
  v1Party: (parti: string, utskott?: string) =>
    queryOptions({
      queryKey: ["v1", "party", parti, utskott ?? null],
      queryFn: () => api.v1Party(parti, utskott),
      staleTime: HOUR,
    }),
  today: () =>
    queryOptions({
      queryKey: ["today"],
      queryFn: api.today,
      staleTime: 5 * MINUTE,
    }),
  case: (dokId: string) =>
    queryOptions({
      queryKey: ["case", dokId],
      queryFn: () => api.case(dokId),
      staleTime: HOUR,
    }),
  dm: (dokId: string) =>
    queryOptions({
      queryKey: ["dm", dokId],
      queryFn: () => api.dm(dokId),
      staleTime: HOUR,
    }),
  partyAgreement: () =>
    queryOptions({
      queryKey: ["partyAgreement"],
      queryFn: api.partyAgreement,
      staleTime: HOUR,
    }),
  vote: (voteId: string) =>
    queryOptions({
      queryKey: ["vote", voteId],
      queryFn: () => api.vote(voteId),
      staleTime: Infinity,
    }),
}
