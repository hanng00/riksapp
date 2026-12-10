/**
 * Rules that turn Riksdagen's records into chat concepts. Ported from the
 * prototype scripts (riksdagschatten/build_chat.py and build_people.py) so the
 * live Worker and the nightly job agree.
 */
import { decodeEntities } from "@workspace/domain"

const TAG = /<[^>]+>/g
const NOISE =
  /^\((Applåder|Beslut fattades under § \d+\.|[A-ZÅÄÖ ]*TALMANNEN:.*)\)$/
const SALUTATION = /^(Herr|Fru) talman!\s*/

/** Speech HTML → paragraphs, without "Herr talman!" and stage directions. */
export function speechParagraphs(html: string | null | undefined): {
  paras: string[]
  applause: boolean
} {
  const text = decodeEntities((html ?? "").replace(TAG, "\n"))
  const all = text
    .split(/\n\s*/)
    .map((p) => p.trim())
    .filter(Boolean)
  const applause = all.includes("(Applåder)")
  const paras = all.filter((p) => !NOISE.test(p))
  if (paras[0]) paras[0] = paras[0].replace(SALUTATION, "")
  return { paras: paras.filter(Boolean), applause }
}

/**
 * A chat's id: the protocol plus a hash of the debate heading. Riksdagen has
 * no debate id, and both the live list of an MP's speeches and the bulk zip
 * carry these two fields, so live and precomputed chats share one id.
 */
export function chatId(protocolId: string, heading: string): string {
  let h = 0x811c9dc5
  for (let i = 0; i < heading.length; i++) {
    h ^= heading.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return `${protocolId}-${(h >>> 0).toString(36)}`
}

/** "Anna Andersson (S)" → "Anna Andersson" */
export function speakerName(talare: string): string {
  return talare.replace(/\s*\(.*\)$/, "")
}

export interface ThreadInput {
  nr: number
  from: string
  replik: boolean
}

/**
 * Who each reply answers. A main speech opens a thread; a reply answers the
 * last main speech, or the previous reply when two speakers trade replies.
 * Returns speech nr → the nr it replies to (null for main speeches).
 */
export function threadReplies(
  speeches: ThreadInput[]
): Map<number, number | null> {
  const out = new Map<number, number | null>()
  let owner: string | null = null
  let ownerMain: number | null = null
  const prev: Array<[string, number]> = []
  for (const s of speeches) {
    let replyTo: number | null = null
    if (!s.replik) {
      owner = s.from
      ownerMain = s.nr
    } else if (s.from === owner) {
      replyTo = prev.at(-1)?.[1] ?? ownerMain
    } else if (
      prev.length >= 2 &&
      prev.at(-1)![0] === owner &&
      prev.at(-2)![0] === s.from
    ) {
      replyTo = prev.at(-1)![1]
    } else {
      replyTo = ownerMain
    }
    prev.push([s.from, s.nr])
    out.set(s.nr, replyTo)
  }
  return out
}

/** Days between asking and answering ("answered after 76 days"). */
export function replyDelayDays(asked: string, answered: string): number {
  return Math.round((Date.parse(answered) - Date.parse(asked)) / 86_400_000)
}

/**
 * Whether a wait for an answer ran over the summer break, when the chamber
 * doesn't meet (late June to mid-August), so a slow answer is read fairly.
 */
export function spansSummerBreak(asked: string, answered: string): boolean {
  for (
    let y = Number(asked.slice(0, 4));
    y <= Number(answered.slice(0, 4));
    y++
  ) {
    const midsummer = `${y}-07-15`
    if (asked <= midsummer && midsummer <= answered) return true
  }
  return false
}

/** Committee codes → names, e.g. "SoU" → "Socialutskottet". */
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
  UFöU: "Sammansatta utrikes- och försvarsutskottet",
  EUN: "EU-nämnden",
}

export const committeeName = (code: string) => COMMITTEES[code] ?? code
