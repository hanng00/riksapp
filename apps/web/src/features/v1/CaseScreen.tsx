import { useEffect, useState } from "react"
import { useQuery } from "@tanstack/react-query"
import { Link, useParams } from "@tanstack/react-router"
import {
  ChevronLeftIcon,
  FileTextIcon,
  GavelIcon,
  LockIcon,
} from "lucide-react"
import type { Case, Message } from "@workspace/shared"
import { Skeleton } from "@workspace/ui/components/skeleton"

import { MessageBubble } from "@/components/MessageBubble"
import { useV1Section, V1TabBar } from "@/features/v1/V1Layout"

/** Back goes to the list the ärende was opened from. */
const BACK = {
  hem: { to: "/v1", label: "Hem" },
  sok: { to: "/v1/sok", label: "Sök" },
  du: { to: "/v1/du", label: "Du" },
} as const
import {
  Alternatives,
  ShareButton,
  StateCard,
} from "@/features/v1/CaseOverview"
import { PartyFaces } from "@/components/PartyFaces"
import { PollCard } from "@/features/v1/PollCard"
import { Divider, Note } from "@/components/ChatLines"
import { ErrorState } from "@/components/States"
import { Term } from "@/components/Term"
import { queries } from "@/lib/queries"
import { formatDate, formatShortDate, party, reportUrl } from "@/lib/riksdag"

/** Polls shown open; further points open on tap, so a 40-point budget stays readable. */
const OPEN_POLLS = 3

/**
 * An ärende as one group chat: the government proposes, parties answer with
 * motions, the committee weighs in, the chamber debates and votes.
 */
/**
 * v1 of the ärende, beside the current one: where it stands first, then
 * why, the alternatives, the polls, and the whole story one tap down.
 */
export function V1CaseScreen() {
  const { dokId } = useParams({ from: "/v1/arende/$dokId" })
  const section = useV1Section()
  const c = useQuery(queries.case(dokId))
  // A shared link to one vote ("…/arende/HE01SoU3#punkt-2") lands on it.
  const loaded = c.isSuccess
  useEffect(() => {
    if (!loaded || !location.hash.startsWith("#punkt-")) return
    // After the router has restored scroll for the new page, not before.
    const t = setTimeout(
      () =>
        document
          .getElementById(decodeURIComponent(location.hash.slice(1)))
          ?.scrollIntoView({ block: "start" }),
      150
    )
    return () => clearTimeout(t)
  }, [loaded, dokId])

  return (
    <>
      <header className="z-10 flex min-h-[60px] items-center gap-2.5 border-b bg-card py-1.5 pr-3 pl-1 md:px-4">
        <Link
          to={BACK[section].to}
          className="flex min-h-11 shrink-0 items-center pr-1 text-body link md:hidden"
        >
          <ChevronLeftIcon className="size-7" />
          <span className="-ml-1">{BACK[section].label}</span>
        </Link>
        <span className="grid size-10 shrink-0 place-items-center rounded-full bg-riksdag text-white">
          <GavelIcon className="size-5" />
        </span>
        {c.data ? (
          <div className="min-w-0">
            <h1
              className="truncate text-subhead font-semibold"
              title={c.data.title}
            >
              {c.data.headline ?? c.data.title}
            </h1>
            <p className="truncate text-caption text-muted-foreground">
              Ärende {c.data.bet} · {c.data.committee}
            </p>
          </div>
        ) : (
          <Skeleton className="h-9 flex-1" />
        )}
      </header>

      <div className="flex min-h-0 flex-1">
        <div key={dokId} className="flex-1 overflow-y-auto">
          <div className="mx-auto max-w-3xl px-3 pt-1 pb-7 md:px-8">
            {c.isPending ? (
              <CaseSkeleton />
            ) : c.isError ? (
              <ErrorState error={c.error} onRetry={() => c.refetch()} />
            ) : (
              <CaseChat c={c.data} />
            )}
          </div>
        </div>
        {c.data && <CaseAside c={c.data} />}
      </div>

      {/* On a phone the list is hidden: keep the app's places in reach. */}
      <div className="bg-card md:hidden">
        <V1TabBar />
      </div>
      <footer className="hidden items-center justify-center gap-2 border-t bg-card px-3 py-3 text-subhead text-muted-foreground md:flex">
        <LockIcon className="size-4" aria-hidden /> Bara ledamöter kan skriva i
        kammaren
      </footer>
    </>
  )
}

