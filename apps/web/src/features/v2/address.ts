/** A screen's address; screenOf in V2.tsx reads it back. */
import type { Screen } from "./screens"

export function hrefOf(s: Screen): string {
  const q = (o: Record<string, string | number | null | undefined>) => {
    const p = new URLSearchParams()
    for (const [k, v] of Object.entries(o))
      if (v !== null && v !== undefined && v !== "") p.set(k, String(v))
    const t = p.toString()
    return t ? `?${t}` : ""
  }
  const id = (x: string) => encodeURIComponent(x)
  switch (s.kind) {
    case "hem":
      return s.week ? `/vecka/${s.week}` : "/"
    case "om":
      return "/om"
    case "ai":
      return "/ai"
    case "sok":
      return `/sok${q({ q: s.q })}`
    case "trender":
      return "/trender"
    case "trend":
      return `/trender/${id(s.id)}`
    case "arende":
      return `/arende/${id(s.id)}`
    case "omrostning":
      return `/arende/${id(s.id)}/punkt/${id(s.punkt)}`
    case "kallor":
      return `/arende/${id(s.id)}/kallor`
    case "parti":
      return `/parti/${id(s.parti)}${q({ utskott: s.utskott, med: s.med, from: s.from })}`
  }
}
