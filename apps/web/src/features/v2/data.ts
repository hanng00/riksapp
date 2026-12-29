/** What every screen reads with, and the day it is in the Riksdag. */

export async function get<T>(
  path: string,
  parse: (x: unknown) => T
): Promise<T> {
  const res = await fetch(`/api${path}`)
  if (!res.ok) throw new Error(`Kunde inte hämta ${path} (${res.status}).`)
  return parse(await res.json())
}

/** Today in Stockholm, the Riksdag's clock. */
export const today = () =>
  new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Stockholm" }).format(
    new Date()
  )
