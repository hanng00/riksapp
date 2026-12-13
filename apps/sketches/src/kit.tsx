/**
 * Shared bits for the sketches: real cases (snapshots of /api/cases/:id),
 * a phone frame, and the text helpers the readability ideas build on.
 */
import type { ReactNode } from "react"
import { Case, partyLine, type CasePoint } from "@workspace/shared"
import { cn } from "@workspace/ui/lib/utils"

import { party, PARTY_ORDER } from "@/lib/riksdag"

import AU6 from "./fixtures/HD01AU6.json"
import SoU24 from "./fixtures/HC01SoU24.json"
import JuU11 from "./fixtures/HD01JuU11.json"

/** Three real ärenden: a close call, a clear law, and a 22-point catch-all. */
export const CASES = {
  AU6: Case.parse(AU6),
  SoU24: Case.parse(SoU24),
  JuU11: Case.parse(JuU11),
} as const
export const CASE_LABELS: Record<keyof typeof CASES, string> = {
  AU6: "AU6 · funktionsnedsättning (jämn omröstning)",
  SoU24: "SoU24 · gårdsförsäljning (ny lag)",
  JuU11: "JuU11 · straffrätt (22 punkter)",
}
/** The case picker every sketch shares. */
export const caseArg = {
  control: { type: "select" as const, labels: {} as Record<string, string> },
  options: [] as string[],
}
export type CaseKey = keyof typeof CASES
export const CASE_KEYS = Object.keys(CASES) as CaseKey[]
caseArg.options = CASE_KEYS
caseArg.control.labels = CASE_LABELS

/** A phone-sized column with the app's wallpaper, so options compare 1:1. */
export function Phone({
  label,
  children,
  className,
}: {
  label?: string
  children: ReactNode
  className?: string
}) {
  return (
    <figure className="flex shrink-0 flex-col gap-2">
      {label && (
        <figcaption className="px-1 text-sm font-semibold text-foreground">
          {label}
        </figcaption>
      )}
      <div
        className={cn(
          "relative min-h-[812px] w-[375px] overflow-hidden rounded-[28px] border-[6px] border-bezel bg-background",
          className
        )}
      >
        {children}
        {/* The fold of an iPhone 13 mini: what is above it is the first impression. */}
        <span
          aria-hidden
          className="pointer-events-none absolute inset-x-0 top-[800px] border-t-2 border-dashed border-primary/50"
        >
          <span className="absolute right-2 -top-5 rounded bg-primary/80 px-1.5 text-[10px] font-semibold text-white">
            skärmkant
          </span>
        </span>
      </div>
    </figure>
  )
}

/** Options side by side, scrolling sideways on a narrow screen. */
export function Board({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen items-start gap-6 overflow-x-auto bg-[#dfe2e7] p-6">
      {children}
    </div>
  )
}

/** Parties in seating order, independents out. */
export const seated = (ps: string[]) =>
  [...new Set(ps)]
    .filter((p) => p !== "-")
    .sort((a, b) => PARTY_ORDER.indexOf(a) - PARTY_ORDER.indexOf(b))

/** The parties whose line on a point was this choice. */
export const partiesVoting = (p: CasePoint, choice: "Ja" | "Nej" | "Avstår") =>
  seated(p.byParty.filter((b) => partyLine(b) === choice).map((b) => b.party))

/** A party as a small pill in its own colour: the unit every idea reuses. */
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
        size === "sm" ? "h-5 px-1.5 text-[10px]" : "h-6 px-2 text-[11px]",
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

export function PartyChips({
  parties,
  size,
}: {
  parties: string[]
  size?: "sm" | "md"
}) {
  return (
    <span className="inline-flex flex-wrap gap-1">
      {seated(parties).map((p) => (
        <PartyChip key={p} code={p} size={size} />
      ))}
    </span>
  )
}

export * from "./text"
