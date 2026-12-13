/**
 * RiksApp's own building blocks, on the tokens in globals.css. Every screen
 * is made of these, so every screen follows the same grammar:
 *
 * 1. One screen is one layer. LayerBar says which layers you came through,
 *    and back names where it goes.
 * 2. Every layer answers one question, written above its title (LayerHeader).
 * 3. Text on the background is to read. Tapping it does nothing.
 * 4. A white card is something you can open (OpenCard, OpenRow). Its last
 *    line, in blue with a ›, says what you will find there.
 * 5. ˅ folds more out on the same layer (Fold, Unfold). ↗ leaves the app.
 * 6. A card never holds another card.
 */
import type { ReactNode } from "react"
import {
  ChevronDownIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
} from "lucide-react"
import { cn } from "@workspace/ui/lib/utils"

import { party } from "@/lib/riksdag"

/* ---------- Layers ---------- */

/** The bar on top: back to the parent layer, and the trail to this one. */
export function LayerBar({
  back,
  onBack,
  trail,
  origin,
}: {
  /** The parent layer's name ("Ärendet"), or none on the first layer. */
  back?: string
  onBack?: () => void
  trail: string[]
  /** Shown where back would be on the first layer ("Öppnad från en länk"). */
  origin?: string
}) {
  return (
    <div className="shrink-0 border-b border-hairline bg-background/95 px-2 pt-2 pb-1.5 backdrop-blur">
      <div className="flex h-8 items-center">
        {back ? (
          <button
            type="button"
            onClick={onBack}
            className="flex items-center text-primary"
          >
            <ChevronLeftIcon className="size-6" />
            <span className="text-body">{back}</span>
          </button>
        ) : (
          <span className="px-2 text-footnote text-muted-foreground">
            {origin}
          </span>
        )}
      </div>
      <ol className="flex items-center gap-1 px-2 text-caption text-muted-foreground">
        {trail.map((t, i) => (
          <li key={i} className="flex items-center gap-1">
            {i > 0 && <ChevronRightIcon className="size-3" />}
            <span
              className={cn(
                i === trail.length - 1 &&
                  "font-semibold text-foreground motion-safe:animate-in motion-safe:duration-slow motion-safe:fade-in-0"
              )}
            >
              {t}
            </span>
          </li>
        ))}
      </ol>
    </div>
  )
}

/**
 * The body of a layer. Deeper slides in from the right, back from the left,
 * so the motion says which way you went. Key it by depth to replay.
 */
export function LayerBody({
  direction,
  children,
}: {
  direction: "deeper" | "back" | null
  children: ReactNode
}) {
  return (
    <div
      className={cn(
        "min-h-0 flex-1 overflow-y-auto motion-safe:animate-in motion-safe:duration-slow motion-safe:ease-out",
        direction === "deeper" &&
          "motion-safe:fade-in-0 motion-safe:slide-in-from-right-8",
        direction === "back" &&
          "motion-safe:fade-in-0 motion-safe:slide-in-from-left-8"
      )}
    >
      {children}
    </div>
  )
}

/** A layer's question, its title, and what follows the title. */
export function LayerHeader({
  question,
  title,
  children,
}: {
  question: string
  title: ReactNode
  children?: ReactNode
}) {
  return (
    <header className="px-5 pt-4">
      <p className="text-footnote font-medium text-muted-foreground">
        {question}
      </p>
      <h1 className="mt-1 text-title1 text-balance">{title}</h1>
      {children}
    </header>
  )
}

/** A heading inside a layer: plain text on the background, not tappable. */
export function Section({
  title,
  note,
  children,
}: {
  title: string
  note?: string
  children: ReactNode
}) {
  return (
    <section className="mt-7">
      <h2 className="px-5 text-footnote font-semibold tracking-wide text-muted-foreground uppercase">
        {title}
      </h2>
      {note && (
        <p className="px-5 text-footnote text-muted-foreground">{note}</p>
      )}
      <div className="mt-2">{children}</div>
    </section>
  )
}

/* ---------- Things you can open ---------- */

