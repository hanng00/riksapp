/**
 * Trender: how much a matter is talked about in the Riksdag over time, and
 * by whom. A trend is a curated term (with its spellings) counted in what
 * members and the government write: motions, written questions,
 * interpellations, bills, and the committee reports that decide them.
 *
 * Mentions measure attention, not position. Where a party stands shows only
 * in how it voted, so a trend links to its decisions rather than guessing.
 */

export type TrendTerm = {
  id: string
  label: string
  /** FTS5 expression over the search index (questions, bills, reports). */
  fts: string
  /** SQL LIKE patterns over motion titles (motions are not in the index). */
  like: string[]
}

/** Matters that come back. Words, not meanings: spellings are listed by hand. */
export const TREND_TERMS: TrendTerm[] = [
  {
    id: "gardsforsaljning",
    label: "Gårdsförsäljning",
    fts: "gårdsförsälj*",
    like: ["%gårdsförsälj%"],
  },
  {
    id: "varg",
    label: "Varg och rovdjur",
    fts: "varg OR vargar* OR vargjakt* OR vargstam* OR rovdjur*",
    like: ["%varg%", "%rovdjur%"],
  },
  {
    id: "karnkraft",
    label: "Kärnkraft",
    fts: "kärnkraft*",
    like: ["%kärnkraft%"],
  },
  { id: "abort", label: "Abort", fts: "abort*", like: ["%abort%"] },
  {
    id: "gang",
    label: "Gängkriminalitet",
    fts: 'gängkrimin* OR gängvåld* OR "kriminella gäng"',
    like: ["%gängkrimin%", "%gängvåld%", "%kriminella gäng%"],
  },
  {
    id: "visitationszoner",
    label: "Visitationszoner",
    fts: "visitationszon* OR säkerhetszon*",
    like: ["%visitationszon%", "%säkerhetszon%"],
  },
  {
    id: "friskolor",
    label: "Friskolor och vinster",
    fts: "friskol* OR skolkoncern* OR vinstuttag*",
    like: ["%friskol%", "%skolkoncern%", "%vinstuttag%"],
  },
  {
    id: "mobiler",
    label: "Mobiler i skolan",
    fts: "mobilförbud* OR mobiltelefoner OR mobilfri*",
    like: ["%mobilförbud%", "%mobiltelefoner%", "%mobilfri%"],
  },
  {
    id: "drivmedel",
    label: "Drivmedel och reduktionsplikt",
    fts: "reduktionsplikt* OR drivmedel* OR bensinpris* OR dieselpris*",
    like: ["%reduktionsplikt%", "%drivmedel%", "%bensinpris%"],
  },
  {
    id: "elpris",
    label: "Elpriser",
    fts: "elpris* OR elstöd* OR elräkning*",
    like: ["%elpris%", "%elstöd%"],
  },
  { id: "bistand", label: "Bistånd", fts: "bistånd*", like: ["%bistånd%"] },
  {
    id: "arbetskraftsinvandring",
    label: "Arbetskraftsinvandring",
    fts: "arbetskraftsinvandr* OR arbetstillstånd*",
    like: ["%arbetskraftsinvandr%", "%arbetstillstånd%"],
  },
  {
    id: "medborgarskap",
    label: "Medborgarskap",
    fts: "medborgarskap*",
    like: ["%medborgarskap%"],
  },
  {
    id: "public-service",
    label: "Public service",
    fts: '"public service" OR SVT OR "Sveriges Radio"',
    like: ["%public service%"],
  },
  { id: "ukraina", label: "Ukraina", fts: "ukraina*", like: ["%ukraina%"] },
  {
    id: "vardkoer",
    label: "Vårdköer",
    fts: "vårdköer OR vårdkö* OR vårdgaranti*",
    like: ["%vårdkö%", "%vårdgaranti%"],
  },
]

/** One document that mentions a term. */
export type TrendItem = {
  id: string
  kind: "mot" | "fr" | "ip" | "prop" | "bet"
  date: string
  title: string
  /** Who wrote it: party codes, or ["Regeringen"]; none for a committee report. */
  parties: string[]
}

