/**
 * The web app's only door to the Worker. Every response is parsed with the
 * shared zod schemas, so a contract break shows up here, not in a component.
 */
import { z } from "zod"
import {
  Account,
  Case,
  Chat,
  Dm,
  FeedItem,
  InboxItem,
  PartyAgreement,
  Post,
  Reaction,
  Today,
  V1Constituency,
  V1Home,
  V1Party,
  V1PointLines,
  VoteDetail,
} from "@workspace/shared"

export class ApiError extends Error {
  readonly status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

async function get<S extends z.ZodType>(
  path: string,
  schema: S,
  rm?: string
): Promise<z.infer<S>> {
  const url = rm ? `/api${path}?rm=${encodeURIComponent(rm)}` : `/api${path}`
  const res = await fetch(url)
  const body: unknown = await res.json().catch(() => null)
  if (!res.ok) {
    const message = z.object({ error: z.string() }).safeParse(body)
    throw new ApiError(
      res.status,
      message.success ? message.data.error : `Request failed (${res.status})`
    )
  }
  return schema.parse(body)
}

export const api = {
  accounts: () => get("/accounts", z.array(Account)),
  account: (id: string, rm: string) => get(`/accounts/${id}`, Account, rm),
  inbox: (id: string, rm: string) =>
    get(`/accounts/${id}/inbox`, z.array(InboxItem), rm),
  chat: (id: string, chatId: string, rm: string) =>
    get(`/accounts/${id}/chats/${chatId}`, Chat, rm),
  reactions: (id: string, rm: string) =>
    get(`/accounts/${id}/reactions`, z.array(Reaction), rm),
  posts: (id: string, rm: string) =>
    get(`/accounts/${id}/posts`, z.array(Post), rm),
  feed: (kind?: string) =>
    get(kind ? `/feed?kind=${kind}` : "/feed", z.array(FeedItem)),
  search: (q: string) =>
    get(`/search?q=${encodeURIComponent(q)}`, z.array(FeedItem)),
  today: () => get("/today", Today),
  v1Valkretsar: () => get("/v1/valkretsar", z.array(z.string())),
  v1Valkrets: (namn: string) =>
    get(`/v1/valkrets/${encodeURIComponent(namn)}`, V1Constituency),
  v1Lines: (points: string[]) =>
    get(`/v1/lines?p=${encodeURIComponent(points.join(","))}`, V1PointLines),
  v1Home: (vecka: number) => get(`/v1/home?vecka=${vecka}&s=2`, V1Home),
  v1Party: (parti: string, utskott?: string) =>
    get(
      `/v1/party/${encodeURIComponent(parti)}${utskott ? `?utskott=${encodeURIComponent(utskott)}` : ""}`,
      V1Party
    ),
  case: (dokId: string) => get(`/cases/${dokId}`, Case),
  dm: (dokId: string) => get(`/dms/${dokId}`, Dm),
  vote: (voteId: string) => get(`/votes/${voteId}`, VoteDetail),
  partyAgreement: () => get("/parties/agreement", PartyAgreement),
}
