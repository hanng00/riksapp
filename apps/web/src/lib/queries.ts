/** Query definitions: one key and fetcher per resource. */
import { queryOptions } from "@tanstack/react-query"
import { api } from "./api"

export const queries = {
  vote: (voteId: string) =>
    queryOptions({
      queryKey: ["vote", voteId],
      queryFn: () => api.vote(voteId),
      staleTime: Infinity,
    }),
}
