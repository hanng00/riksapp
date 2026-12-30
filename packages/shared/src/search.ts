/**
 * The search index: one D1 table of documents (reports, propositions,
 * interpellations, written questions) with an FTS5 trigram index over it.
 * apps/pipeline fills it nightly; apps/web reads lists and searches from it.
 *
 * Trigram, not words: Swedish glues words together, and a search for
 * "försäljning" has to find "gårdsförsäljning".
 */
import type { RawSpeech } from "./riksdagen.ts"
import type { IndexRow } from "@workspace/domain"
import type { FeedItem, Story, Today } from "./schemas.ts"

/** A row of the index → a row of the home list. */
export const toFeedItem = (r: IndexRow & { snippet?: string }): FeedItem => ({
  id: r.id,
  kind: r.kind,
  title: r.title,
  preview: r.preview,
  date: r.date,
  done: r.done,
  from: r.from_name,
  to: r.to_name,
  ...(r.snippet ? { snippet: r.snippet } : {}),
})

/** Trigrams need three characters; "AI" is matched as a word of its own. */
export const isShortWord = (w: string) => [...w].length < 3

/**
 * The words of a search: letters, digits and inner hyphens. Two-letter words
 * count only when there is nothing longer, so "AI" is a search and the "av"
 * in "skydd av djur" is not.
 */
export function searchWords(input: string): string[] {
  const words = input
    .normalize("NFC")
    .split(/[^\p{L}\p{N}-]+/u)
    .map((w) => w.replace(/^-+|-+$/g, ""))
    .filter((w) => [...w].length >= 2)
  const long = words.filter((w) => !isShortWord(w))
  return long.length ? long : words
}

/** Whether a text has a word: inside a longer one, unless it is short. */
export const hasWord = (text: string, word: string) =>
  isShortWord(word)
    ? new RegExp(`(?<![\\p{L}\\p{N}])${word}(?![\\p{L}\\p{N}])`, "iu").test(
        text
      )
    : text.toLowerCase().includes(word.toLowerCase())

/** Whether a text is about a search: every word is in it, as in the index. */
export const isAbout = (input: string, ...texts: (string | null)[]) => {
  const text = texts.join(" ")
  const words = searchWords(input)
  return words.length > 0 && words.every((w) => hasWord(text, w))
}

/**
 * What the user typed → an FTS5 query: every word must match, as a literal.
 * A hyphen inside a word is part of it ("a-kassa", not "kassa"). Trigrams
 * need three characters, so shorter words are dropped; null if nothing is
 * left to search for.
 */
export function ftsQuery(input: string): string | null {
  const words = searchWords(input).filter((w) => !isShortWord(w))
  return words.length ? words.map((w) => `"${w}"`).join(" ") : null
}

/** Questions to the same minister from the same MP are one DM: keep the newest of each. */
export function latestPerPair(rows: IndexRow[]): IndexRow[] {
  const seen = new Set<string>()
  return rows.filter((r) => {
    const key = `${r.from_id ?? r.id}→${r.to_id ?? ""}`
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
}

/** When something last happened: decided or answered, else filed. */
export const activity = (
  r: { date: string; done: string | null },
  today: string
) => (r.done && r.done <= today ? r.done : r.date)

// ---- "Idag i Riksdagen" ----------------------------------------------------

/** A report's dok_id: 4 characters, then the committee and number, e.g. HC01SoU24. */
export const isReportId = (dokId: string) =>
  /^[A-Z0-9]{4}\p{Lu}\p{L}*\d+$/u.test(dokId)

export type StoryInputs = {
  /** The day the stories are about, YYYY-MM-DD. */
  date: string
  /** Votes held that day, one per report, with the report's result. */
  votes: {
    dokId: string
    time: string
    title: string
    vote: NonNullable<Story["vote"]>
  }[]
  /** That day's speeches, without text. */
  speeches: Pick<
    RawSpeech,
    "avsnittsrubrik" | "rel_dok_id" | "kammaraktivitet"
  >[]
  /** Documents filed that day, by type. */
  filed: Record<
    "ip" | "fr" | "prop",
    { dok_id: string; titel: string; undertitel: string }[]
  >
}

/** The day in the chamber as story bubbles: votes, the biggest debate, what was filed. */
export function toStories({
  date,
  votes,
  speeches,
  filed,
}: StoryInputs): Today {
  const stories: Story[] = votes.map((v) => ({
    kind: "vote",
    label: "Omröstning",
    title: v.title,
    detail: v.time,
    count: 1,
    link: { to: "case", id: v.dokId },
    vote: v.vote,
  }))

  const debates = Map.groupBy(speeches, (s) => s.avsnittsrubrik)
  const biggest = [...debates.values()].sort((a, b) => b.length - a.length)[0]
  if (biggest) {
    const s = biggest[0]!
    const rel = s.rel_dok_id?.split(",")[0]?.trim() ?? ""
    const dm = s.kammaraktivitet === "interpellationsdebatt"
    stories.push({
      kind: "debate",
      label: "Debatt",
      title: s.avsnittsrubrik,
      detail: `${biggest.length} anföranden`,
      count: biggest.length,
      link:
        rel && (dm || isReportId(rel))
          ? { to: dm ? "dm" : "case", id: rel }
          : null,
      vote: null,
    })
  }

  const filedStory = (
    kind: "ip" | "fr" | "prop",
    one: string,
    many: string
  ) => {
    const docs = filed[kind]
    if (!docs.length) return
    const first = docs[0]!
    stories.push({
      kind,
      label: docs.length === 1 ? one : many,
      title: first.titel,
      detail:
        kind === "prop"
          ? docs.length === 1
            ? "Ny från regeringen"
            : `${docs.length} nya från regeringen`
          : `${docs.length} ${docs.length === 1 ? "ny" : "nya"}, bl.a. från ${first.undertitel}`,
      count: docs.length,
      link: kind === "prop" ? null : { to: "dm", id: first.dok_id },
      vote: null,
    })
  }
  filedStory("ip", "Interpellation", "Interpellationer")
  filedStory("prop", "Proposition", "Propositioner")
  filedStory("fr", "Skriftlig fråga", "Skriftliga frågor")
  return { date, stories }
}
