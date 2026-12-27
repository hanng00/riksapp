/**
 * What an ärende's overview says beyond the record: each reservation's own
 * argument in one quoted sentence, and "Varför blev det så?", short true
 * lines on what decided a vote. Pure rules over what the Worker read; every
 * line can be checked against "Se röster".
 */
import {
  decodeEntities,
  partnersOf,
  partyLine,
  winningSide,
  type AgreementRow,
} from "@workspace/domain"
import { readCorrections } from "./corrections.ts"
import type { CasePoint } from "./schemas.ts"

// ---- reservations' own words --------------------------------------------------

const SOFT_HYPHEN = /­/g

/** A betänkande's HTML → its paragraphs as plain text, in order. */
export function reportParagraphs(html: string): string[] {
  return [...html.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/g)].map((m) =>
    decodeEntities(m[1]!.replace(/<[^>]+>/g, ""))
      .replace(SOFT_HYPHEN, "")
      .replace(/\s+/g, " ")
      .trim()
  )
}

/** Abbreviations that end in a full stop but not a sentence. */
const ABBREVIATIONS =
  /\b(?:bl\.a|t\.ex|m\.m|m\.fl|bl\.\s?a|d\.v\.s|dvs|s\.k|t\.o\.m|fr\.o\.m|jfr|ca|resp|kap|prop|bet|nr)\.$/i

/** A paragraph's sentences, keeping "bl.a." and the like whole. */
export function sentences(text: string): string[] {
  const out: string[] = []
  const re = /[.!?](?=\s+\p{Lu})/gu
  let from = 0
  let m
  while ((m = re.exec(text))) {
    const upTo = text.slice(from, m.index + 1)
    if (ABBREVIATIONS.test(upTo)) continue
    out.push(upTo.trim())
    from = m.index + 1
  }
  const rest = text.slice(from).trim()
  if (rest) out.push(rest)
  return out
}

export const firstSentence = (text: string) => sentences(text)[0] ?? text

/** A sentence that takes a position, rather than one that sets the scene. */
const STANCE =
  /\b(?:anser|anser vi|vill|menar|bör|måste|föreslår vi|vi föreslår)\b/i

/**
 * Each reservation's number → one sentence of its "Ställningstagande",
 * quoted as Riksdagen published it: the first that takes a position ("Vi
 * anser att …", "… bör …"), else the first. A reservation starts at a
 * paragraph that is only its number ("1."); they end at the next section.
 */
export function reservationStances(html: string): Map<string, string> {
  const texts = new Map<string, string[]>()
  const ps = reportParagraphs(html)
  // The last one: earlier ones are the table of contents and the proposal.
  const start = ps.lastIndexOf("Reservationer")
  if (start < 0) return new Map()
  let nr: string | null = null
  let inStance = false
  for (const p of ps.slice(start + 1)) {
    const heading = p.match(/^(\d+)\.$/)
    if (heading) {
      nr = heading[1]!
      inStance = false
    } else if (/^Särskilda yttranden$|^Bilaga\b/.test(p)) break
    else if (p === "Ställningstagande") inStance = true
    else if (inStance && nr && p)
      texts.set(nr, [...(texts.get(nr) ?? []), ...sentences(p)])
  }
  return new Map(
    [...texts].map(([n, all]) => [
      n,
      all.find((s) => STANCE.test(s)) ?? all[0]!,
    ])
  )
}

// ---- "Varför blev det så?" ----------------------------------------------------

/** One line on why a vote went as it did, tied to the vote that proves it. */
export type WhyLine = {
  punkt: string
  voteId: string | null
  text: string
  /** An unusual line-up's two parties, for "see how they usually vote". */
  pair: [string, string] | null
}

const percent = (share: number) => `${Math.round(share * 100)} %`
const andList = (xs: string[]) =>
  xs.length < 2
    ? (xs[0] ?? "")
    : `${xs.slice(0, -1).join(", ")} och ${xs.at(-1)}`

type Party = CasePoint["byParty"][number]
const NO_PARTY = "-"

/**
 * How many voted against their party, when following it would have made the
 * other side win; else 0. Members who reported that they were recorded
 * wrong didn't choose to break with it: they keep the vote they got.
 */
function deviationsDecided(byParty: Party[], notes: string[]): number {
  const { corrections, complete } = readCorrections(notes)
  if (!complete) return 0
  let ja = 0
  let nej = 0
  let followJa = 0
  let followNej = 0
  let broke = 0
  for (const p of byParty) {
    ja += p.Ja
    nej += p.Nej
    const line = p.party === NO_PARTY ? null : partyLine(p)
    if (line === "Ja" || line === "Nej") {
      const mistaken = { Ja: 0, Nej: 0, Avstår: 0, Frånvarande: 0 }
      for (const c of corrections)
        if (c.party === p.party && c.counted !== line) mistaken[c.counted]++
      const free =
        p.Ja + p.Nej + p.Avstår - mistaken.Ja - mistaken.Nej - mistaken.Avstår
      followJa += mistaken.Ja + (line === "Ja" ? free : 0)
      followNej += mistaken.Nej + (line === "Nej" ? free : 0)
      broke += free - p[line]
    } else {
      followJa += p.Ja
      followNej += p.Nej
    }
  }
  const actual = winningSide({ Ja: ja, Nej: nej })
  const followed = winningSide({ Ja: followJa, Nej: followNej })
  return actual && followed && actual !== followed ? broke : 0
}

