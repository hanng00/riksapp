import { useEffect } from "react"
import { useQuery } from "@tanstack/react-query"
import { Link, useNavigate, useSearch } from "@tanstack/react-router"
import { ChevronLeftIcon, ChevronRightIcon, XIcon } from "lucide-react"
import { partyLine, type Story } from "@workspace/shared"
import { cn } from "@workspace/ui/lib/utils"

import { PartyFaces } from "@/components/PartyFaces"
import { ErrorState } from "@/components/States"
import { queries } from "@/lib/queries"
import { formatDate, formatNumber } from "@/lib/riksdag"

/**
 * "Idag i Riksdagen", one story at a time. Tap the right half (or →) for
 * the next, the left half (or ←) for the previous.
 */
export function StoryScreen() {
  const today = useQuery(queries.today())
  const i = useSearch({ from: "/home/idag", select: (s) => s.i ?? 0 })
  const navigate = useNavigate()
  const stories = today.data?.stories ?? []
  const story = stories[Math.min(i, stories.length - 1)]
  const go = (n: number) => {
    if (n < 0) return
    if (n >= stories.length) void navigate({ to: "/" })
    else void navigate({ to: "/idag", search: { i: n }, replace: true })
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") go(i + 1)
      if (e.key === "ArrowLeft") go(i - 1)
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  })

  return (
    <div className="relative flex flex-1 flex-col bg-[#14181d] text-white">
      <div className="flex gap-1 px-3 pt-3" aria-hidden>
        {stories.map((_, n) => (
          <span
            key={n}
            className={cn(
              "h-[3px] flex-1 rounded-full",
              n <= i ? "bg-white" : "bg-white/30"
            )}
          />
        ))}
      </div>
      <header className="flex items-center gap-2 px-4 pt-3">
        <p className="flex-1 text-sm">
          <b className="font-semibold">Idag i Riksdagen</b>
          {today.data && (
            <span className="text-white/60">
              {" "}
              · {formatDate(today.data.date)}
            </span>
          )}
        </p>
        <Link
          to="/"
          aria-label="Stäng"
          className="grid size-11 place-items-center"
        >
          <XIcon className="size-6" />
        </Link>
      </header>

      {today.isError ? (
        <ErrorState error={today.error} onRetry={() => today.refetch()} />
      ) : story ? (
        <StoryCard story={story} />
      ) : (
        <p className="m-auto text-white/60">
          {today.isPending ? "Laddar …" : "Inget har hänt i kammaren idag."}
        </p>
      )}

      {/* Tap zones, under the card's own links. */}
      <button
        type="button"
        aria-label="Föregående"
        onClick={() => go(i - 1)}
        className="absolute top-24 bottom-28 left-0 w-1/3"
      >
        <ChevronLeftIcon className="hidden size-8 opacity-40 md:ml-2 md:block" />
      </button>
      <button
        type="button"
        aria-label="Nästa"
        onClick={() => go(i + 1)}
        className="absolute top-24 right-0 bottom-28 flex w-1/3 justify-end"
      >
        <ChevronRightIcon className="hidden size-8 self-center opacity-40 md:mr-2 md:block" />
      </button>
    </div>
  )
}

function StoryCard({ story }: { story: Story }) {
  const v = story.vote
  const sideOf = (c: "Ja" | "Nej") =>
    v?.byParty
      .filter((p) => p.party !== "-" && partyLine(p) === c)
      .map((p) => p.party) ?? []
  return (
    <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-6 pb-10">
      <p className="text-sm text-white/70">
        {story.label} · {story.detail}
      </p>
      <h2 className="mt-2 text-[26px] leading-tight font-bold">
        {story.title}
      </h2>

      {v && (
        <div className="mt-6">
          <p className="flex items-baseline gap-3 text-5xl font-bold tabular-nums">
            {formatNumber(v.totals.Ja ?? 0)}
            <span className="text-base font-normal text-white/70">ja</span>
            <span className="text-white/40">–</span>
            {formatNumber(v.totals.Nej ?? 0)}
            <span className="text-base font-normal text-white/70">nej</span>
          </p>
          <p className="mt-4 flex items-center gap-2 text-sm">
            <PartyFaces parties={sideOf("Ja")} /> röstade ja
          </p>
          <p className="mt-2 flex items-center gap-2 text-sm">
            <PartyFaces parties={sideOf("Nej")} /> röstade nej
            {v.against.length > 0 &&
              `, för reservationen från ${v.against.join(", ")}`}
          </p>
          <p className="mt-4 text-sm text-white/70">
            {formatNumber(v.totals.Frånvarande ?? 0)} ledamöter var frånvarande.
          </p>
        </div>
      )}

      {story.link && (
        <Link
          to={story.link.to === "case" ? "/arende/$dokId" : "/dm/$dokId"}
          params={{ dokId: story.link.id }}
          className="relative z-10 mt-8 self-start rounded-full bg-white px-5 py-2.5 font-semibold text-[#14181d]"
        >
          {story.link.to === "case" ? "Öppna ärendet" : "Öppna frågan"}
        </Link>
      )}
    </div>
  )
}