function CaseChat({ c }: { c: Case }) {
  const voted = c.points.filter((p) => p.voted)

  return (
    <>
      <StateCard c={c} />
      <Alternatives c={c} />

      {c.points.length > 0 && (
        <section id="votes" className="scroll-mt-4">
          <Divider>
            {c.decided ? "Vad tycker du? · omröstningarna" : "Förslagen"}
          </Divider>
          {!c.decided && (
            <Note>Kammaren har inte röstat än. Så här ser förslaget ut.</Note>
          )}
          {c.points.map((p) =>
            !p.voted ? (
              c.decided && (
                <p
                  key={p.punkt}
                  className="mt-2 rounded-xl bg-card px-3.5 py-2.5 text-subhead"
                >
                  <b className="font-semibold">
                    Punkt {p.punkt} · {p.title}
                  </b>
                  <br />
                  <span className="text-muted-foreground">
                    Beslutades utan omröstning (
                    <Term word="acklamation">acklamation</Term>)
                  </span>
                </p>
              )
            ) : !c.decided ? null : voted.indexOf(p) < OPEN_POLLS ? (
              <div
                key={p.punkt}
                id={`punkt-${p.punkt}`}
                className="scroll-mt-4"
              >
                <PollCard caseId={c.id} point={p} of={c.points.length} />
              </div>
            ) : (
              <ClosedPoll key={p.punkt} c={c} punkt={p.punkt} />
            )
          )}
        </section>
      )}

      <ShareButton title={c.headline ?? c.title} />

      <History c={c} />
    </>
  )
}

/**
 * The whole story, as it happened: proposition, motions, committee, debate.
 * It is the proof behind the overview, so it waits one tap down.
 */
