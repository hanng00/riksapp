/** Query definitions: one key and fetcher per resource, reused by loaders and screens. */
import { queryOptions } from "@tanstack/react-query"
import { api } from "./api"

const HOUR = 60 * 60 * 1000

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
}
