/**
 * Politikerkollen's own building blocks, on the tokens in globals.css. The look is
 * a newspaper's: paper, ink, serif headlines, thin rules. Every screen is
 * made of these, so every screen follows the same grammar:
 *
 * 1. One screen is one layer. LayerBar says which layers you came through,
 *    and back names where it goes.
 * 2. Every layer answers one question, the kicker above its headline.
 * 3. Text is to read. Nothing without an arrow does anything.
 * 4. Something you can open ends in a line with →, and that line says what
 *    you will find there (OpenItem, OpenRow).
 * 5. + folds more out on the same layer (Fold, Unfold). ↗ leaves the app.
 * 6. Things are separated by rules, never boxed in boxes.
 */
import type { ReactNode } from "react"
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  ChevronDownIcon,
  MinusIcon,
  PlusIcon,
} from "lucide-react"
import { cn } from "@workspace/ui/lib/utils"

import { party } from "@/lib/riksdag"

/* ---------- Brand ---------- */

/**
 * The favicon's mark (the chamber's arcs on a rule) and the name. The mark
 * draws itself in once when the page opens (.brand-mark in motion.css).
 */
export function Wordmark({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-[0.3em]", className)}>
      <svg
        viewBox="4 18 56 35"
        aria-hidden
        className="brand-mark h-[0.8em] w-auto shrink-0 fill-current stroke-current"
      >
        <rect
          className="brand-rule"
          x="4"
          y="49"
          width="56"
          height="4"
          stroke="none"
        />
        <path className="brand-dome" d="M24 46a8 8 0 0 1 16 0z" stroke="none" />
        <path
          className="brand-arc"
          pathLength={1}
          d="M15 46a17 17 0 0 1 34 0"
          fill="none"
          strokeWidth="5"
        />
        <path
          className="brand-arc"
          pathLength={1}
          d="M6.5 46a25.5 25.5 0 0 1 51 0"
          fill="none"
          strokeWidth="5"
        />
      </svg>
      Politikerkollen
    </span>
  )
}

/* ---------- Layers ---------- */

/** The strip on top: back to the parent layer, and the trail to this one. */
export function LayerBar({
  back,
  onBack,
  trail,
  origin,
  end,
}: {
  /** The layer's own action, at the right: Sök on Hem, Dela on a decision. */
  end?: ReactNode
  /** The parent layer's name ("Ärendet"), or none on the first layer. */
  back?: string
  onBack?: () => void
  trail: string[]
  /** Shown where back would be on the first layer ("Öppnad från en länk"). */
  origin?: string
}) {
  return (
    <div className="flex h-11 shrink-0 items-center justify-between gap-3 border-b border-foreground px-5">
      {back ? (
        <button
          type="button"
          onClick={onBack}
          className="-ml-1 flex min-h-11 items-center gap-1.5 pr-2 text-subhead font-medium"
        >
          <ArrowLeftIcon className="size-4" />
          {back}
        </button>
      ) : (
        <span className="font-heading text-headline">
          {origin ?? <Wordmark />}
        </span>
      )}
      {trail.length > 1 && (
        <ol className="ml-auto flex min-w-0 items-center gap-1 truncate text-caption text-muted-foreground">
          {trail.map((t, i) => (
            <li key={i} className="flex items-center gap-1">
              {i > 0 && <span aria-hidden>/</span>}
              <span
                className={cn(
                  i === trail.length - 1 &&
                    "text-foreground motion-safe:animate-in motion-safe:duration-slow motion-safe:fade-in-0"
                )}
              >
                {t}
              </span>
            </li>
          ))}
        </ol>
      )}
      {end}
    </div>
  )
}

/**
 * The body of a layer. Deeper slides in from the right, back from the left,
 * so the motion says which way you went. Key it by depth to replay.
 */
export function LayerBody({
  direction,
  name,
  children,
}: {
  direction: "deeper" | "back" | null
  /** A view-transition name: the page's transition slides it as a layer. */
  name?: string
  children: ReactNode
}) {
  return (
    <div
      style={name ? { viewTransitionName: name } : undefined}
      className={cn(
        "min-h-0 flex-1 overflow-y-auto motion-safe:animate-in motion-safe:duration-slow motion-safe:ease-out",
        direction === "deeper" &&
          "motion-safe:fade-in-0 motion-safe:slide-in-from-right-6",
        direction === "back" &&
          "motion-safe:fade-in-0 motion-safe:slide-in-from-left-6"
      )}
    >
      {children}
    </div>
  )
}

/** A kicker that names the layer's question, the headline, and what follows. */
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
    <header className="px-5 pt-5">
      <p className="text-caption font-semibold tracking-[0.08em] text-muted-foreground uppercase">
        {question}
      </p>
      <h1 className="mt-2 font-heading text-title1 font-semibold text-balance">
        {title}
      </h1>
      {children}
    </header>
  )
}

