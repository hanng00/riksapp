/** Presentation facts about the Riksdag: parties, committees, votes, dates. */
import { committeeName, type VoteChoice } from "@workspace/shared"

export interface PartyMeta {
  name: string
  /** The party's own colour, for dots and edges: a token from globals.css. */
  color: string
  /** A darker shade that passes contrast as text on white (a token too). */
  ink: string
}

const PARTIES: Record<string, PartyMeta> = {
  V: {
    name: "Vänsterpartiet",
    color: "var(--party-v)",
    ink: "var(--party-v-ink)",
  },
  S: {
    name: "Socialdemokraterna",
    color: "var(--party-s)",
    ink: "var(--party-s-ink)",
  },
  MP: {
    name: "Miljöpartiet",
    color: "var(--party-mp)",
    ink: "var(--party-mp-ink)",
  },
  C: {
    name: "Centerpartiet",
    color: "var(--party-c)",
    ink: "var(--party-c-ink)",
  },
  L: {
    name: "Liberalerna",
    color: "var(--party-l)",
    ink: "var(--party-l-ink)",
  },
  KD: {
    name: "Kristdemokraterna",
    color: "var(--party-kd)",
    ink: "var(--party-kd-ink)",
  },
  M: {
    name: "Moderaterna",
    color: "var(--party-m)",
    ink: "var(--party-m-ink)",
  },
  SD: {
    name: "Sverigedemokraterna",
    color: "var(--party-sd)",
    ink: "var(--party-sd-ink)",
  },
  "-": { name: "Politisk vilde", color: "#8A929C", ink: "#5C6573" },
}

/** Left to right, as the parties are usually seated and listed. */
export const PARTY_ORDER = ["V", "S", "MP", "C", "L", "KD", "M", "SD", "-"]

export const party = (code: string): PartyMeta =>
  PARTIES[code.toUpperCase()] ?? {
    name: code,
    color: "#8A929C",
    ink: "#5C6573",
  }

export const committee = committeeName

/** Vote choices in display order, with their colour token. */
export const VOTES: { choice: VoteChoice; color: string }[] = [
  { choice: "Ja", color: "var(--vote-ja)" },
  { choice: "Nej", color: "var(--vote-nej)" },
  { choice: "Avstår", color: "var(--vote-avstar)" },
  { choice: "Frånvarande", color: "var(--vote-franvarande)" },
]

export const voteColor = (v: VoteChoice) =>
  VOTES.find((x) => x.choice === v)!.color

const dateFormat = new Intl.DateTimeFormat("sv-SE", {
  day: "numeric",
  month: "short",
  year: "numeric",
})
const shortDate = new Intl.DateTimeFormat("sv-SE", {
  day: "numeric",
  month: "short",
})

export const formatDate = (iso: string) => dateFormat.format(new Date(iso))
export const formatShortDate = (iso: string) => shortDate.format(new Date(iso))
export const formatNumber = (n: number) => n.toLocaleString("sv-SE")

/** "ärendedebatt" → "Ärendedebatt" */
export const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

export const initials = (name: string) =>
  personName(name)
    .split(" ")
    .map((w) => w[0])
    .slice(0, 2)
    .join("")

export const reportUrl = (dokId: string) =>
  `https://www.riksdagen.se/sv/dokument-och-lagar/dokument/betankande/_${dokId}/`

export const interpellationUrl = (dokId: string) =>
  `https://www.riksdagen.se/sv/dokument-och-lagar/dokument/interpellation/_${dokId}/`

/** Votes as reactions, the way a chat shows them. */
export const VOTE_EMOJI: Record<VoteChoice, string> = {
  Ja: "👍",
  Nej: "👎",
  Avstår: "🤷",
  Frånvarande: "💤",
}

/** "Statsrådet Anna Svensson" → "Anna Svensson". */
export const personName = (name: string) =>
  name.replace(/^(Statsministern|Statsrådet|\S+ministern)\s+/, "")

export const lastName = (name: string) => personName(name).split(" ").at(-1)!

/** "Svar på interpellation 2024/25:695 om tillgång till …" → "Om tillgång till …" */
export const interpellationSubject = (title: string) =>
  capitalize(title.replace(/^Svar på interpellation \S+\s+/, ""))

export const wordCount = (text: string) => text.split(/\s+/).length

/**
 * The start of a long text, cut at a sentence end when one is near, so a
 * bubble reads as a thought rather than a fragment.
 */
export function excerpt(text: string, max = 240) {
  if (text.length <= max) return text
  const head = text.slice(0, max)
  const end = Math.max(
    head.lastIndexOf(". "),
    head.lastIndexOf("? "),
    head.lastIndexOf("! ")
  )
  return (
    (end > max / 3
      ? head.slice(0, end + 1)
      : head.slice(0, head.lastIndexOf(" "))) + " …"
  )
}
