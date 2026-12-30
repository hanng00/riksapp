/**
 * The RiksApp domain: an MP's "phone". These schemas describe what the API
 * returns, whether assembled live from data.riksdagen.se or read from R2.
 * The web app parses every response with them, so a drift between the Worker
 * and the UI fails loudly at the boundary instead of deep in a component.
 */
import { z } from "zod"
import { VoteChoice, VoteTotals } from "@workspace/domain"

/** A riksmöte (parliamentary year), e.g. "2024/25". */
export const Riksmote = z
  .string()
  .regex(/^\d{4}\/\d{2}$/, "expected a riksmöte like 2024/25")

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

// ---- ärenden, DMs, stories and search: what anyone can read, no MP needed --

/** Someone in a case or a DM. `id` is `intressent_id`, empty for "Regeringen". */
export const Person = z.object({
  id: z.string(),
  name: z.string(),
  party: z.string(),
  /** "Finansminister", for a minister. */
  role: z.string().optional(),
})
export type Person = z.infer<typeof Person>

/** One party's votes on a point, from Riksdagen's own vote table. */
export const PartyVote = z.object({
  party: z.string(),
  Ja: z.number(),
  Nej: z.number(),
  Avstår: z.number(),
  Frånvarande: z.number(),
})
export type PartyVote = z.infer<typeof PartyVote>

/**
 * A first-round vote: with two or more reservations on a point, the chamber
 * first picks which one gets to challenge the committee's proposal.
 */
export const PreliminaryVote = z.object({
  options: z.array(z.object({ label: z.string(), votes: z.number() })),
  abstained: z.number(),
  absent: z.number(),
  /** "res. 1" */
  winner: z.string().nullable(),
  /** Members' corrections of this round, not of the vote that decided. */
  notes: z.array(z.string()).default([]),
})
export type PreliminaryVote = z.infer<typeof PreliminaryVote>

/** One point of the committee's proposal and how the chamber decided it. */
export const CasePoint = z.object({
  punkt: z.string(),
  title: z.string(),
  /** What the committee proposed, as Riksdagen wrote it. */
  proposal: z.string(),
  /** False: decided without a vote, by acclamation. */
  voted: z.boolean(),
  /** The reservation that challenged the committee in the final vote. */
  against: z
    .object({ nr: z.string(), parties: z.array(z.string()) })
    .nullable(),
  /** Who won, once decided: "utskottet" or "reservation". */
  winner: z.string().nullable(),
  totals: VoteTotals,
  /**
   * The vote's id, for "Se röster"; null when decided without a vote.
   * Defaults keep an answer cached before these fields existed readable.
   */
  voteId: z.string().nullable().default(null),
  /** How close it was; null without a vote, or until the vote is loaded. */
  margin: z
    .object({ margin: z.number(), absentCouldChange: z.boolean() })
    .nullable()
    .default(null),
  byParty: z.array(PartyVote),
  /**
   * Who won together and which parties decided it (see voteOutcome); null
   * without a vote, or until the vote is loaded.
   */
  outcome: z
    .object({
      coalition: z.array(z.string()),
      deciding: z.array(z.string()),
      abstentionDeciding: z.array(z.string()),
    })
    .nullable()
    .default(null),
  /**
   * What the vote was about, in the asker's words (see issueOf); null when
   * no motion's demand could be found, or for a government bill.
   */
  issue: z
    .object({
      text: z.string(),
      by: z.array(z.string()),
      side: z.enum(["Ja", "Nej"]),
      /** The party whose motion the text is quoted from. */
      from: z.string().default(""),
      /** How many demands (yrkanden) the side would grant: the text is one of them. */
      of: z.number().default(1),
      /** Granted only in part ("bifaller delvis"): see Issue.partial. */
      partial: z.boolean().default(false),
      /** The motion quoted, and who signed it: see SignedMotion. */
      motion: z.object({ id: z.string(), signers: z.array(Person) }).optional(),
    })
    .nullable()
    .default(null),
  preliminary: z.array(PreliminaryVote),
  /** "X (M) anmälde att han avsett att avstå …" on the deciding vote, from the protocol. */
  notes: z.array(z.string()),
})
export type CasePoint = z.infer<typeof CasePoint>

/** "Se röster": how every member voted in one vote. */
export const VoteDetail = z.object({
  id: z.string(),
  totals: VoteTotals,
  margin: z.number(),
  absentCouldChange: z.boolean(),
  /** Parties where someone broke the line come first. */
  parties: z.array(
    z.object({
      party: z.string(),
      line: VoteChoice.nullable(),
      /** Who broke the line first, then by name. */
      members: z.array(
        z.object({
          id: z.string(),
          name: z.string(),
          vote: VoteChoice,
          deviated: z.boolean(),
        })
      ),
    })
  ),
})
export type VoteDetail = z.infer<typeof VoteDetail>

export const Motion = z.object({
  id: z.string(),
  /** "3322" */
  nr: z.string(),
  date: z.string().nullable(),
  by: Person,
  /** The motion's first proposal, e.g. "Riksdagen avslår proposition …". */
  text: z.string().nullable(),
})
export type Motion = z.infer<typeof Motion>

export const TimelineStep = z.object({
  date: z.string(),
  /** Last day, for a period such as the committee's work. */
  until: z.string().optional(),
  label: z.string(),
  detail: z.string(),
})
export type TimelineStep = z.infer<typeof TimelineStep>

