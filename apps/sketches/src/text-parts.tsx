/**
 * Readability building blocks: the same Riksdag prose, set four ways.
 * Each takes real text from a case and only changes how it is shown.
 */
import { useState } from "react"
import { CheckIcon, XIcon } from "lucide-react"
import { cn } from "@workspace/ui/lib/utils"

import { party } from "@/lib/riksdag"

import { type MotionRef, lead, parseProposal, PartyChip, seated } from "./kit"

/** The reading serif the phone already has (New York on Apple, Georgia elsewhere). */
export const SERIF = 'ui-serif, "New York", "Iowan Old Style", Georgia, serif'

/* ---------- Summary ---------- */

/** Guess a paragraph's job from its words, so it can carry a small heading. */
export function paragraphRole(p: string, i: number) {
  if (i === 0) return "Beslutet"
  if (/^Riksdagen sa (nej|ja) till (de )?övriga|lade .* till handlingarna/.test(p))
    return "Övrigt"
  if (/utskottet (anser|menar|konstaterar|noterar)|^[A-ZÅÄÖ]\w+utskottet/i.test(p))
    return "Utskottet tycker"
  if (/grundar sig|bakgrund|Riksrevisionen|motioner/i.test(p)) return "Bakgrund"
  if (/träder i kraft|börja[r]? gälla/i.test(p)) return "När det gäller"
  if (/krav|villkor|begränsning|får (endast|inte)/i.test(p)) return "Villkoren"
  return "Mer"
}

/** Summary paragraphs, short side notes pulled out of the flow. */
export function splitSummary(summary: string[]) {
  const main: string[] = []
  const aside: string[] = []
  for (const [i, p] of summary.entries())
    (i > 0 && paragraphRole(p, i) === "Övrigt" ? aside : main).push(p)
  return { main, aside }
}

/** "träder i kraft den 1 juni 2025" → a date badge. */
export const inForce = (summary: string[]) =>
  summary
    .join(" ")
    .match(/(?:träder i kraft|börja[r]? gälla) (?:den )?(\d{1,2} \w+ \d{4})/)?.[1]

export type Block = { kind: "p"; text: string } | { kind: "list"; items: string[] }

/**
 * Paragraphs after one that ends in a colon are the list it announces:
 * "Därför införs bland annat följande krav:" and then one krav per line.
 */
export function blocks(paras: string[]): Block[] {
  const out: Block[] = []
  let list: string[] | null = null
  for (const p of paras) {
    if (list && p.length < 260 && !/träder i kraft|börja[r]? gälla/.test(p)) {
      list.push(p)
      continue
    }
    if (list) out.push({ kind: "list", items: list })
    list = null
    out.push({ kind: "p", text: p })
    if (/:\s*$/.test(p)) list = []
  }
  if (list?.length) out.push({ kind: "list", items: list })
  return out
}

/** Paragraphs, with announced lists set as lists. */
export function Prose({
  paras,
  serif,
  className,
}: {
  paras: string[]
  serif?: boolean
  className?: string
}) {
  const style = serif ? { fontFamily: SERIF, fontSize: 16, lineHeight: 1.65 } : {}
  return (
    <div className={cn("flex flex-col gap-3 text-[15px] leading-[1.55] text-foreground/80", className)}>
      {blocks(paras).map((b, i) =>
        b.kind === "p" ? (
          <p key={i} style={style}>
            {b.text}
          </p>
        ) : (
          <ul key={i} className="flex flex-col gap-1.5" style={style}>
            {b.items.map((t) => (
              <li key={t} className="flex gap-2.5">
                <span className="mt-[0.6em] size-1.5 shrink-0 rounded-full bg-foreground/40" />
                <span>{t}</span>
              </li>
            ))}
          </ul>
        )
      )}
    </div>
  )
}

export function Lead({ text, serif }: { text: string; serif?: boolean }) {
  const [first, rest] = lead(text)
  return (
    <p
      className="text-[16px] leading-[1.55]"
      style={serif ? { fontFamily: SERIF, fontSize: 17, lineHeight: 1.6 } : {}}
    >
      <span className="font-semibold">{first}</span>
      {rest && <span className="text-foreground/75"> {rest}</span>}
    </p>
  )
}

