/**
 * The reel's facts and words, apart from how they move: the members and
 * their votes, the three takes, the draft a reporter starts from, and what
 * each claim rests on.
 *
 * Votes and corrections come from the ärende (/api/cases). The words around
 * them are written by hand for this one vote; nothing here generates text.
 */
import {
  PARTY_ORDER,
  readCorrections,
  type Case,
  type CasePoint,
} from "@workspace/shared"

export const REEL = { dokId: "HE01SoU3", punkt: "2" }
export const REEL_PATH = `/reel/${REEL.dokId}/${REEL.punkt}`

/* ---------- The vote ---------- */

export type Vote = "Ja" | "Nej" | "Avstår" | "Frånvarande"
const VOTES: Vote[] = ["Ja", "Nej", "Avstår", "Frånvarande"]

/** One of the 349: a dot in the reel. */
export interface Member {
  party: string
  counted: Vote
  /** What they told the chamber they meant; the same as counted for most. */
  meant: Vote
}

export interface Facts {
  point: CasePoint
  /** Every member, party by party from left to right. */
  members: Member[]
  ja: number
  nej: number
  /** The count as the members meant it. */
  meant: { ja: number; nej: number; members: number }
  notes: string[]
}

/** The reel's facts, or null if the ärende no longer backs its words. */
export function factsOf(c: Case): Facts | null {
  const point = c.points.find((p) => p.punkt === REEL.punkt)
  if (!point) return null
  const { corrections, complete } = readCorrections(point.notes)
  // The takes tell of one vote's margin and four corrections that keep it.
  if (!complete || corrections.length !== 4) return null
  const members = [...point.byParty]
    .sort((a, b) => PARTY_ORDER.indexOf(a.party) - PARTY_ORDER.indexOf(b.party))
    .flatMap((p) =>
      VOTES.flatMap((counted) =>
        Array.from({ length: p[counted] }, (_, i): Member => {
          const own = corrections.filter(
            (x) => x.party === p.party && x.counted === counted
          )
          return {
            party: p.party,
            counted,
            meant: (own[i]?.meant as Vote | undefined) ?? counted,
          }
        })
      )
    )
  const count = (key: "counted" | "meant", v: Vote) =>
    members.filter((m) => m[key] === v).length
  const facts: Facts = {
    point,
    members,
    ja: count("counted", "Ja"),
    nej: count("counted", "Nej"),
    meant: {
      ja: count("meant", "Ja"),
      nej: count("meant", "Nej"),
      members: corrections.length,
    },
    notes: point.notes,
  }
  return facts.ja - facts.nej === 1 && facts.meant.ja > facts.meant.nej
    ? facts
    : null
}

/* ---------- The words ---------- */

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
export interface Suggestion {
  label: string
  text: string
  source: Source
  evidence: string
}

const VOTE_LINE =
  "156 röstade för utskottets förslag, 155 för reservationen, 2 avstod och 36 var frånvarande. Kammaren biföll utskottets förslag."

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

/* ---------- The takes: three ways to tell the same vote ---------- */

export type ShotKind =
  "race" | "ask" | "seats" | "about" | "parties" | "flip" | "comment" | "end"
export interface Shot {
  kind: ShotKind
  start: number
  end: number
}
export type TakeId = "rosten" | "fragan" | "felen"
export interface Take {
  id: TakeId
  name: string
  hook: Suggestion
  /** Shots in order, with their seconds; the comment runs as long as it takes. */
  shots: [ShotKind, number | null][]
}