export type TrendSummary = {
  id: string
  label: string
  total: number
  /** Mentions per month, "2024-03" → n, oldest first. */
  months: {
    month: string
    n: number
    byKind: Partial<Record<TrendItem["kind"], number>>
  }[]
  /** Who raised it most, by count of documents they wrote. */
  byParty: { party: string; n: number }[]
  /** Reports that decided something on it. */
  decisions: number
  last: string | null
}

/** "Anna Andersson (C)" → ["C"]. */
export const partyOfName = (name: string | null) => {
  const m = name?.match(/\(([A-ZÅÄÖ]{1,3})\)\s*$/)
  return m && m[1] !== "-" ? [m[1]!] : []
}

/** Every month from the first to the last, so a quiet month shows as zero. */
export function monthRange(from: string, to: string): string[] {
  const out: string[] = []
  let [y, m] = from.split("-").map(Number) as [number, number]
  const [ty, tm] = to.split("-").map(Number) as [number, number]
  while (y < ty || (y === ty && m <= tm)) {
    out.push(`${y}-${String(m).padStart(2, "0")}`)
    if (++m > 12) {
      m = 1
      y++
    }
  }
  return out
}

export function summarise(
  term: TrendTerm,
  items: TrendItem[],
  range: { from: string; to: string }
): TrendSummary {
  const months = monthRange(range.from, range.to).map((month) => ({
    month,
    n: 0,
    byKind: {} as Partial<Record<TrendItem["kind"], number>>,
  }))
  const at = new Map(months.map((m) => [m.month, m]))
  const parties = new Map<string, number>()
  for (const i of items) {
    const m = at.get(i.date.slice(0, 7))
    if (m) {
      m.n++
      m.byKind[i.kind] = (m.byKind[i.kind] ?? 0) + 1
    }
    for (const p of i.parties) parties.set(p, (parties.get(p) ?? 0) + 1)
  }
  return {
    id: term.id,
    label: term.label,
    total: items.length,
    months,
    byParty: [...parties]
      .map(([party, n]) => ({ party, n }))
      .sort((a, b) => b.n - a.n),
    decisions: items.filter((i) => i.kind === "bet").length,
    last: items.reduce<string | null>(
      (a, i) => (!a || i.date > a ? i.date : a),
      null
    ),
  }
}

/** Where Trender starts: the first autumn in the data. */
export const TRENDS_FROM = "2022-09"

/** Trender as the app reads it: every term's summary, and each term's documents. */
export type TrendsOverview = {
  terms: TrendSummary[]
  partyTotals: Record<string, number>
  /** When it was worked out (ISO time). */
  built: string
}
export type TrendDetail = { summary: TrendSummary; items: TrendItem[] }

/** A store row as a trend item: the party from the author's name, "(C)". */
export function trendItem(r: {
  id: string
  kind: TrendItem["kind"]
  date: string
  title: string
  fromName: string | null
  parties: string[] | null
}): TrendItem {
  return {
    id: r.id,
    kind: r.kind,
    date: r.date,
    title: r.title,
    parties:
      r.parties ??
      (r.kind === "prop" ? ["Regeringen"] : partyOfName(r.fromName)),
  }
}

/**
 * Every trend, worked out once: the overview and one detail per term, up to
 * `to` (a month, YYYY-MM). The nightly run stores these; the app serves them.
 */
export async function buildTrends(
  rowsOf: (t: TrendTerm) => Promise<Parameters<typeof trendItem>[0][]>,
  partyTotals: Record<string, number>,
  to: string,
  now = new Date()
): Promise<{ overview: TrendsOverview; details: Map<string, TrendDetail> }> {
  const details = new Map<string, TrendDetail>()
  for (const t of TREND_TERMS) {
    const items = (await rowsOf(t))
      .map(trendItem)
      .sort((a, b) => b.date.localeCompare(a.date))
    details.set(t.id, {
      summary: summarise(t, items, { from: TRENDS_FROM, to }),
      items,
    })
  }
  return {
    overview: {
      terms: [...details.values()].map((d) => d.summary),
      partyTotals,
      built: now.toISOString(),
    },
    details,
  }
}