/* ---------- Proposal ---------- */

/** "Säger ja till / nej till" with motions grouped by party, not by number. */
export function MotionVerdicts({
  text,
  compact,
}: {
  text: string
  compact?: boolean
}) {
  const { prose, yes, no, government } = parseProposal(text)
  return (
    <div className="flex flex-col gap-2.5">
      {prose.map((p) => (
        <p key={p} className="text-[15px] leading-[1.5]">
          {p}
        </p>
      ))}
      {government && (
        <Verdict kind="yes" label="Ja till regeringens förslag" refs={[]} />
      )}
      {yes.length > 0 && (
        <Verdict
          kind="yes"
          label={`Ja, delvis, till ${count(yes)}`}
          refs={yes}
          compact={compact}
        />
      )}
      {no.length > 0 && (
        <Verdict
          kind="no"
          label={`Nej till ${count(no)}`}
          refs={no}
          compact={compact}
        />
      )}
    </div>
  )
}

const count = (refs: MotionRef[]) =>
  refs.length === 1 ? "en motion" : `${refs.length} motioner`

function Verdict({
  kind,
  label,
  refs,
  compact,
}: {
  kind: "yes" | "no"
  label: string
  refs: MotionRef[]
  compact?: boolean
}) {
  const [open, setOpen] = useState(false)
  const Icon = kind === "yes" ? CheckIcon : XIcon
  const parties = seated(refs.flatMap((r) => r.parties))
  return (
    <div className="rounded-xl bg-muted/70 px-3 py-2">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        disabled={!refs.length}
        className="flex w-full items-center gap-2 text-left text-sm"
      >
        <span
          className={cn(
            "grid size-5 shrink-0 place-items-center rounded-full text-white",
            kind === "yes" ? "bg-vote-ja" : "bg-vote-nej"
          )}
        >
          <Icon className="size-3.5" strokeWidth={3} />
        </span>
        <span className="flex-1 font-medium">{label}</span>
        <span className="flex gap-1">
          {parties.map((p) => (
            <PartyChip key={p} code={p} size="sm" />
          ))}
        </span>
      </button>
      {open && !compact && (
        <ul className="mt-2 flex flex-col gap-1 border-t pt-2 text-[13px] text-muted-foreground">
          {refs.map((r) => (
            <li key={r.nr + (r.yrkande ?? "")} className="flex gap-2">
              <span className="w-10 shrink-0 tabular-nums">{r.nr}</span>
              <span className="flex-1">{r.who}</span>
              {r.yrkande && <span>yrk. {r.yrkande}</span>}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

/* ---------- Quote ---------- */

/** A reservation's own words as a pull quote: the party's colour on the rule. */
export function PartyQuote({
  parties,
  text,
  serif,
  title,
}: {
  parties: string[]
  text: string
  serif?: boolean
  title?: string
}) {
  return (
    <blockquote
      className="border-l-[3px] py-0.5 pl-3"
      style={{ borderColor: party(parties[0] ?? "-").color }}
    >
      {title && (
        <p className="mb-1 flex items-center gap-1.5 text-xs text-muted-foreground">
          <span className="flex gap-1">
            {seated(parties).map((p) => (
              <PartyChip key={p} code={p} size="sm" />
            ))}
          </span>
          {title}
        </p>
      )}
      <p
        className="text-[15px] leading-[1.5]"
        style={serif ? { fontFamily: SERIF, fontSize: 16, lineHeight: 1.55 } : {}}
      >
        {trimQuote(text)}
      </p>
    </blockquote>
  )
}

/** Drop the boilerplate opening ("Vi anser att", "Jag menar att") so the claim leads. */
export const trimQuote = (q: string) => {
  const t = q
    .replace(/^(Vi|Jag) (anser|menar|vill|efterlyser|konstaterar)( därför| därmed)? att /, "")
    .replace(/[.”"]*$/, ".")
  return t.charAt(0).toUpperCase() + t.slice(1)
}
