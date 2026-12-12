import { useState } from "react"
import { PinIcon, Share2Icon } from "lucide-react"
import { Link } from "@tanstack/react-router"
import {
  partyLine,
  utskottOf,
  type Case,
  type CasePoint,
} from "@workspace/shared"

import { Divider, Note } from "@/components/ChatLines"
import { PartyFaces } from "@/components/PartyFaces"
import { Term } from "@/components/Term"
import { excerpt, formatDate, formatNumber, voteColor } from "@/lib/riksdag"

/** The point the overview leads with: the first one the chamber voted on. */
export const mainPoint = (c: Case): CasePoint | undefined =>
  c.points.find((p) => p.voted && (p.totals.Ja ?? 0) + (p.totals.Nej ?? 0) > 0)

const scrollToPoint = (punkt: string) =>
  document
    .getElementById(`punkt-${punkt}`)
    ?.scrollIntoView({ behavior: "smooth", block: "start" })

/**
 * Where the ärende stands, before anything else: the question, what was
 * decided and when, the deciding vote, and why it went as it did. Pinned at
 * the top like a group's description, not a message.
 */
export function StateCard({ c }: { c: Case }) {
  const [more, setMore] = useState(false)
  const main = mainPoint(c)
  const voted = c.points.filter((p) => p.voted).length
  const summary = more ? c.summary : c.summary.slice(0, 1)

  return (
    <article className="mt-3 rounded-2xl bg-card p-4 shadow-[0_1px_0.5px_rgb(0_0_0/0.08)]">
      <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <PinIcon className="size-3.5" aria-hidden />
        {c.decided
          ? `Beslutat ${formatDate(c.decided)}`
          : "Kammaren har inte röstat än"}
      </p>
      <h2 className="mt-1 text-[19px] leading-snug font-semibold">
        {c.headline ?? c.title}
      </h2>
      {summary.map((p) => (
        <p key={p} className="mt-1.5 text-[15px]">
          {p}
        </p>
      ))}
      {c.summary.length > 1 && (
        <button
          type="button"
          onClick={() => setMore(!more)}
          className="mt-1 text-sm text-primary"
        >
          {more ? "Visa mindre" : "Läs mer"}
        </button>
      )}
      {c.decided && c.summary.length > 0 && (
        <p className="mt-1 text-xs text-muted-foreground">
          Riksdagens beslut i korthet
        </p>
      )}

      {main && <Result point={main} others={voted - 1} />}

      {c.why.length > 0 && (
        <section className="mt-3 border-t pt-3">
          <h3 className="text-sm font-semibold">Varför blev det så?</h3>
          <ul className="mt-1.5 flex flex-col gap-2">
            {c.why.map((w) => (
              <li key={w.punkt + w.text} className="text-[15px]">
                {voted > 1 && (
                  <span className="text-muted-foreground">
                    Punkt {w.punkt}:{" "}
                  </span>
                )}
                {w.text}{" "}
                <button
                  type="button"
                  onClick={() => scrollToPoint(w.punkt)}
                  className="text-sm text-primary"
                >
                  Visa omröstningen
                </button>
                {w.pair && (
                  <>
                    {" · "}
                    <Link
                      to="/v1/parti/$parti"
                      params={{ parti: w.pair[0] }}
                      search={{
                        utskott: utskottOf(c.bet) ?? undefined,
                        med: w.pair[1],
                        fran: c.id,
                      }}
                      className="text-sm text-primary"
                    >
                      Så brukar de rösta
                    </Link>
                  </>
                )}
              </li>
            ))}
          </ul>
          <HowWeCount />
        </section>
      )}
    </article>
  )
}

/** The rules behind the lines above, for whoever wants to check them. */
function HowWeCount() {
  const [open, setOpen] = useState(false)
  return (
    <div className="mt-2 text-xs text-muted-foreground">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        className="underline decoration-dotted underline-offset-2"
      >
        {open ? "Dölj hur vi räknar" : "Hur räknar vi?"}
      </button>
      {open && (
        <ul className="mt-1 animate-in list-disc pl-4 duration-200 fade-in-0">
          <li>
            Ett partis linje är det som flest av dess närvarande ledamöter
            röstade.
          </li>
          <li>
            Ett parti avgjorde om utfallet hade blivit det motsatta när dess ja-
            och nej-röster byttes. Nedlagda röster avgjorde om de, lagda på den
            förlorande sidan, hade gett den sidan fler röster.
          </li>
          <li>
            Ovanliga konstellationer jämförs med alla omstridda voteringar i
            samma utskott sedan riksmötet 2022/23. En votering är omstridd när
            partierna inte alla röstade likadant.
          </li>
          <li>Vi visar högst två rader, och bara när de stämmer.</li>
        </ul>
      )}
    </div>
  )
}

