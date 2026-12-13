/**
 * v2: the flows as the app. Every layer has its own URL, so a shared link
 * opens the layer it was shared from, and back is the browser's back.
 *
 * /v2                          Hem: what was decided this week
 * /v2/sok                      Sök
 * /v2/arende/$id               Ärende: who wanted what, did they get it
 * /v2/arende/$id/punkt/$punkt  Omröstning: how it was decided
 * /v2/arende/$id/kallor        Källor: where every fact comes from
 * /v2/parti/$parti             Parti: who it votes with
 */
import { useEffect } from "react"
import { useCanGoBack, useRouter } from "@tanstack/react-router"
import { SearchIcon } from "lucide-react"

import { BarAction, LayerBar, LayerBody } from "@/components/system"

import {
  BACK,
  LAYER,
  ScreenView,
  Share,
  type Nav,
  type Screen,
} from "./screens"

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
      return `/v2${q({ vecka: s.vecka || null })}`
    case "sok":
      return "/v2/sok"
    case "arende":
      return `/v2/arende/${id(s.id)}`
    case "omrostning":
      return `/v2/arende/${id(s.id)}/punkt/${id(s.punkt)}`
    case "kallor":
      return `/v2/arende/${id(s.id)}/kallor`
    case "parti":
      return `/v2/parti/${id(s.parti)}${q({ utskott: s.utskott, med: s.med, from: s.from })}`
  }
}

/** The layer above this one: where back goes when there is no history. */
function parentOf(s: Screen): Screen | null {
  switch (s.kind) {
    case "hem":
      return null
    case "sok":
    case "arende":
      return { kind: "hem", vecka: 0 }
    case "omrostning":
    case "kallor":
      return { kind: "arende", id: s.id }
    case "parti":
      return s.from ? { kind: "arende", id: s.from } : { kind: "hem", vecka: 0 }
  }
}

const trailOf = (s: Screen): string[] => {
  const up = parentOf(s)
  return [...(up ? trailOf(up) : []), LAYER[s.kind]]
}

// Which way the last move went, for the slide: set just before navigating.
let direction: "deeper" | "back" | null = null

/** One layer, full height: the bar, then the screen. */
export function V2Frame({ s }: { s: Screen }) {
  const router = useRouter()
  const canGoBack = useCanGoBack()
  const parent = parentOf(s)
  const nav: Nav = {
    push: (next) => {
      direction = "deeper"
      router.history.push(hrefOf(next))
    },
  }
  const back = () => {
    direction = "back"
    if (canGoBack) router.history.back()
    else if (parent) router.history.push(hrefOf(parent))
  }
  // Old shared links put the vote in the hash: open that vote.
  useEffect(() => {
    const m = s.kind === "arende" && location.hash.match(/^#punkt-(\w+)/)
    if (m)
      router.history.replace(
        hrefOf({ kind: "omrostning", id: s.id, punkt: m[1]! })
      )
  }, [s, router])
  const key = hrefOf(s)
  return (
    <div className="mx-auto flex h-dvh w-full max-w-[560px] min-w-0 flex-col bg-background sm:border-x sm:border-hairline">
      <LayerBar
        back={parent ? BACK[parent.kind] : undefined}
        onBack={back}
        trail={trailOf(s)}
        origin="RiksApp"
        end={
          <span className="flex items-center gap-1">
            {(s.kind === "arende" || s.kind === "omrostning") && (
              <Share s={s} />
            )}
            {s.kind !== "sok" && (
              <BarAction
                icon={<SearchIcon />}
                label="Sök"
                onClick={() => nav.push({ kind: "sok" })}
              />
            )}
          </span>
        }
      />
      <LayerBody key={key} direction={direction}>
        <ScreenView key={key} s={s} nav={nav} />
      </LayerBody>
    </div>
  )
}
