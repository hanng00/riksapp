/**
 * The ärende the Worker already read to write the page (worker/page.ts) is
 * in the page as JSON: the app opens with it instead of asking again.
 */
import type { QueryClient } from "@tanstack/react-query"
import { Matter } from "@workspace/shared"

export function seedPage(qc: QueryClient) {
  const el = document.getElementById("page-data")
  if (!el?.textContent) return
  try {
    const d = JSON.parse(el.textContent) as {
      id: string
      case: unknown
      related: unknown
    }
    const found = Matter.parse(d.case)
    // Under the id in the address, which may be a bill's, and the report's own.
    for (const id of new Set([d.id, found.id]))
      qc.setQueryData(["flow", "case", id], found)
    qc.setQueryData(["flow", "related", found.id], d.related)
  } catch (e) {
    console.warn("Page data unreadable, fetching instead", e)
  }
  el.remove()
}