/** A section: a rule, and a small-caps label. Plain text, not tappable. */
export function Section({
  title,
  note,
  className,
  children,
}: {
  title: string
  note?: string
  /** Room around the rule, where a section needs more than the rhythm. */
  className?: string
  children: ReactNode
}) {
  return (
    <section
      className={cn("mx-5 mt-8 border-t border-foreground pt-2", className)}
    >
      <h2 className="flex items-baseline justify-between gap-3 text-caption font-semibold tracking-[0.08em] uppercase">
        {title}
        {note && (
          <span className="font-normal tracking-normal text-muted-foreground normal-case">
            {note}
          </span>
        )}
      </h2>
      <div className="mt-1">{children}</div>
    </section>
  )
}

/**
 * The end of a list that has more: what is shown of how many, and the way
 * to the rest, where the list stops. Not an endless scroll: the reader
 * decides, and always knows how far in they are.
 */
export function ShowMore({
  shown,
  total,
  pending = false,
  onMore,
}: {
  shown: number
  /** How many there are, when known. */
  total?: number
  pending?: boolean
  onMore: () => void
}) {
  return (
    <div className="flex items-center justify-between gap-3 border-t border-hairline pt-3 pb-1">
      <span className="text-footnote text-muted-foreground tabular-nums">
        {total ? `${shown} av ${total}` : `${shown} visas`}
      </span>
      <button
        type="button"
        onClick={onMore}
        disabled={pending}
        className="flex min-h-11 items-center gap-1.5 rounded-full border border-foreground px-4 text-subhead font-medium transition hover:bg-foreground hover:text-background active:scale-[0.97] disabled:opacity-50"
      >
        {pending ? "Hämtar …" : "Visa fler"}
        <ChevronDownIcon className="size-4" />
      </button>
    </div>
  )
}

/**
 * The margin rule beside what is open on a wide screen. There is one at a
 * time, named for the page's view transition, so it slides from the item
 * it marked to the next one rather than blinking out and in.
 */
function Marker({ className }: { className: string }) {
  return (
    <span
      aria-hidden
      className={cn("absolute -left-3 w-[3px] bg-foreground", className)}
      style={{ viewTransitionName: "v2-marker" }}
    />
  )
}

/* ---------- Things you can open ---------- */

/**
 * Something that goes to another layer: a real link when it has an address,
 * so it can open in a new tab and search engines can follow it. A plain
 * click is still the app's own move, with its transition.
 */
export function Go({
  href,
  onOpen,
  children,
  ...rest
}: {
  href?: string
  onOpen: () => void
  children: ReactNode
  className?: string
  "aria-current"?: "page" | boolean
  "aria-label"?: string
}) {
  if (!href)
    return (
      <button type="button" onClick={onOpen} {...rest}>
        {children}
      </button>
    )
  return (
    <a
      href={href}
      onClick={(e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
        e.preventDefault()
        onOpen()
      }}
      {...rest}
    >
      {children}
    </a>
  )
}

/**
 * An item that opens the next layer. Its last line says what is there, →.
 * The whole item is the target (a stretched link), and tags inside it can
 * still be tapped on their own: give them `relative z-10`.
 */
export function OpenItem({
  href,
  onOpen,
  action,
  current = false,
  children,
}: {
  /** The next layer's address. */
  href?: string
  onOpen: () => void
  /** Open beside the list right now (a wide screen): marked in the margin. */
  current?: boolean
  /** What you will find on the next layer: "Hur röstade varje parti". */
  action: string
  children: ReactNode
}) {
  return (
    <div
      aria-current={current || undefined}
      className="group relative border-b border-hairline py-4 last:border-0"
    >
      {current && <Marker className="inset-y-4" />}
      {children}
      <Go
        href={href}
        onOpen={onOpen}
        className="mt-3 flex items-center gap-1.5 text-left text-subhead font-medium after:absolute after:inset-0 after:content-['']"
      >
        <span className="underline decoration-foreground/30 underline-offset-[3px] group-hover:decoration-foreground">
          {action}
        </span>
        <ArrowRightIcon className="size-4 transition duration-fast group-hover:translate-x-0.5 group-active:translate-x-1" />
      </Go>
    </div>
  )
}

/** Rows that open the next layer, one per line, between rules. */
export function OpenList({ children }: { children: ReactNode }) {
  return <div>{children}</div>
}

export function OpenRow({
  href,
  onOpen,
  current = false,
  children,
}: {
  href?: string
  onOpen: () => void
  current?: boolean
  children: ReactNode
}) {
  return (
    <Go
      href={href}
      onOpen={onOpen}
      aria-current={current || undefined}
      className="group relative flex min-h-11 w-full items-center gap-3 border-b border-hairline py-2.5 text-left last:border-0"
    >
      {current && <Marker className="inset-y-2.5" />}
      <span className="min-w-0 flex-1">{children}</span>
      <ArrowRightIcon className="size-4 shrink-0 text-muted-foreground transition duration-fast group-hover:translate-x-0.5 group-hover:text-foreground" />
    </Go>
  )
}

