/**
 * The RiksApp domain: an MP's "phone". These schemas describe what the API
 * returns, whether assembled live from data.riksdagen.se or read from R2.
 * The web app parses every response with them, so a drift between the Worker
 * and the UI fails loudly at the boundary instead of deep in a component.
 */
import { z } from "zod"

/** A riksmöte (parliamentary year), e.g. "2024/25". */
export const Riksmote = z
  .string()
  .regex(/^\d{4}\/\d{2}$/, "expected a riksmöte like 2024/25")

export const VoteChoice = z.enum(["Ja", "Nej", "Avstår", "Frånvarande"])
export type VoteChoice = z.infer<typeof VoteChoice>

export const VoteTotals = z.partialRecord(VoteChoice, z.number())
export type VoteTotals = z.infer<typeof VoteTotals>

/** An account in the app: one MP. `id` is Riksdagen's `intressent_id`. */
export const Account = z.object({
  id: z.string(),
  name: z.string(),
  party: z.string(),
  valkrets: z.string(),
  born: z.string().optional(),
  /** Proxied through the Worker, e.g. /api/photo/{id}/192. */
  photo: z.string().optional(),
  /** Committees and other bodies the person sits in. */
  groups: z.array(z.string()),
})
export type Account = z.infer<typeof Account>

export const ChatKind = z.enum(["group", "dm"])
export type ChatKind = z.infer<typeof ChatKind>

/** A speaker as a chat list shows them: a face in the group icon. */
export const Speaker = z.object({
  id: z.string(),
  name: z.string(),
  party: z.string(),
})
export type Speaker = z.infer<typeof Speaker>

/**
 * What a chat list needs from a whole debate, so it can look like a chat
 * list: who is in it and the last thing said. Written nightly, one file per year.
 */
export const DebateSummary = z.object({
  id: z.string(),
  /** Speakers in order of first speech, at most a handful. */
  speakers: z.array(Speaker),
  messages: z.number(),
  last: z.object({ from: z.string(), name: z.string(), text: z.string() }),
})
export type DebateSummary = z.infer<typeof DebateSummary>

/** One row in an account's chat list. */
export const InboxItem = z.object({
  /** See `chatId()`. */
  id: z.string(),
  kind: ChatKind,
  title: z.string(),
  date: z.string(),
  /** dok_id of the debated report; joins the account's votes. */
  bet: z.string().optional(),
  /** How many times the account spoke in this chat. */
  ownMessages: z.number(),
  /** From the nightly summary; missing for a debate not stored yet. */
  summary: DebateSummary.optional(),
})
export type InboxItem = z.infer<typeof InboxItem>

/** One speech, shown as a chat message. */
export const Message = z.object({
  nr: z.number(),
  from: z.string(),
  name: z.string(),
  party: z.string(),
  replik: z.boolean(),
  /** The speech number this reply answers; see `threadReplies()`. */
  replyTo: z.number().nullable(),
  paras: z.array(z.string()),
  applause: z.boolean(),
  url: z.string().optional(),
})
export type Message = z.infer<typeof Message>

/** How the chamber voted on one point of the debated report. */
export const DebateVote = z.object({
  punkt: z.string(),
  totals: VoteTotals,
  byParty: z.record(z.string(), VoteTotals),
})
export type DebateVote = z.infer<typeof DebateVote>

/**
 * A whole debate (group chat) or interpellation debate (DM), as the nightly
 * job stores it in R2. Speeches never change once published.
 */
export const Debate = z.object({
  id: z.string(),
  kind: ChatKind,
  /** Riksdagen's `kammaraktivitet`, e.g. "ärendedebatt". */
  sub: z.string(),
  title: z.string(),
  date: z.string(),
  /** dok_id of the committee report the debate was about. */
  bet: z.string().optional(),
  messages: z.array(Message),
})
export type Debate = z.infer<typeof Debate>

/** A debate as the app shows it: with the chamber's votes, fetched live. */
export const Chat = Debate.extend({
  /** False for a debate the nightly job hasn't stored yet: only the account's part is shown. */
  complete: z.boolean(),
  /** Chamber votes on the report, per point. Empty for interpellations. */
  votes: z.array(DebateVote),
})
export type Chat = z.infer<typeof Chat>

/** A vote the account cast, compared with their party's line. */
export const Reaction = z.object({
  /** dok_id of the report, matches `Chat.bet`. */
  dok: z.string(),
  /** Report designation, e.g. "SoU24". */
  bet: z.string(),
  punkt: z.string(),
  date: z.string(),
  vote: VoteChoice,
  partyLine: VoteChoice.nullable(),
  rebel: z.boolean(),
})
export type Reaction = z.infer<typeof Reaction>

/** A motion the account signed, shown as a post. */
export const Post = z.object({
  id: z.string(),
  title: z.string(),
  date: z.string(),
  type: z.string(),
  firstSigner: z.boolean(),
  signers: z.number(),
  url: z.string(),
})
export type Post = z.infer<typeof Post>