export const TAKES: Take[] = [
  {
    id: "rosten",
    name: "Rösten",
    hook: {
      label: "Krok",
      text: "Hur jämnt kan det bli?",
      source: PROTOCOL,
      evidence: `${VOTE_LINE} Rösterna räknas upp här för att synas. I kammaren röstar alla samtidigt.`,
    },
    shots: [
      ["race", 4.5],
      ["about", 3.8],
      ["parties", 4.8],
      ["comment", null],
      ["end", 2.2],
    ],
  },
  {
    id: "fragan",
    name: "Frågan",
    hook: {
      label: "Krok",
      text: "Vem omfattas av abortlagen?",
      source: REPORT,
      evidence:
        "Utskottet vill att lagtexten förtydligas så att det inte råder något tvivel om att alla som kan bli gravida kan få tillgång till abort, oavsett juridiskt kön.",
    },
    shots: [
      ["ask", 2.4],
      ["about", 3.8],
      ["race", 4.5],
      ["parties", 4.8],
      ["comment", null],
      ["end", 2.2],
    ],
  },
  {
    id: "felen",
    name: "Felen",
    hook: {
      label: "Krok",
      text: "Den här rösten blev fel.",
      source: PROTOCOL,
      evidence:
        "Fyra ledamöter anmälde att rösten registrerats fel. Placeringen i salen är schematisk, inte ledamöternas verkliga platser.",
    },
    shots: [
      ["seats", 4.6],
      ["flip", 3.2],
      ["about", 3.8],
      ["comment", null],
      ["end", 2.2],
    ],
  },
]
export const takeOf = (id: TakeId) => TAKES.find((t) => t.id === id)!

export interface Draft {
  take: TakeId
  /** The hook in the reporter's own words, per take. */
  hooks: Partial<Record<TakeId, string>>
  script: string
  reporter: string
  newsroom: string
}
export const FIRST_DRAFT: Draft = {
  take: "rosten",
  hooks: {},
  script: SCRIPTS[0]!.text,
  reporter: "",
  newsroom: "",
}
export const hookOf = (d: Draft, take = d.take) =>
  d.hooks[take]?.trim() || takeOf(take).hook.text

/** What the reporter can't change: the reel's own claims. */
export const LOCKED = {
  topic: "Abortlagen, omröstning 25 november",
  about: [
    "Riksdagen vill",
    "att lagen tydligt",
    "ska gälla alla som",
    "kan bli gravida",
  ],
  aboutNote: "Oavsett juridiskt kön",
  law: "Lagen antogs samma dag, utan rösträkning",
  end: ["Nu är det", "regeringens", "tur"],
  endNote: "En uppmaning. Lagen är inte ändrad av den här rösten.",
}

/* ---------- Time ---------- */

/** A comment is as long as its film; without one, as long as the script. */
export const COMMENT = { min: 2, max: 12 }

export interface Spoken {
  word: string
  start: number
  end: number
}
/** When each word of the script is said, at a news reader's pace. */
export function speak(text: string): Spoken[] {
  let at = 0.15
  return text
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => {
      const start = at
      // Digits are read out: "158" takes as long as a long word.
      const size = word.replace(/\d/g, "0000").length
      at += 0.14 + 0.046 * size + (/[.?!:]$/.test(word) ? 0.18 : 0)
      return { word, start, end: at }
    })
}
export const secondsToSay = (text: string) => speak(text).at(-1)?.end ?? 0

export function shotsOf(d: Draft, film?: number): Shot[] {
  const comment =
    film ??
    Math.min(COMMENT.max, Math.max(COMMENT.min, secondsToSay(d.script) + 0.3))
  let at = 0
  return takeOf(d.take).shots.map(([kind, seconds]) => {
    const start = at
    at += seconds ?? comment
    return { kind, start, end: at }
  })
}
export const lengthOf = (shots: Shot[]) => shots.at(-1)!.end
export const shotIndex = (shots: Shot[], t: number) => {
  const i = shots.findIndex((s) => t < s.end)
  return i < 0 ? shots.length - 1 : i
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
    ...[t.Avstår ?? 0, t.Frånvarande ?? 0, f.ja - f.nej, f.members.length],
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
  shot: ShotKind
  text: string
  /** Missing when the words are the reporter's own. */
  source?: Source
  evidence?: string
  unknown?: string[]
}

