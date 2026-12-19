/**
 * The model: one type per table, holding what Riksdagen published, typed
 * and normalised, with none of our rules applied. Names follow Riksdagen's
 * own (`dok_id`, `intressent_id`), so a row can be traced to its source.
 * Facts (below) are what our rules conclude from it.
 */
import type { VoteChoice } from "./choice.ts"

/** A document: betänkande, proposition, interpellation, question, answer. */
export type DokumentRow = {
  dok_id: string
  rm: string
  doktyp: string
  beteckning: string
  organ: string
  titel: string
  subtitel: string
  mottagare: string
  /** YYYY-MM-DD */
  datum: string
  status: string
  /** Plain text, for the short documents a DM shows (fr, frs, ip); else null. */
  text: string | null
}

/** A dated step: "INL" filed, "BESV" answered, "UBE" committee work. */
export type DokAktivitetRow = {
  dok_id: string
  ordning: number
  kod: string
  namn: string
  /** YYYY-MM-DD */
  datum: string
}

/** A fact Riksdagen keeps about a document, by code: "notis", "rdbeslut". */
export type DokUppgiftRow = { dok_id: string; kod: string; text: string }

/** A person on a document: "undertecknare", "besvaradav", "stalldtill". */
export type DokIntressentRow = {
  dok_id: string
  ordning: number
  roll: string
  intressent_id: string
  namn: string
  partibet: string
}

/** A link to another document: "behandlar", "frågesvar", "ipsvarid". */
export type DokReferensRow = {
  dok_id: string
  ordning: number
  referenstyp: string
  ref_dok_id: string
  ref_dok_typ: string
  ref_dok_rm: string
  ref_dok_bet: string
  ref_dok_titel: string
  ref_dok_subtitel: string
}

/** A proposal in a proposition or motion ("Riksdagen ställer sig bakom …"). */
export type DokForslagRow = {
  dok_id: string
  nummer: string
  lydelse: string
}

/** A point of a committee's proposal, and how the chamber decided it. */
export type UtskottsforslagRow = {
  dok_id: string
  punkt: string
  rubrik: string
  forslag: string
  beslutstyp: string
  motforslag_nummer: string
  motforslag_partier: string
  /** Upper case, as `voteringId()` gives it; null when not voted on. */
  votering_id: string | null
  vinnare: string
}

/** A reservation or other counter-proposal to a point. */
export type MotforslagRow = {
  dok_id: string
  nummer: string
  typ: string
  partier: string
  punkt: string
}

/** Everything one `dokumentstatus` holds, as rows. */
export type DocumentRows = {
  dokument: DokumentRow
  aktivitet: DokAktivitetRow[]
  uppgift: DokUppgiftRow[]
  intressent: DokIntressentRow[]
  referens: DokReferensRow[]
  forslag: DokForslagRow[]
  utskottsforslag: UtskottsforslagRow[]
  motforslag: MotforslagRow[]
}

/** A vote in the chamber, on one point of a betänkande. */
export type VoteringRow = {
  votering_id: string
  rm: string
  beteckning: string
  punkt: string
  /** "sakfrågan" or "motivfrågan" */
  avser: string
  /** YYYY-MM-DD; null while Riksdagen has not dated the newest votes. */
  datum: string | null
}

/** One member's vote, with the party they belonged to that day. */
export type RostRow = {
  votering_id: string
  intressent_id: string
  namn: string
  parti: string
  valkrets: string
  rost: VoteChoice
}

/** A member of parliament, as they are now. */
export type PersonRow = {
  intressent_id: string
  tilltalsnamn: string
  efternamn: string
  parti: string
  valkrets: string
  status: string
  fodd_ar: string
  kon: string
}

// ---- facts ------------------------------------------------------------------

/** How one vote went, and how close it was. */
export type VoteFactRow = {
  votering_id: string
  Ja: number
  Nej: number
  Avstår: number
  Frånvarande: number
  margin: number
  absentCouldChange: boolean
}

/** One party's votes in one vote, and its line. */
export type PartyVoteRow = {
  votering_id: string
  parti: string
  Ja: number
  Nej: number
  Avstår: number
  Frånvarande: number
  line: VoteChoice | null
}

/** A member who voted against their party's line. */
export type DeviationRow = {
  votering_id: string
  intressent_id: string
  parti: string
  rost: VoteChoice
  line: VoteChoice
}