/** One of the steps from proposal to decision; no date: not set yet. */
export const Step = z.object({
  label: z.string(),
  date: z.string().nullable(),
  state: z.enum(["done", "now", "next"]),
  /** Work that goes on from its date, rather than happening on it. */
  since: z.boolean().default(false),
})
export type Step = z.infer<typeof Step>

/**
 * An ärende (a committee report and everything that led to it), told as one
 * group chat: proposition, motions, committee, debate, vote.
 */
export const Case = z.object({
  /** The report's dok_id, e.g. "HC01SoU24". */
  id: z.string(),
  rm: z.string(),
  /** "SoU24" */
  bet: z.string(),
  committee: z.string(),
  title: z.string(),
  /** Riksdagen's own neutral headline, e.g. "Småskalig gårdsförsäljning … tillåts". */
  headline: z.string().nullable(),
  /** "Beslut i korthet" (or the committee's summary before the decision), as paragraphs. */
  summary: z.array(z.string()),
  decided: z.string().nullable(),
  /** "Kammaren biföll utskottets förslag." */
  decision: z.string().nullable(),
  propositions: z.array(
    z.object({
      id: z.string(),
      nr: z.string(),
      title: z.string(),
      date: z.string(),
      ministers: z.array(Person),
      proposals: z.array(z.string()),
    })
  ),
  /** The first motion of each party (see `firstMotionPerParty`). */
  motions: z.array(Motion),
  /** Every motion the report covers, counted by party. */
  motionCount: z.number(),
  motionParties: z.array(z.string()),
  report: z.object({
    date: z.string(),
    text: z.array(z.string()),
    reservations: z.array(
      z.object({
        nr: z.string(),
        parties: z.array(z.string()),
        punkt: z.string(),
        /** The first sentence of its "Ställningstagande", as Riksdagen wrote it. */
        quote: z.string().nullable().default(null),
      })
    ),
  }),
  debate: z
    .object({
      date: z.string(),
      messages: z.array(Message),
      /** Speeches shown before "show all": each party's first (see `partyFirstSpeeches`). */
      highlights: z.array(z.number()),
    })
    .nullable(),
  points: z.array(CasePoint),
  /** "Varför blev det så?": at most two lines, each tied to a vote (see whyLines). */
  why: z
    .array(
      z.object({
        punkt: z.string(),
        voteId: z.string().nullable(),
        text: z.string(),
        pair: z.tuple([z.string(), z.string()]).nullable().default(null),
      })
    )
    .default([]),
  timeline: z.array(TimelineStep),
  /** The way to a decision that is still ahead (see stepsAhead). */
  steps: z.array(Step).optional(),
})
export type Case = z.infer<typeof Case>

export const DmKind = z.enum(["fr", "ip"])
export type DmKind = z.infer<typeof DmKind>

/** One written question or interpellation, with its answer. */
export const DmQuestion = z.object({
  id: z.string(),
  kind: DmKind,
  /** "2025/26:811" */
  nr: z.string(),
  title: z.string(),
  date: z.string(),
  text: z.array(z.string()),
  answer: z
    .object({
      date: z.string(),
      by: Person,
      text: z.array(z.string()),
      days: z.number(),
      /** An interpellation is answered in a debate: how many speeches, and who joined. */
      speeches: z.number().optional(),
      joined: z.array(Person).optional(),
    })
    .nullable(),
})
export type DmQuestion = z.infer<typeof DmQuestion>

/** Everything one MP asked one minister, oldest first: a DM. */
export const Dm = z.object({
  asker: Person,
  minister: Person,
  questions: z.array(DmQuestion),
})
export type Dm = z.infer<typeof Dm>

export const DocKind = z.enum(["bet", "prop", "ip", "fr"])
export type DocKind = z.infer<typeof DocKind>

/** A row of the home list or a search hit. Read from the D1 index. */
export const FeedItem = z.object({
  id: z.string(),
  kind: DocKind,
  title: z.string(),
  /** Riksdagen's headline or the start of the text. */
  preview: z.string(),
  date: z.string(),
  /** When it was decided or answered. */
  done: z.string().nullable(),
  from: z.string().nullable(),
  to: z.string().nullable(),
  /** Search only: the matching text with «» around the hit. */
  snippet: z.string().optional(),
})
export type FeedItem = z.infer<typeof FeedItem>

/** A bubble in "Idag i Riksdagen". */
export const Story = z.object({
  kind: z.enum(["vote", "debate", "ip", "fr", "prop"]),
  label: z.string(),
  title: z.string(),
  detail: z.string(),
  count: z.number(),
  /** Where tapping goes: a case or a DM, by dok_id. */
  link: z.object({ to: z.enum(["case", "dm"]), id: z.string() }).nullable(),
  /** A vote's result, for the story card. */
  vote: z
    .object({
      totals: VoteTotals,
      byParty: z.array(PartyVote),
      against: z.array(z.string()),
    })
    .nullable(),
})
export type Story = z.infer<typeof Story>

export const Today = z.object({ date: z.string(), stories: z.array(Story) })
export type Today = z.infer<typeof Today>

/**
 * Partierna: how often each pair of parties took the same line in contested
 * votes, overall ("alla") and per committee.
 */
export const PartyAgreement = z.object({
  /** "alla" first, then each committee by its number of contested votes. */
  scopes: z.array(
    z.object({ id: z.string(), name: z.string(), votes: z.number() })
  ),
  pairs: z.array(
    z.object({
      scope: z.string(),
      a: z.string(),
      b: z.string(),
      votes: z.number(),
      same: z.number(),
    })
  ),
})
export type PartyAgreement = z.infer<typeof PartyAgreement>
