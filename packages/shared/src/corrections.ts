/**
 * "Tryckte fel": members' own corrections of how a vote recorded them. The
 * result stands, so the only trace is a line in the chamber's protocol:
 *
 *   Sandra Sönnergren (V) och Gurgin Bakircioglu (MP) anmälde att de avsett
 *   att rösta ja men markerats ha röstat nej.
 */
import type { VoteChoice } from "@workspace/domain"

/** One member's correction: how the vote counted them, and what they meant. */
export type Correction = {
  name: string
  party: string
  meant: VoteChoice
  counted: VoteChoice
}

/** What every correction says, however its line was broken up. */
const MARKED = /markerats (?:som|ha|att)\b/

/** A line that can't be the start of a correction: a result, a heading or a table cell. */
const BEFORE_NOTE =
  /[.:]$|^Punkt \d|^\d|^-$|^(?:S|SD|M|V|C|KD|MP|L)(?:, ?\d.*)?$/

/**
 * Protocol lines with each correction on one line. Riksdagen's text breaks
 * some of them up: "… (båda", "M) anmälde att", "de", "avsett att …".
 */
export function joinCorrections(lines: string[]): string[] {
  const out: string[] = []
  for (const line of lines) {
    let note = line
    if (MARKED.test(line))
      while (
        !readCorrection(note) &&
        out.length &&
        !BEFORE_NOTE.test(out.at(-1)!)
      )
        note = `${out.pop()} ${note}`
    out.push(
      note === line
        ? line
        : note.replace(/ ?\u00ad ?/g, "").replace(/\( /g, "(")
    )
  }
  return out
}

/** Whether a protocol line is a member's correction, readable or not. */
export const isCorrection = (line: string): boolean =>
  MARKED.test(line) || /anmälde att .*avsett/.test(line)

const choice = (s: string): VoteChoice | null =>
  /röstat? ja/.test(s)
    ? "Ja"
    : /röstat? nej/.test(s)
      ? "Nej"
      : /avst/.test(s)
        ? "Avstår"
        : /frånvarande/.test(s)
          ? "Frånvarande"
          : null

/** "A, B och C (alla V) samt D (MP)" → each member with their party. */
function people(who: string): { name: string; party: string }[] | null {
  const groups = [...who.matchAll(/([^()]+)\((?:(båda|alla) )?([^()\s]+)\)/g)]
  if (groups.map((g) => g[0]).join("") !== who) return null
  const out: { name: string; party: string }[] = []
  for (const [, list, all, party] of groups) {
    const names = list!
      .split(/,| och | samt |^(?:och|samt) /)
      .map((n) => n.trim())
      .filter(Boolean)
    // "alla" with one name: the start of the list is missing.
    if (!names.length || (all && names.length < 2)) return null
    out.push(...names.map((name) => ({ name, party: party! })))
  }
  return out
}

/** One correction line → every member in it; null when it can't be read. */
export function readCorrection(note: string): Correction[] | null {
  // "at-t" and "hann" are the protocols' own slips.
  const m = note.match(
    /^(.+\)) (?:anmälde|meddelade) at-?t (hon|hann?|hen|de) avsett at-?t (.+?) men markerats (.+?)\.?$/
  )
  if (!m) return null
  const who = people(m[1]!)
  const meant = choice(m[3]!)
  const counted = choice(m[4]!)
  if (!who || !meant || !counted) return null
  // "de" is several and "hon" is one: anything else is a list misread.
  if (who.length > 1 !== (m[2] === "de")) return null
  if (/^\P{Lu}/u.test(m[1]!)) return null
  return who.map((p) => ({ ...p, meant, counted }))
}

/**
 * Every correction in a vote's notes. `complete` is false when some line
 * couldn't be read: the members are then too few to count with.
 */
export function readCorrections(notes: string[]): {
  corrections: Correction[]
  complete: boolean
} {
  const read = notes.map(readCorrection)
  return {
    corrections: read.flatMap((r) => r ?? []),
    complete: !read.includes(null),
  }
}

/** The correction a member made of this vote, if any. */
export const correctionOf = (
  corrections: Correction[],
  member: { name: string; party: string; vote: VoteChoice }
): Correction | undefined =>
  corrections.find(
    (c) =>
      c.name === member.name &&
      c.party === member.party &&
      c.counted === member.vote
  )