const claimOf = (
  shot: ShotKind,
  text: string,
  suggested: Suggestion | undefined,
  f: Facts
): Claim =>
  suggested
    ? { shot, text, source: suggested.source, evidence: suggested.evidence }
    : { shot, text, unknown: unknownNumbers(text, f) }

const correctionClaim = (shot: ShotKind, f: Facts): Claim => ({
  shot,
  text: `Fyra anmälde att rösten blev fel. Som de menade: ${f.meant.ja}–${f.meant.nej}, samma utfall.`,
  source: PROTOCOL,
  evidence: `${f.notes.join(" ")} ${f.meant.ja}–${f.meant.nej} är vår uträkning.`,
})

/** Every claim the reel makes, in the order it makes them. */
export function claimsOf(d: Draft, f: Facts): Claim[] {
  const { shots, hook } = takeOf(d.take)
  const text = hookOf(d)
  return shots.flatMap(([kind], i): Claim[] => {
    const claims = shotClaims(kind, d, f)
    if (i > 0) return claims
    const opening = claimOf(
      kind,
      text,
      text === hook.text ? hook : undefined,
      f
    )
    // A hook that rests on the same words as its shot is told once.
    const same = claims.some((c) => c.evidence === opening.evidence)
    return opening.source && same ? claims : [opening, ...claims]
  })
}

function shotClaims(shot: ShotKind, d: Draft, f: Facts): Claim[] {
  switch (shot) {
    case "ask":
      return []
    case "race":
      return [
        {
          shot,
          text: `${f.ja} röstade ja och ${f.nej} nej.`,
          source: PROTOCOL,
          evidence: `${VOTE_LINE} Rösterna räknas upp här för att synas. I kammaren röstar alla samtidigt.`,
        },
      ]
    case "seats":
    case "flip":
      return [correctionClaim(shot, f)]
    case "parties":
      return [
        {
          shot,
          text: "S, V, C och MP röstade ja. M, SD, KD och L röstade nej.",
          source: PROTOCOL,
          evidence: `${VOTE_LINE} Ringarna visar dem som räknades på ett annat sätt än de menade.`,
        },
        correctionClaim(shot, f),
      ]
    case "about":
      return [
        {
          shot,
          text: "Riksdagen vill att lagen tydligt ska gälla alla som kan bli gravida, oavsett juridiskt kön.",
          source: REPORT,
          evidence:
            "Regeringen bör återkomma till riksdagen med ett lagförslag med kompletteringar som tydliggör att den som kan bli gravid, oavsett juridiskt kön, omfattas av lagen.",
        },
        {
          shot,
          text: `${LOCKED.law}.`,
          source: PROTOCOL,
          evidence:
            "Bara punkt 2 och 3 avgjordes med votering. Regeringens lagförslag är punkt 1.",
        },
      ]
    case "comment":
      return [
        claimOf(
          shot,
          d.script,
          SCRIPTS.find((s) => s.text === d.script),
          f
        ),
      ]
    case "end":
      return [
        {
          shot,
          text: LOCKED.endNote,
          source: PRACTICE,
          evidence:
            "Tillkännagivanden är inte rättsligt bindande, men utgångspunkten bör vara att regeringen tillgodoser dem.",
        },
      ]
  }
}

/** The post's own text, to paste under the reel. */
export const postText = (d: Draft, f: Facts) =>
  [
    hookOf(d),
    `Med ${f.ja} röster mot ${f.nej} uppmanade riksdagen den 25 november regeringen att förtydliga abortlagen, så att det framgår att den gäller alla som kan bli gravida, oavsett juridiskt kön. Själva lagändringen antogs samma dag utan rösträkning.`,
    `Fyra ledamöter anmälde att deras röst registrerats fel. Räknat som de avsett blir det ${f.meant.ja}–${f.meant.nej}, med samma utfall.`,
    "Källa: riksdagen, betänkande 2026/27:SoU3 punkt 2 och kammarens protokoll 2026/27:22.",
  ].join("\n\n")
