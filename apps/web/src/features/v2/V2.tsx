/**
 * v2: the flows as the app. Every layer has its own URL, so a shared link
 * opens the layer it was shared from, and back is the browser's back.
 *
 * /v2                          Hem: what was decided this week
 * /v2/vecka/2026-48            Hem for that week (ISO), the same forever
 * /v2/sok                      Sök
 * /v2/arende/$id               Ärende: who wanted what, did they get it
 * /v2/arende/$id/punkt/$punkt  Omröstning: how it was decided
 * /v2/arende/$id/kallor        Källor: where every fact comes from
 * /v2/parti/$parti             Parti: who it votes with
 * /v2/trender                  Trender: what the Riksdag talks about
 * /v2/trender/$id              One trend over time, and its decisions
 *
 * Three places, always reachable: Hem, Trender, Sök. A tab bar at the
 * bottom of a phone; the masthead's nav on a wide screen.
 */
import { useEffect, useState } from "react"
import { useCanGoBack, useRouter, useRouterState } from "@tanstack/react-router"
import { HouseIcon, SearchIcon, TrendingUpIcon } from "lucide-react"

import { addWeeks, parseWeek, type WeekKey } from "@workspace/shared"

import { LayerBar, LayerBody } from "@/components/system"

import { NotFound } from "@/app/NotFound"

import {
  BACK,
  HemLead,
  LEAD,
  LAYER,
  OpenCase,
  ScreenView,
  Share,
  type Nav,
  type Screen,
  thisWeek,
} from "./screens"
import { Pulsen, TrendLead } from "./trender"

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
      return s.week ? `/v2/vecka/${s.week}` : "/v2"
    case "sok":
      return `/v2/sok${q({ q: s.q })}`
    case "trender":
      return "/v2/trender"
    case "trend":
      return `/v2/trender/${id(s.id)}`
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
    case "sok":
    case "trender":
      return null
    case "trend":
      return { kind: "trender" }
    case "arende":
      return { kind: "hem", week: null }
    case "omrostning":
    case "kallor":
      return { kind: "arende", id: s.id }
    case "parti":
      return s.from
        ? { kind: "arende", id: s.from }
        : { kind: "hem", week: null }
  }
}

/**
 * What keeps a layer mounted: Hem is one screen whichever week it shows,
 * and Sök one screen whatever it searches for (typing must not remount it).
 */
const layerKey = (s: Screen) =>
  s.kind === "hem" || s.kind === "sok" ? s.kind : hrefOf(s)

const trailOf = (s: Screen): string[] => {
  const up = parentOf(s)
  return [...(up ? trailOf(up) : []), LAYER[s.kind]]
}

/** The screen a v2 address shows: hrefOf, backwards. */
export function screenOf(pathname: string, search: string): Screen | null {
  const q = new URLSearchParams(search)
  const parts = pathname
    .replace(/^\/v2\/?/, "")
    .split("/")
    .filter(Boolean)
    .map(decodeURIComponent)
  const [a, b, c, d] = parts
  if (!a) {
    // Links from before weeks had addresses counted back from the day they
    // were opened: ?vecka=2 is the week two weeks before today. V2Shell
    // moves them to the week's own address.
    const v = Number(q.get("vecka"))
    if (Number.isInteger(v) && v > 0) {
      const k = addWeeks(thisWeek(), -v)
      return { kind: "hem", week: k }
    }
    return { kind: "hem", week: null }
  }
  if (a === "vecka" && b && !c && parseWeek(b))
    return { kind: "hem", week: b === thisWeek() ? null : b }
  if (a === "sok" && !b) return { kind: "sok", q: q.get("q") ?? "" }
  if (a === "trender" && !c)
    return b ? { kind: "trend", id: b } : { kind: "trender" }
  if (a === "arende" && b) {
    if (!c) return { kind: "arende", id: b }
    if (c === "kallor" && !d) return { kind: "kallor", id: b }
    if (c === "punkt" && d) return { kind: "omrostning", id: b, punkt: d }
  }
  if (a === "parti" && b && !c)
    return {
      kind: "parti",
      parti: b,
      utskott: q.get("utskott"),
      med: q.get("med") ?? undefined,
      from: q.get("from") ?? "",
    }
  return null
}

// Which way the last move went, for the slide where the browser has no view
// transitions: set just before navigating.
let direction: "deeper" | "back" | null = null
const viewTransitions =
  typeof document !== "undefined" && "startViewTransition" in document
/** The fallback slide, only where view transitions do not do it. */
const slide = () => (viewTransitions ? null : direction)
// A step back the reader took with the back button, whatever the paths say.
let goingBack = false

/**
 * How the page moves between two /v2 addresses: the router's view transition
 * types, which motion.css animates. Deeper slides in from the right and back
 * slides out; another tab cross-fades; an earlier week comes in from the
 * left and a later one from the right, as on a calendar.
 */
