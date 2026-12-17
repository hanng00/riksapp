/**
 * Where an address from before goes now: /v2/… lost its prefix when it
 * became the app; /v1/… and the chat app's screens (DMs, stories, MPs'
 * phones, the party grid) go to the nearest layer that still exists.
 * Null: the address is current.
 */
export function legacyHref(
  pathname: string,
  search: string,
  hash = ""
): string | null {
  const tail = `${search && !search.startsWith("?") ? `?${search}` : search}${hash ? `#${hash.replace(/^#/, "")}` : ""}`
  const v2 = pathname.match(/^\/v2(\/.*)?$/)
  if (v2) return `${v2[1] || "/"}${tail}`
  const [a, b, c] = pathname.split("/").filter(Boolean)
  if (a === "v1") {
    if ((b === "arende" || b === "parti") && c) return `/${b}/${c}`
    if (b === "sok") return "/sok"
    return "/"
  }
  if (a === "partier") return b ? `/parti/${b}` : "/"
  if (a === "dm" || a === "idag" || a === "ledamoter") return "/"
  // An MP's phone and its chats: /0246927519019, /0246927519019/chats/x
  if (a && /^\d{6,}$/.test(a)) return "/"
  return null
}
