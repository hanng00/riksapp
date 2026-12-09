/** Presentation facts about the Riksdag: parties, committees, votes, dates. */
import type { VoteChoice } from "@workspace/shared"

export interface PartyMeta {
  name: string
  /** The party's own colour, for dots and edges. */
  color: string
  /** A darker shade that passes contrast as text on white. */
  ink: string
}

const PARTIES: Record<string, PartyMeta> = {
  V: { name: "Vänsterpartiet", color: "#DA291C", ink: "#A31F15" },
  S: { name: "Socialdemokraterna", color: "#E8112D", ink: "#B00D22" },
  MP: { name: "Miljöpartiet", color: "#83CF39", ink: "#3F7A12" },
  C: { name: "Centerpartiet", color: "#009933", ink: "#00702A" },
  L: { name: "Liberalerna", color: "#006AB3", ink: "#006AB3" },
  KD: { name: "Kristdemokraterna", color: "#1B3D8F", ink: "#1B3D8F" },
  M: { name: "Moderaterna", color: "#52BDEC", ink: "#1C6E96" },
  SD: { name: "Sverigedemokraterna", color: "#E3C800", ink: "#6B6100" },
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

const COMMITTEES: Record<string, string> = {
  AU: "Arbetsmarknadsutskottet",
  CU: "Civilutskottet",
  FiU: "Finansutskottet",
  FöU: "Försvarsutskottet",
  JuU: "Justitieutskottet",
  KU: "Konstitutionsutskottet",
  KrU: "Kulturutskottet",
  MJU: "Miljö- och jordbruksutskottet",
  NU: "Näringsutskottet",
  SkU: "Skatteutskottet",
  SfU: "Socialförsäkringsutskottet",
  SoU: "Socialutskottet",
  TU: "Trafikutskottet",
  UbU: "Utbildningsutskottet",
  UU: "Utrikesutskottet",
  EUN: "EU-nämnden",
}

export const committee = (code: string) => COMMITTEES[code] ?? code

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