export function v2Transition(from: string, to: string): string {
  const back = goingBack
  goingBack = false
  const a = screenOf(from, "")
  const b = screenOf(to, "")
  if (!a || !b) return "v2-swap"
  if (a.kind === "hem" && b.kind === "hem") {
    const wa = a.week ?? thisWeek()
    const wb = b.week ?? thisWeek()
    return wb < wa ? "v2-earlier" : wb > wa ? "v2-later" : "v2-swap"
  }
  if (back) return "v2-pop"
  if (tabOf(a) !== tabOf(b) && !parentOf(b)) return "v2-tab"
  const da = trailOf(a).length
  const db = trailOf(b).length
  return db > da ? "v2-push" : db < da ? "v2-pop" : "v2-swap"
}
// The week Hem last showed, so a wide screen keeps it beside an open case.
const remembered: { week: WeekKey | null } = { week: null }

function useWide() {
  const query = "(min-width: 1024px)"
  const [wide, setWide] = useState(
    () => typeof window !== "undefined" && window.matchMedia(query).matches
  )
  useEffect(() => {
    const m = window.matchMedia(query)
    const on = () => setWide(m.matches)
    m.addEventListener("change", on)
    return () => m.removeEventListener("change", on)
  }, [])
  return wide
}

function useNav() {
  const router = useRouter()
  const canGoBack = useCanGoBack()
  const nav: Nav = {
    push: (next) => {
      direction = "deeper"
      router.history.push(hrefOf(next))
    },
    replace: (next) => {
      direction = null
      router.history.replace(hrefOf(next))
    },
  }
  const back = (parent: Screen | null) => {
    direction = "back"
    goingBack = true
    if (canGoBack) router.history.back()
    else if (parent) router.history.push(hrefOf(parent))
  }
  return { nav, back, router }
}

/** Dela on a decision: Sök lives in the tabs. */
function BarEnd({ s }: { s: Screen }) {
  return s.kind === "arende" || s.kind === "omrostning" ? <Share s={s} /> : null
}

type Tab = "hem" | "trender" | "sok"
const tabOf = (s: Screen): Tab =>
  s.kind === "trender" || s.kind === "trend"
    ? "trender"
    : s.kind === "sok"
      ? "sok"
      : "hem"
const TABS: { tab: Tab; label: string; Icon: typeof HouseIcon; to: Screen }[] =
  [
    {
      tab: "hem",
      label: "Hem",
      Icon: HouseIcon,
      to: { kind: "hem", week: null },
    },
    {
      tab: "trender",
      label: "Trender",
      Icon: TrendingUpIcon,
      to: { kind: "trender" },
    },
    { tab: "sok", label: "Sök", Icon: SearchIcon, to: { kind: "sok" } },
  ]

/** A phone's three places, under the thumb. The current one is inked. */
function TabBar({ s, nav }: { s: Screen; nav: Nav }) {
  const current = tabOf(s)
  return (
    <nav
      aria-label="Huvudmeny"
      className="flex shrink-0 border-t border-foreground bg-background pb-[env(safe-area-inset-bottom)]"
    >
      {TABS.map(({ tab, label, Icon, to }) => (
        <button
          key={tab}
          type="button"
          aria-current={current === tab ? "page" : undefined}
          onClick={() =>
            current === tab && s.kind === to.kind ? undefined : nav.push(to)
          }
          className="group relative flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 text-caption2 text-muted-foreground transition-colors aria-[current=page]:text-foreground"
        >
          <span
            aria-hidden
            className="absolute inset-x-6 top-0 h-0.5 origin-center scale-x-0 bg-foreground transition-transform duration-300 ease-out group-aria-[current=page]:scale-x-100 motion-reduce:transition-none"
          />
          <Icon className="size-[22px] transition-transform duration-150 group-active:scale-90" />
          {label}
        </button>
      ))}
    </nav>
  )
}

/** Every /v2 address: the screen it names, laid out for the screen it is on. */
export function V2Shell() {
  const location = useRouterState({ select: (r) => r.location })
  const s = screenOf(location.pathname, location.searchStr)
  const { nav, router } = useNav()
  // Old shared links put the vote in the hash: open that vote.
  useEffect(() => {
    const m = s?.kind === "arende" && location.hash.match(/^punkt-(\w+)/)
    if (m && s?.kind === "arende")
      router.history.replace(
        hrefOf({ kind: "omrostning", id: s.id, punkt: m[1]! })
      )
  }, [s, location.hash, router])
  // Old ?vecka= links: to the week they meant, at its own address.
  const legacyWeek = s?.kind === "hem" && /[?&]vecka=/.test(location.searchStr)
  useEffect(() => {
    if (legacyWeek && s?.kind === "hem") router.history.replace(hrefOf(s))
  }, [legacyWeek, s, router])
  useEffect(() => {
    if (s?.kind === "hem") remembered.week = s.week
  }, [s])
  const wide = useWide()
  if (!s) return <NotFound />
  return wide ? <Wide s={s} nav={nav} /> : <V2Frame s={s} />
}

