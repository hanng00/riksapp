/** The tab's title follows the screen, in the words the Worker first sent. */
import { useEffect } from "react"
import { useQuery } from "@tanstack/react-query"
import { caseHead, HEAD, partyHead, weekHead } from "@workspace/shared"

import { party } from "@/lib/riksdag"

import { caseQuery, type Screen } from "./screens"

const caseIdOf = (s: Screen | null) =>
  s?.kind === "arende" || s?.kind === "omrostning" || s?.kind === "kallor"
    ? s.id
    : null

export function usePageTitle(s: Screen | null) {
  const id = caseIdOf(s)
  const found = useQuery({ ...caseQuery(id ?? ""), enabled: id !== null }).data
  const title = !s
    ? "Politikerkollen"
    : id
      ? found && caseHead(found).title
      : s.kind === "hem"
        ? s.week
          ? weekHead(s.week).title
          : HEAD.hem.title
        : s.kind === "parti"
          ? partyHead(party(s.parti).name).title
          : s.kind === "trend"
            ? HEAD.trender.title
            : HEAD[s.kind as keyof typeof HEAD].title
  useEffect(() => {
    if (title) document.title = title
  }, [title])
}