/** A white card that opens the next layer, and says what is there. */
export function OpenCard({
  onOpen,
  action,
  children,
}: {
  onOpen: () => void
  /** What you will find on the next layer: "Hur röstade varje parti". */
  action: string
  children: ReactNode
}) {
  return (
    <button
      type="button"
      onClick={onOpen}
      className="w-full rounded-2xl bg-card text-left shadow-card transition duration-fast hover:shadow-raised active:scale-[0.985]"
    >
      <div className="px-4 pt-3.5 pb-3">{children}</div>
      <div className="flex items-center justify-between border-t border-hairline px-4 py-2.5 text-subhead font-medium text-primary">
        <span>{action}</span>
        <ChevronRightIcon className="size-4" />
      </div>
    </button>
  )
}

/** A white group of rows; each OpenRow in it opens the next layer. */
export function OpenList({ children }: { children: ReactNode }) {
  return (
    <div className="mx-3 overflow-hidden rounded-2xl bg-card shadow-card">
      {children}
    </div>
  )
}

export function OpenRow({
  onOpen,
  children,
}: {
  onOpen: () => void
  children: ReactNode
}) {
  return (
    <button
      type="button"
      onClick={onOpen}
      className="flex w-full items-center gap-2 border-b border-hairline px-4 py-2.5 text-left transition-colors duration-fast last:border-0 hover:bg-foreground/[0.02] active:bg-foreground/[0.05]"
    >
      <span className="min-w-0 flex-1">{children}</span>
      <ChevronRightIcon className="size-4 shrink-0 text-primary" />
    </button>
  )
}

/* ---------- Things that fold out ---------- */

/** ˅: fold more out on the same layer. */
export function Fold({
  label,
  open,
  onToggle,
}: {
  label: ReactNode
  open: boolean
  onToggle: () => void
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-expanded={open}
      className="flex w-full items-center justify-between px-5 py-2 text-left text-subhead font-medium text-primary"
    >
      <span>{label}</span>
      <ChevronDownIcon
        className={cn("size-4 transition duration-fast", open && "rotate-180")}
      />
    </button>
  )
}

/** What a Fold shows: it drops in from above. */
export function Unfold({
  className,
  children,
}: {
  className?: string
  children: ReactNode
}) {
  return (
    <div
      className={cn(
        "motion-safe:animate-in motion-safe:duration-fast motion-safe:fade-in-0 motion-safe:slide-in-from-top-1",
        className
      )}
    >
      {children}
    </div>
  )
}

/* ---------- Content ---------- */

/** Their words, not ours: what a party or Riksdagen wrote, in serif. */
export function Quote({
  children,
  className,
}: {
  children: ReactNode
  className?: string
}) {
  return <p className={cn("font-quote text-reading", className)}>{children}</p>
}

/** A party as a small pill in its own colour. */
export function PartyChip({
  code,
  size = "md",
  muted = false,
}: {
  code: string
  size?: "sm" | "md"
  muted?: boolean
}) {
  const m = party(code)
  return (
    <span
      title={m.name}
      className={cn(
        "inline-flex items-center rounded-full font-bold whitespace-nowrap",
        size === "sm" ? "h-5 px-1.5 text-caption2" : "h-6 px-2 text-caption2",
        muted && "opacity-35"
      )}
      style={{
        backgroundColor: `color-mix(in srgb, ${m.color} 16%, white)`,
        color: m.ink,
        boxShadow: `inset 0 0 0 1px color-mix(in srgb, ${m.color} 40%, white)`,
      }}
    >
      {code}
    </span>
  )
}

/** Did they get it: in words, never Ja/Nej (those say how someone voted). */
export function Outcome({
  got,
  votesFor,
  votesAgainst,
}: {
  got: boolean
  votesFor: number
  votesAgainst: number
}) {
  const close = Math.abs(votesFor - votesAgainst) <= 5
  return (
    <span className="flex flex-wrap items-baseline gap-x-2 text-subhead">
      <span className={cn("font-bold", got ? "text-vote-ja" : "text-vote-nej")}>
        {got ? "Fick igenom det" : "Fick inte igenom det"}
      </span>
      <span className="font-semibold whitespace-nowrap tabular-nums">
        {votesFor} mot {votesAgainst}
      </span>
      {close && (
        <span className="text-footnote text-muted-foreground">knappt</span>
      )}
    </span>
  )
}
