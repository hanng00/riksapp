/**
 * The tools an AI app gets: search, an ärende, its debate, an MP's questions
 * and the week. Each reads through the same code as the app's own routes;
 * `views.ts` picks what a model needs from the answer.
 */
import { McpServer, type CallToolResult } from "@modelcontextprotocol/server"
import {
  DocKind,
  FeedItem,
  ftsQuery,
  parseWeek,
  V1Home,
  weekOf,
  weekRange,
} from "@workspace/shared"
import { z } from "zod"
import type { AppContext } from "../env.ts"
import { loadQuestions } from "../questions.ts"
import { loadCase } from "../routes/cases.ts"
import { feed } from "../routes/feed.ts"
import { stockholmDay } from "../clock.ts"
import { v1 } from "../routes/v1.ts"
import { UpstreamError } from "../upstream.ts"
import {
  caseView,
  debateView,
  hitView,
  questionsView,
  weekView,
} from "./views.ts"

const INSTRUCTIONS = `Politikerkollen shows what Sweden's parliament, the Riksdag, decided and who voted how. The data is Riksdagen's open data from the 2022/23 session on, reloaded every night, so today's votes may be missing. Texts are in Swedish.

An "ärende" is a committee report (betänkande, e.g. HC01SoU24) and what led to it: government bills (propositioner), MPs' motions, the debate and the votes. It has numbered points (punkter), each decided on its own.

Reading votes: "Ja" is a vote for the committee's proposal and "Nej" for the reservation against it, never for or against the topic itself. The committee often proposes rejecting motions, so a Ja can mean no to the idea. Read the point's proposal and who made the reservation before saying what a party wanted.

Be neutral, and link the "url" of what you cite so people can check it.`

const json = (data: unknown): CallToolResult => ({
  content: [{ type: "text", text: JSON.stringify(data) }],
})
const problem = (text: string): CallToolResult => ({
  content: [{ type: "text", text }],
  isError: true,
})

/** A failure as a sentence the model can act on; the details go to the log. */
const guarded = async (
  run: () => Promise<CallToolResult>
): Promise<CallToolResult> => {
  try {
    return await run()
  } catch (e) {
    console.error("mcp tool failed", e)
    return problem(
      e instanceof UpstreamError
        ? "Riksdagen's API is not answering. Try again soon."
        : "Something broke on Politikerkollen's side. Try again soon."
    )
  }
}

const annotations = { readOnlyHint: true, openWorldHint: false }
const dokId = z.string().trim().min(1).max(40)

