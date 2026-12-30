/**
 * Sök: everything on what the reader asked for, sorted by where it stands.
 * What was decided, what is coming, what waits, and what ministers were asked.
 */
import { z } from "zod"
import { Case } from "./schemas.ts"

/** A decision: a report, or one voted point of a report on more than this. */
export const FoundDecision = z.object({
  id: z.string(),
  punkt: z.string().nullable(),
  title: z.string(),
  done: z.string(),
  /** "Klubbat 156–155 · …": see stateLine. */
  line: z.string(),
})
export type FoundDecision = z.infer<typeof FoundDecision>

/** A report or a bill the chamber has not decided. */
export const FoundAhead = z.object({
  id: z.string(),
  kind: z.enum(["bet", "prop"]),
  title: z.string(),
  /** The day set for the decision; null: none yet. */
  date: z.string().nullable(),
})
export type FoundAhead = z.infer<typeof FoundAhead>

export const FoundMotion = z.object({
  id: z.string(),
  title: z.string(),
  /** "Christofer Bergenblock och Helena Vilhelmsson (båda C)" */
  by: z.string(),
  date: z.string(),
  /** The report that answered it, once the chamber has decided. */
  report: z.string().nullable(),
})
export type FoundMotion = z.infer<typeof FoundMotion>

/** A written question or an interpellation to a minister. */
export const Question = z.object({
  id: z.string(),
  kind: z.enum(["fr", "ip"]),
  title: z.string(),
  date: z.string(),
  /** "Birger Lahti (V)" */
  from: z.string(),
  to: z.string(),
  answered: z.string().nullable(),
  /** The day the minister is to answer. */
  due: z.string().nullable(),
})
export type Question = z.infer<typeof Question>

export const V1Search = z.object({
  decided: z.array(FoundDecision),
  /** The first few decisions whole, for the cards. */
  cases: z.array(Case),
  ahead: z.array(FoundAhead),
  motions: z.array(FoundMotion),
  questions: z.array(Question),
})
export type V1Search = z.infer<typeof V1Search>

/* ---------- Many questions at once ---------- */

/** How far back "just nu" reaches, and how many questions make it a matter. */
const BURST_DAYS = 28
const BURST_SIZE = 5

const daysBefore = (iso: string, n: number) =>
  new Date(Date.parse(`${iso}T00:00:00Z`) - n * 86_400_000)
    .toISOString()
    .slice(0, 10)

/** Members asking about one thing in the last weeks. */
export type Burst = {
  questions: Question[]
  from: string
  to: string
  /** The day most of them are to be answered, and how many. */
  answers: { date: string; n: number } | null
}

/** The first day of "just nu". */
export const recentFrom = (today: string) => daysBefore(today, BURST_DAYS)

export function burst(all: Question[], today: string): Burst | null {
  const questions = all
    .filter((q) => q.date >= recentFrom(today) && q.date <= today)
    .sort((a, b) => a.date.localeCompare(b.date))
  if (questions.length < BURST_SIZE) return null
  const due = Map.groupBy(
    questions.filter((q) => !q.answered && q.due && q.due > today),
    (q) => q.due!
  )
  const most = [...due].sort(
    (a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0])
  )[0]
  return {
    questions,
    from: questions[0]!.date,
    to: questions.at(-1)!.date,
    answers: most ? { date: most[0], n: most[1].length } : null,
  }
}