function History({ c }: { c: Case }) {
  const [open, setOpen] = useState(false)
  const prop = c.propositions[0]
  const motionDates = c.motions
    .map((m) => m.date)
    .filter((d) => d !== null)
    .sort()
  const parts = [
    prop && "propositionen",
    c.motionCount > 0 &&
      `${c.motionCount} ${c.motionCount === 1 ? "motion" : "motioner"}`,
    "utskottet",
    c.debate && "debatten",
  ].filter(Boolean)

  if (!open)
    return (
      <section className="mt-6">
        <Divider>Hela historien</Divider>
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="press mx-auto flex min-h-11 flex-col items-center rounded-2xl bg-card px-5 py-2 text-subhead shadow-card"
        >
          <span className="font-semibold text-primary">
            Visa hela historien
          </span>
          <span className="text-caption text-muted-foreground">
            {parts.join(", ").replace(/, ([^,]*)$/, " och $1")}
          </span>
        </button>
      </section>
    )

  return (
    <section className="mt-6">
      <Divider>Hela historien</Divider>
      {prop && (
        <>
          <Divider>{formatDate(prop.date)}</Divider>
          <article className="max-w-[min(88%,36rem)] overflow-hidden rounded-2xl bg-card shadow-card">
            <header className="flex items-center gap-2.5 px-3.5 py-2.5">
              <span className="grid size-9 place-items-center rounded-full bg-government text-white">
                <FileTextIcon className="size-4" />
              </span>
              <span className="leading-tight">
                <b className="block font-semibold">Regeringen</b>
                <span className="text-caption text-muted-foreground">
                  {prop.ministers.map((m) => m.name).join(" och ")}
                </span>
              </span>
            </header>
            <div className="bg-paper px-3.5 py-2.5">
              <p className="text-caption2 font-semibold tracking-wide text-paper-ink uppercase">
                <Term word="proposition">Proposition</Term> {prop.nr}
              </p>
              <p className="text-headline">{prop.title}</p>
            </div>
            <ul className="flex flex-col gap-1 px-3.5 py-2.5 text-subhead">
              {prop.proposals.slice(0, 3).map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
            <p className="px-3.5 pb-2 text-right text-caption2 text-muted-foreground">
              {formatShortDate(prop.date)}
            </p>
          </article>
        </>
      )}

      {c.motions.length > 0 && (
        <>
          <Divider>
            {motionDates[0] && formatShortDate(motionDates[0])}
            {motionDates.length > 1 &&
              ` – ${formatShortDate(motionDates.at(-1)!)}`}
            {" · "}
            {c.motionCount}{" "}
            <Term word="motion">
              {c.motionCount === 1 ? "motion" : "motioner"}
            </Term>
          </Divider>
          {c.motions.map((m) => (
            <article
              key={m.id}
              className="mt-1.5 max-w-[min(85%,34rem)] rounded-2xl bg-bubble-them px-3 py-2 shadow-card"
            >
              <p
                className="text-caption font-semibold"
                style={{ color: party(m.by.party).ink }}
              >
                {m.by.name} ({m.by.party})
              </p>
              {prop && (
                <p className="my-1 rounded-lg border-l-[3px] border-government bg-muted px-2 py-1 text-caption">
                  <b className="block font-semibold">Regeringen</b>
                  Proposition {prop.nr}
                </p>
              )}
              <p className="text-subhead">{m.text}</p>
              <p className="mt-0.5 text-right text-caption2 text-muted-foreground">
                Motion {m.nr}
                {m.date && ` · ${formatShortDate(m.date)}`}
              </p>
            </article>
          ))}
          <Note>
            Visar varje partis första motion.
            {c.motionCount > c.motions.length &&
              ` ${c.motionCount - c.motions.length} till från samma partier.`}
          </Note>
        </>
      )}

      <Divider>
        {formatDate(c.report.date)} · i <Term word="utskott">utskottet</Term>
      </Divider>
      <CommitteeCard c={c} />

      {c.debate && <Debate debate={c.debate} />}
    </section>
  )
}

function ClosedPoll({ c, punkt }: { c: Case; punkt: string }) {
  const [open, setOpen] = useState(false)
  const p = c.points.find((x) => x.punkt === punkt)!
  if (open) return <PollCard caseId={c.id} point={p} of={c.points.length} />
  const ja = p.totals.Ja ?? 0
  const nej = p.totals.Nej ?? 0
  return (
    <button
      id={`punkt-${p.punkt}`}
      type="button"
      onClick={() => setOpen(true)}
      className="mt-2 flex w-full scroll-mt-4 items-center gap-3 rounded-xl bg-card px-3.5 py-2.5 text-left text-subhead"
    >
      <span className="min-w-0 flex-1">
        <b className="block font-semibold">
          Punkt {p.punkt} · {p.title}
        </b>
        <span className="text-muted-foreground">
          {p.winner === "utskottet" ? "Utskottet vann" : "Reservationen vann"}
          {p.against &&
            ` mot res. ${p.against.nr} (${p.against.parties.join(", ")})`}
        </span>
      </span>
      <b className="tabular-nums">
        {ja}–{nej}
      </b>
    </button>
  )
}

function CommitteeCard({ c }: { c: Case }) {
  const [open, setOpen] = useState(false)
  const reservationParties = [
    ...new Set(c.report.reservations.flatMap((r) => r.parties)),
  ]
  const text = open ? c.report.text : c.report.text.slice(0, 1)
  return (
    <article className="mx-auto max-w-[92%] rounded-2xl bg-card px-4 py-3 text-subhead shadow-card">
      <p className="font-semibold">
        {c.committee} lämnade <Term word="betänkande">betänkande</Term> {c.bet}
      </p>
      {text.map((p) => (
        <p key={p} className="mt-1.5">
          {p}
        </p>
      ))}
      {c.report.text.length > 1 && (
        <button
          type="button"
          onClick={() => setOpen(!open)}
          className="mt-1 text-subhead link"
        >
          {open ? "Visa mindre" : "Läs mer"}
        </button>
      )}
      {c.report.reservations.length > 0 && (
        <p className="mt-2.5 flex items-center gap-2 border-t pt-2.5 text-subhead">
          <PartyFaces parties={reservationParties} />
          <span>
            {c.report.reservations.length}{" "}
            <Term word="reservation">
              {c.report.reservations.length === 1
                ? "reservation"
                : "reservationer"}
            </Term>
            : partier som vill något annat
          </span>
        </p>
      )}
    </article>
  )
}

function Debate({ debate }: { debate: NonNullable<Case["debate"]> }) {
  const [all, setAll] = useState(false)
  const shown = all
    ? debate.messages
    : debate.messages.filter((m) => debate.highlights.includes(m.nr))
  const byNr = new Map(debate.messages.map((m) => [m.nr, m]))
  return (
    <>
      <Divider>{formatDate(debate.date)} · debatt i kammaren</Divider>
      {shown.map((m: Message, i) => {
        const prev = shown[i - 1]
        const next = shown[i + 1]
        return (
          <MessageBubble
            key={m.nr}
            message={m}
            mine={false}
            first={!all || prev?.from !== m.from}
            last={!all || next?.from !== m.from}
            replyTo={
              all && m.replyTo !== null && m.replyTo !== prev?.nr
                ? byNr.get(m.replyTo)
                : undefined
            }
            onJumpTo={(nr) =>
              document
                .getElementById(`m-${nr}`)
                ?.scrollIntoView({ block: "center" })
            }
          />
        )
      })}
      <Note>
        {all ? (
          `Alla ${debate.messages.length} anföranden och repliker.`
        ) : (
          <>
            Visar varje partis första <Term word="anförande">anförande</Term>, i
            talarordning.{" "}
          </>
        )}{" "}
        <button type="button" onClick={() => setAll(!all)} className="link">
          {all
            ? "Visa bara partiernas första"
            : `Visa hela debatten (${debate.messages.length})`}
        </button>
      </Note>
    </>
  )
}

/** "Ärendets gång" beside the chat, on a wide screen. */
function CaseAside({ c }: { c: Case }) {
  const prop = c.propositions[0]
  return (
    <aside className="hidden w-72 shrink-0 overflow-y-auto border-l bg-card px-5 py-5 xl:block">
      <h2 className="text-subhead font-semibold">Ärendets gång</h2>
      <ol className="mt-3 flex flex-col gap-4 border-l-2 pl-4">
        {c.timeline.map((s) => (
          <li key={s.label} className="relative">
            <span className="absolute top-1.5 -left-[21px] size-2.5 rounded-full bg-primary" />
            <p className="text-caption text-muted-foreground">
              {formatShortDate(s.date)}
              {s.until &&
                s.until !== s.date &&
                ` – ${formatShortDate(s.until)}`}
            </p>
            <p className="text-subhead font-semibold">{s.label}</p>
            <p className="text-subhead text-muted-foreground">{s.detail}</p>
          </li>
        ))}
      </ol>
      <h2 className="mt-6 text-caption font-semibold tracking-wide text-muted-foreground uppercase">
        Dokument
      </h2>
      <ul className="mt-2 flex flex-col gap-2 text-subhead">
        {prop && (
          <li>
            <a
              className="link"
              target="_blank"
              rel="noreferrer"
              href={`https://www.riksdagen.se/sv/dokument-och-lagar/dokument/proposition/_${prop.id}/`}
            >
              Prop. {prop.nr}
            </a>
            <br />
            <span className="text-muted-foreground">Regeringens förslag</span>
          </li>
        )}
        <li>
          <a
            className="link"
            target="_blank"
            rel="noreferrer"
            href={reportUrl(c.id)}
          >
            Betänkande {c.rm}:{c.bet}
          </a>
          <br />
          <span className="text-muted-foreground">
            Utskottets förslag och {c.report.reservations.length} reservationer
          </span>
        </li>
      </ul>
    </aside>
  )
}

function CaseSkeleton() {
  return (
    <div aria-busy className="flex flex-col gap-3 pt-6">
      {["w-4/5", "w-3/5", "w-2/3", "w-3/4"].map((w, i) => (
        <Skeleton key={i} className={`h-20 rounded-[18px] ${w}`} />
      ))}
    </div>
  )
}
