/**
 * What the search index and the home list hold for a document: one row per
 * report, proposition, interpellation and written question.
 */
import type { DocumentRows } from "./model.ts"
import { htmlParagraphs, splitRole } from "./text.ts"

/** Document types the index holds. */
export const SEARCH_KINDS = ["bet", "prop", "ip", "fr"] as const
export type SearchKind = (typeof SEARCH_KINDS)[number]

/** A row of the search index. */
export type IndexRow = {
  id: string
  rm: string
  kind: SearchKind
  title: string
  preview: string
  summary: string
  people: string
  date: string
  done: string | null
  from_id: string | null
  from_name: string | null
  to_id: string | null
  to_name: string | null
}

const PREVIEW = 200
const cut = (s: string, n = PREVIEW) =>
  s.length > n ? `${s.slice(0, n - 1)}…` : s
const named = (name: string, party: string) =>
  party ? `${name} (${party})` : name
const isSearchKind = (k: string): k is SearchKind =>
  (SEARCH_KINDS as readonly string[]).includes(k)

/** A document → its row in the index; null for a type the index skips. */
export function searchRow(doc: DocumentRows): IndexRow | null {
  const d = doc.dokument
  if (!isSearchKind(d.doktyp)) return null
  const uppgift = (kod: string) =>
    doc.uppgift.find((u) => u.kod === kod)?.text || null
  const base = {
    id: d.dok_id,
    rm: d.rm,
    kind: d.doktyp,
    title: d.titel,
    date: d.datum,
    from_id: null,
    from_name: null,
    to_id: null,
    to_name: null,
  }
  if (d.doktyp === "bet")
    return {
      ...base,
      preview:
        (uppgift("notisrubrik") ?? "").replace(/\s*\([^)]*\)\s*$/, "") ||
        d.titel,
      summary: htmlParagraphs(uppgift("notis")).join(" "),
      people: "",
      done: uppgift("beslutdatumtid")?.slice(0, 10) ?? null,
    }
  if (d.doktyp === "prop")
    return {
      ...base,
      preview: d.titel,
      summary: "",
      people: "Regeringen",
      done: null,
      from_name: "Regeringen",
    }

  // A question or interpellation: who asked whom, and the question's words.
  const asker = doc.intressent.find((p) => p.roll === "undertecknare")
  const minister =
    doc.intressent.find((p) => p.roll === "besvaradav") ??
    doc.intressent.find((p) => p.roll === "stalldtill")
  // The question's own words, without its "Fråga …", "av …", "till …" lines.
  const text = (d.text ?? "")
    .split("\n")
    .filter((l) => !/^(Fråga|Interpellation) \d|^(av|till) /.test(l))
    .join(" ")
  const askerName = asker ? named(asker.namn, asker.partibet) : d.subtitel
  const ministerName = minister
    ? named(splitRole(minister.namn).name, minister.partibet)
    : null
  const answered =
    d.status === "Besvarad"
      ? doc.aktivitet.find((a) => a.kod === "BESV")?.datum
      : undefined
  return {
    ...base,
    preview: cut(text) || d.titel,
    summary: text,
    people: [askerName, ministerName].filter(Boolean).join(" "),
    done: answered ?? null,
    from_id: asker?.intressent_id || null,
    from_name: askerName,
    to_id: minister?.intressent_id || null,
    to_name: ministerName,
  }
}