/* ---------- Things that fold out ---------- */

/** +: fold more out on the same layer. */
export function Fold({
  label,
  open,
  onToggle,
}: {
  label: ReactNode
  open: boolean
  onToggle: () => void
}) {
  const Icon = open ? MinusIcon : PlusIcon
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-expanded={open}
      className="flex min-h-11 w-full items-center gap-2 py-2 text-left text-subhead"
    >
      <Icon className="size-4 shrink-0" />
      <span className="underline decoration-foreground/30 underline-offset-[3px]">
        {label}
      </span>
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

/** Their words, not ours: what a party or Riksdagen wrote, set as a quote. */
export function Quote({
  children,
  className,
}: {
  children: ReactNode
  className?: string
}) {
  return (
    <p
      className={cn(
        "border-l-2 border-foreground/70 pl-3 font-quote text-reading italic",
        className
      )}
    >
      {children}
    </p>
  )
}

/** A party as a small tag in its own colour. */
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
        "inline-flex items-center gap-1 rounded-sm font-semibold whitespace-nowrap",
        size === "sm" ? "h-5 px-1 text-caption2" : "h-6 px-1.5 text-caption",
        muted && "opacity-35"
      )}
      style={{
        backgroundColor: `color-mix(in srgb, ${m.color} 14%, transparent)`,
        color: m.ink,
      }}
    >
      <span
        aria-hidden
        className="size-1.5 rounded-full"
        style={{ backgroundColor: m.color }}
      />
      {code}
    </span>
  )
}

/** Did they get it: in words, never Ja/Nej (those say how someone voted). */
export function Outcome({
  got,
  partial = false,
  votesFor,
  votesAgainst,
}: {
  got: boolean
  /** Granted only in part ("bifaller delvis"). */
  partial?: boolean
  votesFor: number
  votesAgainst: number
}) {
  const close = Math.abs(votesFor - votesAgainst) <= 5
  return (
    <span className="flex flex-wrap items-baseline gap-x-2 text-subhead">
      <span
        className={cn("font-semibold", got ? "text-vote-ja" : "text-vote-nej")}
      >
        {!got
          ? "Fick inte igenom det"
          : partial
            ? "Fick delvis igenom det"
            : "Fick igenom det"}
      </span>
      <span className="font-semibold whitespace-nowrap tabular-nums">
        {votesFor}–{votesAgainst}
      </span>
      {close && (
        <span className="text-footnote text-muted-foreground">knappt</span>
      )}
    </span>
  )
}

/** Who voted which way: the line a reader came for. Tags open the party. */
export function Sides({
  forParties,
  against,
  abstained,
  onParty,
}: {
  forParties: string[]
  against: string[]
  /** Parties whose line was to abstain, and how many members abstained in all. */
  abstained?: { parties: string[]; count: number }
  onParty?: (party: string) => void
}) {
  const tag = (p: string) =>
    onParty ? (
      <button
        key={p}
        type="button"
        onClick={() => onParty(p)}
        title={`Vilka röstar ${p} med?`}
        className="relative z-10 rounded-sm transition duration-fast hover:ring-1 hover:ring-foreground/40"
      >
        <PartyChip code={p} size="sm" />
      </button>
    ) : (
      <PartyChip key={p} code={p} size="sm" />
    )
  return (
    <dl className="grid grid-cols-[3.5rem_1fr] items-center gap-x-2 gap-y-1.5 text-footnote">
      <dt className="text-muted-foreground">För</dt>
      <dd className="flex flex-wrap gap-1">{forParties.map(tag)}</dd>
      <dt className="text-muted-foreground">Emot</dt>
      <dd className="flex flex-wrap gap-1">{against.map(tag)}</dd>
      {abstained && abstained.parties.length > 0 && (
        <>
          <dt className="text-muted-foreground">Avstod</dt>
          <dd className="flex flex-wrap items-center gap-1">
            {abstained.parties.map(tag)}
            <span className="ml-1 text-muted-foreground tabular-nums">
              {abstained.count} ledamöter
            </span>
          </dd>
        </>
      )}
    </dl>
  )
}

/** The one action a layer bar carries: an icon and a word, never an icon alone. */
export function BarAction({
  icon,
  label,
  onClick,
}: {
  icon: ReactNode
  label: string
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="-mr-1 flex min-h-11 shrink-0 items-center gap-1.5 pl-2 text-subhead font-medium [&_svg]:size-4"
    >
      {icon}
      {label}
    </button>
  )
}