/** The main vote as one bar: Ja, Nej and Avstår side by side, with the margin. */
function Result({ point, others }: { point: CasePoint; others: number }) {
  const t = point.totals
  const choices = (["Ja", "Nej", "Avstår"] as const).filter(
    (k) => (t[k] ?? 0) > 0
  )
  const present = choices.reduce((n, k) => n + (t[k] ?? 0), 0)
  const won =
    point.winner === "utskottet"
      ? "Utskottets förslag vann"
      : point.winner
        ? `Reservation ${point.against?.nr ?? ""} vann`.trim()
        : null
  return (
    <section className="mt-3 border-t pt-3">
      <p className="flex items-baseline gap-2 text-sm">
        <span className="min-w-0 flex-1">
          <span className="text-muted-foreground">
            <Term word="punkt">Punkt</Term> {point.punkt} ·{" "}
          </span>
          {won ?? point.title}
        </span>
        <b className="tabular-nums">
          {formatNumber(t.Ja ?? 0)}–{formatNumber(t.Nej ?? 0)}
        </b>
      </p>
      <div
        className="mt-1.5 flex h-2 gap-0.5 overflow-hidden rounded-full"
        role="img"
        aria-label={choices.map((k) => `${k} ${t[k]}`).join(", ")}
      >
        {choices.map((k) => (
          <span
            key={k}
            className="h-full"
            style={{
              width: `${((t[k] ?? 0) / present) * 100}%`,
              backgroundColor: voteColor(k),
            }}
          />
        ))}
      </div>
      <p className="mt-1 text-xs text-muted-foreground">
        {point.margin &&
          (point.margin.margin === 0
            ? "Lika många ja som nej"
            : `${formatNumber(point.margin.margin)} ${point.margin.margin === 1 ? "rösts" : "rösters"} marginal`)}
        {(t.Avstår ?? 0) > 0 && ` · ${formatNumber(t.Avstår!)} avstod`}
        {` · ${formatNumber(t.Frånvarande ?? 0)} frånvarande`}
        {others > 0 && ` · ${others} omröstningar till nedan`}
      </p>
    </section>
  )
}

/**
 * What the chamber chose between on the main point: the committee's proposal
 * and each reservation, every one with its parties and its own words.
 */
export function Alternatives({ c }: { c: Case }) {
  const main = mainPoint(c)
  if (!main) return null
  const reservations = c.report.reservations.filter(
    (r) => r.punkt === main.punkt
  )
  if (!reservations.length) return null
  const forCommittee = main.byParty
    .filter((p) => p.party !== "-" && partyLine(p) === "Ja")
    .map((p) => p.party)

  return (
    <section aria-labelledby="alternativen">
      <Divider>
        <span id="alternativen">
          Alternativen · <Term word="punkt">punkt</Term> {main.punkt}
        </span>
      </Divider>
      <Bubble
        c={c}
        title="Utskottets förslag"
        parties={forCommittee}
        footer={c.committee}
      >
        {excerpt(main.proposal, 220)}
      </Bubble>
      {reservations.map((r) => (
        <Bubble
          key={r.nr}
          c={c}
          title={`Reservation ${r.nr}`}
          parties={r.parties}
          footer="Ur reservationens ställningstagande"
        >
          {r.quote ? `”${r.quote}”` : "Reservationens text kunde inte läsas."}
        </Bubble>
      ))}
      <Note>
        <Term word="reservation">Reservationerna</Term> är partiernas egna
        förslag. Citaten är deras egna ord.
      </Note>
    </section>
  )
}

function Bubble({
  c,
  title,
  parties,
  footer,
  children,
}: {
  c: Case
  title: string
  parties: string[]
  footer: string
  children: React.ReactNode
}) {
  return (
    <article className="mt-1.5 max-w-[min(88%,36rem)] rounded-2xl bg-bubble-them px-3 py-2 shadow-[0_1px_0.5px_rgb(0_0_0/0.08)]">
      <p className="flex items-center gap-2 text-xs font-semibold">
        {parties.length > 0 && <PartyLinks c={c} parties={parties} />}
        {title}
        {parties.length > 0 && (
          <span className="font-normal text-muted-foreground">
            {parties.join(", ")}
          </span>
        )}
      </p>
      <p className="mt-1 text-[15px] leading-snug">{children}</p>
      <p className="mt-0.5 text-right text-[11px] text-muted-foreground">
        {footer}
      </p>
    </article>
  )
}

/**
 * The parties behind an alternative, each opening how it votes in this
 * committee: the question a line-up raises, answered where it is raised.
 */
function PartyLinks({ c, parties }: { c: Case; parties: string[] }) {
  return (
    <span className="inline-flex -space-x-1.5">
      {parties.map((p) => (
        <Link
          key={p}
          to="/v1/parti/$parti"
          params={{ parti: p }}
          search={{ utskott: utskottOf(c.bet) ?? undefined, fran: c.id }}
          aria-label={`Så röstar ${p} i ${c.committee.toLowerCase()}`}
          className="press rounded-full"
        >
          <PartyFaces parties={[p]} />
        </Link>
      ))}
    </span>
  )
}

/** Share the ärende: the system sheet where there is one, else copy the link. */
export function ShareButton({ title }: { title: string }) {
  const [copied, setCopied] = useState(false)
  const share = async () => {
    const url = location.href
    if (navigator.share) await navigator.share({ title, url }).catch(() => {})
    else {
      await navigator.clipboard.writeText(url)
      setCopied(true)
    }
  }
  return (
    <button
      type="button"
      onClick={share}
      className="press mx-auto mt-4 flex min-h-11 items-center gap-2 rounded-full bg-card px-4 text-sm font-medium text-primary shadow-[0_1px_0.5px_rgb(0_0_0/0.08)]"
    >
      <Share2Icon className="size-4" aria-hidden />
      {copied ? "Länken är kopierad" : "Dela ärendet"}
    </button>
  )
}
