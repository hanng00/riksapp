/**
 * Text as Riksdagen writes it: HTML with a handful of entities, and names
 * with a minister's title in front. Workers have no DOM, so this is regex.
 */

const ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  aring: "å",
  auml: "ä",
  ouml: "ö",
  Aring: "Å",
  Auml: "Ä",
  Ouml: "Ö",
  eacute: "é",
  uuml: "ü",
  ndash: "–",
  mdash: "—",
  hellip: "…",
  laquo: "«",
  raquo: "»",
  rsquo: "’",
  lsquo: "‘",
  rdquo: "”",
  ldquo: "“",
  shy: "",
}

/** HTML entity decoding for the entities Riksdagen uses: Workers have no DOM. */
export function decodeEntities(s: string): string {
  return s.replace(/&(#x?[0-9a-f]+|\w+);/gi, (m, e: string) => {
    if (e[0] === "#") {
      const code =
        e[1] === "x" || e[1] === "X"
          ? parseInt(e.slice(2), 16)
          : parseInt(e.slice(1), 10)
      return Number.isFinite(code) ? String.fromCodePoint(code) : m
    }
    return ENTITIES[e] ?? ENTITIES[e.toLowerCase()] ?? m
  })
}

const TAG = /<[^>]+>/g
const BLOCK = /<\/?(p|div|li|ul|ol|br|h\d|tr|table|dl|dt|dd)\b[^>]*>/gi

/** Document HTML → its paragraphs and list items, as plain text. */
export function htmlParagraphs(html: string | null | undefined): string[] {
  return decodeEntities((html ?? "").replace(BLOCK, "\n").replace(TAG, ""))
    .replace(/ /g, " ")
    .split(/\n\s*/)
    .map((p) => p.replace(/\s+/g, " ").trim())
    .filter(Boolean)
}

/**
 * "Finansminister Elisabeth Svantesson" → role and name. Roles can be long
 * ("Minister för … och utrikeshandel"): the role ends at its last word that
 * is lowercase or a minister's title, and the name is what follows.
 */
export function splitRole(title: string): { name: string; role?: string } {
  const words = title.trim().split(/\s+/)
  const end = words.findLastIndex(
    (w) => /^\p{Ll}/u.test(w) || /(minister|ministern|Statsrådet)$/i.test(w)
  )
  return end < 0 || end === words.length - 1
    ? { name: title.trim() }
    : {
        role: words.slice(0, end + 1).join(" "),
        name: words.slice(end + 1).join(" "),
      }
}

