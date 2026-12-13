/** What the Partierna screens share: the scope in view and how a share reads. */
import { useSearch } from "@tanstack/react-router"
import { ALL_SCOPE, partnersOf, type PartyAgreement } from "@workspace/shared"

import { PARTY_ORDER } from "@/lib/riksdag"

/** The committee in view, from `?utskott=`; all votes without one. */
export const useScope = () =>
  useSearch({ strict: false, select: (s) => s.utskott ?? ALL_SCOPE })

/** The parties in the data, in their usual order; members without a party aren't one. */
export const partiesIn = (data: PartyAgreement) => {
  const seen = new Set(data.pairs.flatMap((p) => [p.a, p.b]))
  return PARTY_ORDER.filter((p) => p !== "-" && seen.has(p))
}

export const partners = (data: PartyAgreement, party: string, scope: string) =>
  partnersOf(data.pairs, party, scope)

/** 0.793 → "79 %", with a no-break space before the sign. */
export const percent = (share: number) => `${Math.round(share * 100)}\u00a0%`
