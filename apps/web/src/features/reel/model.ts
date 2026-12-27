/**
 * The reel's facts and words, apart from how they look: the template's five
 * scenes, the draft a reporter starts from, and what each claim rests on.
 *
 * Numbers come from the ärende (/api/cases). The words around them are
 * written by hand for this one vote; nothing here generates text yet.
 */
import type { Case, CasePoint } from "@workspace/shared"

export const REEL = { dokId: "HE01SoU3", punkt: "2" }
export const REEL_PATH = `/reel/${REEL.dokId}/${REEL.punkt}`

const PROTOCOL = {
  label: "Kammarens protokoll 2026/27:22, § 16",
  href: "https://data.riksdagen.se/dokument/HE0922.html",
}
const REPORT = {
  label: "Betänkande 2026/27:SoU3",
  href: "https://data.riksdagen.se/dokument/HE01SoU3.html",
}
const PRACTICE = {
  label: "Konstitutionsutskottet, bet. 2025/26:KU21",
  href: "https://data.riksdagen.se/dokument/HD01KU21.html",
}
export type Source = typeof PROTOCOL

/* ---------- The vote ---------- */

type Recorded = "Ja" | "Nej" | "Avstår" | "Frånvarande"

/** Members who told the chamber their vote was recorded wrong. */
const CORRECTIONS: { name: string; from: Recorded; to: Recorded }[] = [
  { name: "Denice Westerberg", from: "Ja", to: "Nej" },
  { name: "Sandra Sönnergren", from: "Nej", to: "Ja" },
  { name: "Gurgin Bakircioglu", from: "Nej", to: "Ja" },
  { name: "Nila Vikhe Patil", from: "Avstår", to: "Ja" },
]

export interface Facts {
  point: CasePoint
  ja: number
  nej: number
  /** The count as the members meant it. */
  meant: { ja: number; nej: number; members: number }
  notes: string[]
}

/** The reel's numbers, or null if the ärende no longer backs its words. */
export function factsOf(c: Case): Facts | null {
  const point = c.points.find((p) => p.punkt === REEL.punkt)
  const ja = point?.totals.Ja
  const nej = point?.totals.Nej
  if (!point || ja === undefined || nej === undefined) return null
  const text = point.notes.join(" ")
  if (!CORRECTIONS.every((x) => text.includes(x.name))) return null
  const shift = (v: Recorded) =>
    CORRECTIONS.filter((x) => x.to === v).length -
    CORRECTIONS.filter((x) => x.from === v).length
  return {
    point,
    ja,
    nej,
    meant: {
      ja: ja + shift("Ja"),
      nej: nej + shift("Nej"),
      members: CORRECTIONS.length,
    },
    notes: point.notes,
  }
}

/* ---------- The template ---------- */

export type SceneId = "hook" | "about" | "votes" | "comment" | "next"
export interface Scene {
  id: SceneId
  label: string
  start: number
  end: number
}

const LENGTHS: [SceneId, string, number][] = [
  ["hook", "Krok", 2],
  ["about", "Vad det gällde", 4],
  ["votes", "Så röstade de", 6],
  ["comment", "Din kommentar", 6],
  ["next", "Vad händer nu", 2],
]
/** How long a comment may run; the slot follows the film. */
export const COMMENT = { default: 6, min: 2, max: 10 }

export function scenesOf(commentSeconds = COMMENT.default): Scene[] {
  let at = 0
  return LENGTHS.map(([id, label, seconds]) => {
    const start = at
    at += id === "comment" ? commentSeconds : seconds
    return { id, label, start, end: at }
  })
}
export const lengthOf = (scenes: Scene[]) => scenes.at(-1)!.end
export const sceneAt = (scenes: Scene[], t: number) =>
  scenes.find((s) => t < s.end) ?? scenes.at(-1)!

/* ---------- The words ---------- */

export type HookId = "siffran" | "fragan" | "ovantat"
export interface Suggestion {
  label: string
  text: string
  source: Source
  evidence: string
}

const VOTE_LINE =
  "Votering: 156 för utskottet, 155 för res. 1, 2 avstod, 36 frånvarande. Kammaren biföll utskottets förslag."