export function politikerkollen(c: AppContext): McpServer {
  const { origin } = new URL(c.req.url)
  const server = new McpServer(
    { name: "politikerkollen", title: "Politikerkollen", version: "1.0.0" },
    { instructions: INSTRUCTIONS }
  )

  server.registerTool(
    "search",
    {
      title: "Sök i riksdagen",
      description:
        "Search committee reports (bet), government bills (prop), interpellations (ip) and written questions to ministers (fr). Search in Swedish. Every word must match, as written, in the title, summary or people's names, and parts of compound words match, so use one or two word stems (\"gårdsförsäljning\", \"kärnkraft\") rather than a sentence. An MP's and a minister's names together find that MP's questions to that minister. Open a bet or prop with get_case, an ip or fr with get_questions.",
      inputSchema: z.object({
        query: z
          .string()
          .max(200)
          .describe("Swedish words, each at least three letters"),
        kind: DocKind.optional().describe("Only this kind of document"),
        limit: z.number().int().min(1).max(25).default(10),
        offset: z.number().int().min(0).max(2000).default(0),
      }),
      annotations,
    },
    ({ query, kind, limit, offset }) =>
      guarded(async () => {
        if (!ftsQuery(query))
          return problem("Search for at least one word of three letters.")
        const params = new URLSearchParams({
          q: query,
          beslut: "forst",
          offset: String(offset),
          limit: String(limit + 1), // one more tells whether there is more
          ...(kind ? { typ: kind } : {}),
        })
        const res = await feed.request(
          `/search?${params}`,
          {},
          c.env,
          c.executionCtx
        )
        const hits = z.array(FeedItem).parse(await res.json())
        return json({
          hits: hits.slice(0, limit).map((h) => hitView(h, origin)),
          more: hits.length > limit,
        })
      })
  )

  server.registerTool(
    "get_case",
    {
      title: "Öppna ett ärende",
      description:
        "One ärende: what it is about, the bills and motions behind it, the reservations, and each point with how every party voted and who won. Takes the id of a report, or of a bill or motion (opens the report that handled it). Ja = for the committee's proposal, Nej = for the reservation.",
      inputSchema: z.object({
        id: dokId.describe('A dok_id, e.g. "HC01SoU24"'),
      }),
      annotations,
    },
    ({ id }) =>
      guarded(async () => {
        const found = await loadCase(c, id)
        return found
          ? json(caseView(found, origin))
          : problem(
              "No ärende with that id. Either the id is wrong, or no committee has reported on the document yet. Use search to find ids."
            )
      })
  )

  server.registerTool(
    "get_debate",
    {
      title: "Läs debatten",
      description:
        "What was said in the chamber debate on an ärende, in speaking order, a page at a time. Speeches are long: ask for one party when that is enough.",
      inputSchema: z.object({
        id: dokId.describe("The ärende's id, as for get_case"),
        party: z
          .string()
          .max(5)
          .optional()
          .describe(
            'Only this party\'s speeches: "S", "M", "SD", "C", "V", "KD", "MP" or "L"'
          ),
        limit: z.number().int().min(1).max(20).default(8),
        offset: z.number().int().min(0).default(0),
      }),
      annotations,
    },
    ({ id, party, limit, offset }) =>
      guarded(async () => {
        const found = await loadCase(c, id)
        if (!found) return problem("No ärende with that id.")
        if (!found.debate)
          return problem(
            "No debate is stored for this ärende: either there was none, or it has not been published yet."
          )
        return json(debateView(found, { party, limit, offset }, origin))
      })
  )

  server.registerTool(
    "get_questions",
    {
      title: "Läs frågor till en minister",
      description:
        "A written question or interpellation with the minister's answer, and the same MP's latest other questions to the same minister. Takes the id of any one of them, from search; that one comes first.",
      inputSchema: z.object({
        id: dokId.describe("The id of a question (fr) or interpellation (ip)"),
        limit: z
          .number()
          .int()
          .min(1)
          .max(8)
          .default(4)
          .describe("How many questions in all; 1 for only this one"),
      }),
      annotations,
    },
    ({ id, limit }) =>
      guarded(async () => {
        const dm = await loadQuestions(c.env, id, limit)
        return dm
          ? json(questionsView(dm))
          : problem(
              "No question or interpellation with that id. Use search with kind fr or ip to find one."
            )
      })
  )

  server.registerTool(
    "get_week",
    {
      title: "Veckan i riksdagen",
      description:
        "What the Riksdag decided and what its committees published in a week, with each result in one line, and the next day it votes. This week unless one is named. dataThrough is the day of the latest vote held here: votes after it are not in yet.",
      inputSchema: z.object({
        week: z
          .string()
          .refine((w) => parseWeek(w) !== null, "expected a week like 2026-50")
          .optional()
          .describe('An ISO week, "2026-50"'),
      }),
      annotations,
    },
    ({ week }) =>
      guarded(async () => {
        // "2026-5" and "2026-05" are the same week; no week is this one.
        const key = weekOf(week ? weekRange(week).from : stockholmDay())
        const res = await v1.request(
          `/home?vecka=${key}`,
          {},
          c.env,
          c.executionCtx
        )
        return json(weekView(key, V1Home.parse(await res.json()), origin))
      })
  )

  return server
}