/**
 * The most surprising pair of parties in one vote, against how often the
 * pair agreed in this committee's contested votes: two that rarely agree
 * and did, or two that nearly always agree and didn't.
 */
function unusualPair(
  byParty: Party[],
  baseline: AgreementRow[],
  scope: string
): { text: string; pair: [string, string] } | null {
  const lines = byParty
    .filter((p) => p.party !== NO_PARTY)
    .map((p) => ({ party: p.party, line: partyLine(p) }))
    // Two parties abstaining together took no side: not a line-up.
    .filter((p) => p.line === "Ja" || p.line === "Nej")
  if (new Set(lines.map((l) => l.line)).size < 2) return null
  // Two parties together says nothing when all but one party were: with one
  // party alone on the other side, every other pair is "together" too.
  const alone = (line: string | null) =>
    lines.length >= 4 && lines.filter((l) => l.line !== line).length < 2
  let best: { surprise: number; text: string; pair: [string, string] } | null =
    null
  for (const x of lines) {
    const known = new Map(
      partnersOf(baseline, x.party, scope)
        .filter((p) => p.votes >= 20)
        .map((p) => [p.party, p.share])
    )
    for (const y of lines) {
      if (x.party >= y.party) continue
      const share = known.get(y.party)
      if (share === undefined) continue
      const together = x.line === y.line
      if (together && alone(x.line)) continue
      const surprise = together ? 1 - share : share
      if (
        (together ? share < 0.35 : share > 0.9) &&
        surprise > (best?.surprise ?? 0)
      )
        best = {
          surprise,
          pair: [x.party, y.party],
          text: together
            ? `${x.party} och ${y.party} röstade likadant här. I utskottets omstridda voteringar gör de det i ${percent(share)} av fallen.`
            : `${x.party} och ${y.party} röstade olika här. I utskottets omstridda voteringar röstar de likadant i ${percent(share)} av fallen.`,
        }
    }
  }
  return best ? { text: best.text, pair: best.pair } : null
}

/**
 * At most two lines, only where they are true and not plain from the result:
 * an abstention that decided it, members whose break with their party did,
 * a single party that could have turned it, and an unusual line-up against
 * the committee's `baseline` (see agreementRows).
 */
export function whyLines(
  points: CasePoint[],
  baseline: AgreementRow[],
  scope = "alla"
): WhyLine[] {
  const found: (Omit<WhyLine, "pair"> & {
    rank: number
    pair?: [string, string]
  })[] = []
  for (const p of points.filter((x) => x.voted && x.byParty.length)) {
    const at = { punkt: p.punkt, voteId: p.voteId }
    const o = p.outcome
    if (o?.abstentionDeciding.length) {
      const who = o.abstentionDeciding
      found.push({
        ...at,
        rank: 0,
        text:
          who.length === 1
            ? `${who[0]} lade ned sina röster. Hade ${who[0]} röstat med förlorarna hade utfallet blivit det motsatta.`
            : `${andList(who)} lade ned sina röster. Hade något av partierna röstat med förlorarna hade utfallet blivit det motsatta.`,
      })
    }
    const broke = deviationsDecided(p.byParty, p.notes)
    if (broke)
      found.push({
        ...at,
        rank: 1,
        text: `${broke} ${broke === 1 ? "ledamot" : "ledamöter"} röstade annorlunda än sitt parti. Hade de följt partiet hade utfallet blivit det motsatta.`,
      })
    if (o && o.deciding.length === 1 && o.coalition.length > 1) {
      const who = o.deciding[0]!
      const line = partyLine(p.byParty.find((x) => x.party === who) ?? {})
      // Ja is the committee's proposal, Nej the reservation it was put against.
      const side =
        line === "Ja"
          ? "för utskottets förslag"
          : line === "Nej"
            ? p.against
              ? `för reservation ${p.against.nr}`
              : "mot utskottets förslag"
            : null
      found.push({
        ...at,
        rank: 2,
        text: `${side ? `${who} röstade ${side}. ` : ""}Hade ${who} röstat tvärtom hade utfallet blivit det motsatta.`,
      })
    }
    const unusual = unusualPair(p.byParty, baseline, scope)
    if (unusual) found.push({ ...at, rank: 3, ...unusual })
  }
  return (
    found
      .sort((a, b) => a.rank - b.rank)
      // The same fact on several points is said once, on the first.
      .filter((l, i, all) => all.findIndex((x) => x.text === l.text) === i)
      .slice(0, 2)
      .map(({ punkt, voteId, text, pair }) => ({
        punkt,
        voteId,
        text,
        pair: pair ?? null,
      }))
  )
}