export const HOOKS: Record<HookId, Suggestion> = {
  siffran: {
    label: "Siffran",
    text: "En enda röst skilde i riksdagen.",
    source: PROTOCOL,
    evidence: VOTE_LINE,
  },
  fragan: {
    label: "Frågan",
    text: "Vem omfattas av abortlagen?",
    source: REPORT,
    evidence:
      "Lagtexten bör förtydligas så att det inte råder något tvivel om att alla som kan bli gravida kan få tillgång till abort, oavsett juridiskt kön.",
  },
  ovantat: {
    label: "Det oväntade",
    text: "Fyra säger att deras röst blev fel.",
    source: PROTOCOL,
    evidence:
      "Denice Westerberg (SD), Sandra Sönnergren (V), Gurgin Bakircioglu (MP) och Nila Vikhe Patil (MP) anmälde att rösten registrerats fel.",
  },
}

export const SCRIPTS: Suggestion[] = [
  {
    label: "Båda sidorna",
    text: "Ja-sidan vill att lagen blir tydligare. Nej-sidan säger att den redan gäller alla som kan bli gravida.",
    source: REPORT,
    evidence:
      "Reservation 1 (M, SD, KD, L): med kvinna avses i lagen den som kan bli gravid, och lagen omfattar således alla som kan bli gravida.",
  },
  {
    label: "De fyra rösterna",
    text: "Fyra ledamöter säger att rösten blev fel. Räknat som de avsett: 158–154. Samma utfall.",
    source: PROTOCOL,
    evidence:
      "En av dem avsåg nej i stället för ja. Tre avsåg ja: två var registrerade som nej och en som avstående. 158–154 är vår uträkning.",
  },
  {
    label: "Själva lagen",
    text: "Själva lagen då? Den antogs samma dag, utan rösträkning, och börjar gälla vid årsskiftet.",
    source: REPORT,
    evidence:
      "Punkt 1, regeringens lagförslag, avgjordes utan votering. Lagändringarna börjar gälla den 1 januari 2027.",
  },
]

/** What the reporter can't change: the reel's facts, in its own words. */
export const LOCKED = {
  about:
    "Riksdagen vill att abortlagen tydligt ska gälla alla som kan bli gravida, oavsett juridiskt kön.",
  aboutNote: "Själva lagen antogs samma dag, utan rösträkning.",
  next: "Nu är det regeringens tur.",
  nextNote: "Beslutet är en uppmaning. Det ändrar inte lagen.",
}

export interface Draft {
  hook: HookId
  hookText: string
  script: string
  reporter: string
  newsroom: string
  color: string
}

/** Colours no party uses, so the newsroom's colour never reads as a side. */
export const COLORS = [
  { name: "Plommon", value: "#55234f" },
  { name: "Petrol", value: "#12484c" },
  { name: "Rost", value: "#8f3d17" },
  { name: "Svart", value: "#1a1915" },
]

export const FIRST_DRAFT: Draft = {
  hook: "siffran",
  hookText: HOOKS.siffran.text,
  script: SCRIPTS[0]!.text,
  reporter: "",
  newsroom: "",
  color: COLORS[0]!.value,
}

export const words = (text: string) => text.split(/\s+/).filter(Boolean)
/** About how long it takes to say, at a news reader's pace. */
export const secondsToSay = (text: string) =>
  Math.round(words(text).length / 2.8)

/** The script in pieces short enough to read as captions. */
export function captions(text: string, size = 5): string[] {
  const out: string[] = []
  let line: string[] = []
  for (const w of words(text)) {
    line.push(w)
    if (line.length === size || /[.?!:]$/.test(w)) {
      out.push(line.join(" "))
      line = []
    }
  }
  if (line.length) out.push(line.join(" "))
  return out
}

/** The caption to show `at` seconds into a comment, by how long each takes. */
export function captionAt(text: string, at: number, seconds: number) {
  const lines = captions(text)
  const total = lines.reduce((a, l) => a + l.length, 0)
  let end = 0
  for (const l of lines) {
    end += (l.length / total) * seconds
    if (at < end) return l
  }
  return lines.at(-1)
}

/* ---------- What it rests on ---------- */

const NUMBER_WORDS: Record<string, number> = {
  två: 2,
  tre: 3,
  fyra: 4,
  fem: 5,
  sex: 6,
  sju: 7,
  åtta: 8,
  nio: 9,
  tio: 10,
}

/**
 * Numbers in the reporter's own words that the vote doesn't have. It only
 * knows numbers: whether a sentence is true is still for a person to judge.
 */