/** One layer, full height: the bar, then the screen. A phone's layout. */
export function V2Frame({ s }: { s: Screen }) {
  const { nav, back } = useNav()
  const parent = parentOf(s)
  const key = layerKey(s)
  return (
    <div className="mx-auto flex h-full w-full max-w-[560px] min-w-0 flex-col bg-background sm:border-x sm:border-hairline">
      <LayerBar
        back={parent ? BACK[parent.kind] : undefined}
        onBack={() => back(parent)}
        trail={trailOf(s)}
        origin="RiksApp"
        end={<BarEnd s={s} />}
      />
      <LayerBody key={key} direction={slide()} name="v2-layer">
        <ScreenView s={s} nav={nav} />
      </LayerBody>
      <TabBar s={s} nav={nav} />
    </div>
  )
}

const today = () =>
  new Intl.DateTimeFormat("sv-SE", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Europe/Stockholm",
  }).format(new Date())

/**
 * A wide screen: a masthead, the week down the left like a front page's
 * index, and the open layer beside it. Hem opens its lead story there, so
 * the page is never half empty.
 */
function Wide({ s, nav }: { s: Screen; nav: Nav }) {
  const { back } = useNav()
  const week: Screen = {
    kind: "hem",
    week: s.kind === "hem" ? s.week : remembered.week,
  }
  const open =
    s.kind === "arende" || s.kind === "omrostning" || s.kind === "kallor"
      ? s.id
      : s.kind === "parti"
        ? s.from || null
        : s.kind === "hem"
          ? LEAD
          : null
  const tab = tabOf(s)
  const parent = parentOf(s)
  // The list is always beside, so back to it is not a step worth a button.
  const up =
    parent && parent.kind !== "hem" && parent.kind !== "trender" ? parent : null
  const key = layerKey(s)
  const lead = s.kind === "hem" || s.kind === "trender"
  return (
    <div className="flex h-full flex-col bg-background">
      <header className="shrink-0 px-8 pt-5">
        <div className="mx-auto flex max-w-[1240px] items-end gap-8">
          <button
            type="button"
            onClick={() => nav.push({ kind: "hem", week: null })}
            className="font-heading text-[34px] leading-none font-semibold tracking-tight"
          >
            RiksApp
          </button>
          <p className="pb-0.5 text-footnote text-muted-foreground">
            Vad riksdagen beslutade, och vem som ville vad.
          </p>
          <nav className="ml-auto flex items-center gap-5 pb-0.5 text-subhead font-medium">
            {TABS.map(({ tab: t, label, Icon, to }) => (
              <button
                key={t}
                type="button"
                aria-current={tab === t ? "page" : undefined}
                onClick={() => nav.push(to)}
                className="flex min-h-9 items-center gap-1.5 border-b-2 border-transparent text-muted-foreground transition-colors hover:text-foreground aria-[current=page]:border-foreground aria-[current=page]:text-foreground"
              >
                <Icon className="size-4" /> {label}
              </button>
            ))}
          </nav>
        </div>
        <div className="mx-auto mt-3 flex max-w-[1240px] justify-between border-t-[3px] border-double border-foreground pt-1 text-caption text-muted-foreground first-letter:uppercase">
          <span className="first-letter:uppercase">{today()}</span>
          <span>Källa: Riksdagens öppna data</span>
        </div>
      </header>
      <div className="mx-auto flex min-h-0 w-full max-w-[1240px] flex-1 px-8">
        <aside className="w-[420px] shrink-0 overflow-y-auto border-r border-foreground pr-3">
          {tab === "trender" ? (
            <Pulsen
              current={s.kind === "trend" ? s.id : "lead"}
              onOpen={(id) =>
                (s.kind === "trend" ? nav.replace! : nav.push)({
                  kind: "trend",
                  id,
                })
              }
            />
          ) : (
            <OpenCase.Provider value={open}>
              <ScreenView s={week} nav={nav} />
            </OpenCase.Provider>
          )}
        </aside>
        <main className="flex min-w-0 flex-1 flex-col">
          {!lead && (
            <div className="px-3">
              <LayerBar
                back={up ? BACK[up.kind] : undefined}
                onBack={() => back(up)}
                trail={trailOf(s).slice(1)}
                origin={LAYER[s.kind]}
                end={<BarEnd s={s} />}
              />
            </div>
          )}
          <LayerBody
            key={key}
            direction={slide()}
            name="v2-layer"
          >
            <div className="mx-auto max-w-[720px] px-3">
              {s.kind === "hem" ? (
                <HemLead week={s.week ?? thisWeek()} nav={nav} />
              ) : s.kind === "trender" ? (
                <TrendLead onOpen={(id) => nav.push({ kind: "arende", id })} />
              ) : (
                <ScreenView key={key} s={s} nav={nav} />
              )}
            </div>
          </LayerBody>
        </main>
      </div>
    </div>
  )
}