export function unknownNumbers(text: string, f: Facts): string[] {
  const t = f.point.totals
  const pairs = [`${f.ja}–${f.nej}`, `${f.meant.ja}–${f.meant.nej}`]
  const known = new Set<number>([
    ...[f.ja, f.nej, f.meant.ja, f.meant.nej, f.meant.members],
    ...[t.Avstår ?? 0, t.Frånvarande ?? 0, f.ja - f.nej, 349],
    ...f.point.byParty.flatMap((p) => [p.Ja, p.Nej, p.Avstår, p.Frånvarande]),
    // 25 november 2026, in force 1 januari 2027
    ...[25, 2026, 2027],
  ])
  const out: string[] = []
  // "2026/27:SoU3" names a document, it is not a number to check.
  const plain = text.replace(/\d{4}\/\d{2}:[\p{L}\d]+/gu, " ")
  const rest = plain.replace(/(\d+)\s*[-–—]\s*(\d+)/g, (all, a, b) => {
    if (!pairs.includes(`${a}–${b}`)) out.push(all)
    return " "
  })
  for (const m of rest.matchAll(/\d+/g))
    if (!known.has(Number(m[0]))) out.push(m[0])
  for (const m of rest.toLowerCase().matchAll(/\p{L}+/gu)) {
    const n = NUMBER_WORDS[m[0]]
    if (n !== undefined && !known.has(n)) out.push(m[0])
  }
  return out
}

export interface Claim {
  scene: SceneId
  text: string
  /** Missing when the words are the reporter's own. */
  source?: Source
  evidence?: string
  unknown?: string[]
}

const claimOf = (
  scene: SceneId,
  text: string,
  suggested: Suggestion | undefined,
  f: Facts
): Claim =>
  suggested
    ? { scene, text, source: suggested.source, evidence: suggested.evidence }
    : { scene, text, unknown: unknownNumbers(text, f) }

/** Every claim the reel makes, in the order it makes them. */
export function claimsOf(d: Draft, f: Facts): Claim[] {
  return [
    claimOf(
      "hook",
      d.hookText,
      Object.values(HOOKS).find((h) => h.text === d.hookText),
      f
    ),
    {
      scene: "about",
      text: LOCKED.about,
      source: REPORT,
      evidence:
        "Regeringen bör återkomma till riksdagen med ett lagförslag med kompletteringar som tydliggör att den som kan bli gravid, oavsett juridiskt kön, omfattas av lagen.",
    },
    {
      scene: "about",
      text: LOCKED.aboutNote,
      source: PROTOCOL,
      evidence:
        "Bara punkt 2 och 3 avgjordes med votering. Regeringens lagförslag är punkt 1.",
    },
    {
      scene: "votes",
      text: `${f.ja} röstade ja och ${f.nej} nej.`,
      source: PROTOCOL,
      evidence: VOTE_LINE,
    },
    {
      scene: "votes",
      text: correctionLine(f),
      source: PROTOCOL,
      evidence: `${f.notes.join(" ")} ${f.meant.ja}–${f.meant.nej} är vår uträkning.`,
    },
    claimOf(
      "comment",
      d.script,
      SCRIPTS.find((s) => s.text === d.script),
      f
    ),
    {
      scene: "next",
      text: LOCKED.nextNote,
      source: PRACTICE,
      evidence:
        "Tillkännagivanden är inte rättsligt bindande, men utgångspunkten bör vara att regeringen tillgodoser dem.",
    },
  ]
}

export const correctionLine = (f: Facts) =>
  `Fyra anmälde att rösten blev fel. Som de avsett: ${f.meant.ja}–${f.meant.nej}, samma utfall.`

/** The post's own text, to paste under the reel. */
export const postText = (d: Draft, f: Facts) =>
  [
    d.hookText,
    `Med ${f.ja} röster mot ${f.nej} uppmanade riksdagen den 25 november regeringen att förtydliga abortlagen, så att det framgår att den gäller alla som kan bli gravida, oavsett juridiskt kön. Själva lagändringen antogs samma dag utan rösträkning.`,
    `Fyra ledamöter anmälde att deras röst registrerats fel. Räknat som de avsett blir det ${f.meant.ja}–${f.meant.nej}, med samma utfall.`,
    "Källa: riksdagen, betänkande 2026/27:SoU3 punkt 2 och kammarens protokoll 2026/27:22.",
  ].join("\n\n")
