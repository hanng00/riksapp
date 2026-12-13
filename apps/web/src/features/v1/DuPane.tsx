import { useState, type ReactNode } from "react"
import { useQuery } from "@tanstack/react-query"
import { Link } from "@tanstack/react-router"
import { ChevronDownIcon } from "lucide-react"
import {
  youAndParties,
  type PollAnswer,
  type V1Constituency,
  type YouAndParty,
} from "@workspace/shared"

import { Face } from "@/components/Face"
import { ListSkeleton } from "@/components/ListSkeleton"
import { ErrorState } from "@/components/States"
import {
  formatDate,
  formatNumber,
  formatShortDate,
  party,
  PARTY_ORDER,
} from "@/lib/riksdag"
import { queries } from "@/lib/queries"

const VALKRETS_KEY = "riksapp:v1:valkrets"
const POLL_KEY = /^riksapp:poll:([^:]+):(\d+)$/
const verb: Record<string, string> = { Ja: "ja", Nej: "nej", Avstår: "avstod" }

/** Every poll answer kept on this device, from the ärende polls. */
function storedAnswers(): PollAnswer[] {
  const out: PollAnswer[] = []
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i) ?? ""
    const m = key.match(POLL_KEY)
    const answer = localStorage.getItem(key)
    if (m && (answer === "Ja" || answer === "Nej" || answer === "Avstår"))
      out.push({ dokId: m[1]!, punkt: m[2]!, answer })
  }
  return out.sort((a, b) =>
    `${a.dokId}${a.punkt}`.localeCompare(`${b.dokId}${b.punkt}`)
  )
}

/**
 * Du: the members who sit for your constituency and where they broke with
 * their party, and how your poll answers compare with each party's line.
 * Everything you choose stays on this device.
 */
export function DuPane() {
  return (
    <div className="pb-8">
      <Section title="Dina ledamöter">
        <YourMembers />
      </Section>
      <Section title="Du och partierna">
        <YouAndTheParties />
      </Section>
      <Section title="Följer">
        <p className="px-4 text-subhead text-muted-foreground">
          Snart: följ ett ärende och få veta när det debatteras och röstas.
        </p>
      </Section>
    </div>
  )
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section aria-label={title} className="mt-2">
      <h2 className="px-4 pt-3 pb-1.5 text-caption font-semibold tracking-wide text-muted-foreground uppercase">
        {title}
      </h2>
      {children}
    </section>
  )
}

function YourMembers() {
  const [valkrets, setValkrets] = useState<string | null>(() =>
    localStorage.getItem(VALKRETS_KEY)
  )
  const choose = (v: string | null) => {
    if (v) localStorage.setItem(VALKRETS_KEY, v)
    else localStorage.removeItem(VALKRETS_KEY)
    setValkrets(v)
  }
  if (!valkrets) return <PickConstituency onPick={choose} />
  return <Constituency valkrets={valkrets} onChange={() => choose(null)} />
}

function PickConstituency({ onPick }: { onPick: (v: string) => void }) {
  const list = useQuery(queries.v1Valkretsar())
  return (
    <div className="mx-3 rounded-2xl bg-card p-3.5 shadow-card">
      <p className="text-subhead">
        Välj din valkrets en gång, så visar vi ledamöterna som sitter för den.
      </p>
      <label className="mt-2 block">
        <span className="sr-only">Valkrets</span>
        <select
          defaultValue=""
          disabled={!list.data}
          onChange={(e) => e.target.value && onPick(e.target.value)}
          className="h-11 w-full rounded-xl border bg-background px-3 text-subhead"
        >
          <option value="" disabled>
            {list.isPending ? "Hämtar valkretsar…" : "Välj valkrets"}
          </option>
          {list.data?.map((v) => (
            <option key={v} value={v}>
              {v}
            </option>
          ))}
        </select>
      </label>
      <p className="mt-1.5 text-caption text-muted-foreground">
        Sparas bara på den här enheten.
      </p>
    </div>
  )
}

function Constituency({
  valkrets,
  onChange,
}: {
  valkrets: string
  onChange: () => void
}) {
  const q = useQuery(queries.v1Valkrets(valkrets))
  return (
    <>
      <p className="flex items-baseline justify-between px-4 pb-1 text-subhead font-semibold">
        {valkrets}
        <button
          type="button"
          onClick={onChange}
          className="text-subhead font-normal text-primary"
        >
          Byt valkrets
        </button>
      </p>
      {q.isPending ? (
        <ListSkeleton rows={4} />
      ) : q.isError ? (
        <ErrorState error={q.error} onRetry={() => q.refetch()} />
      ) : (
        <>
          <ul>
            {q.data.members.map((m) => (
              <Member key={m.id} m={m} />
            ))}
          </ul>
          <p className="px-4 pt-1.5 text-caption text-muted-foreground">
            Ledamöterna som röstade för {valkrets} i de senaste omröstningarna.
            Räknat senaste året, sedan {formatDate(q.data.since)}. Partiets
            linje är det som flest av dess närvarande ledamöter röstade.
          </p>
        </>
      )}
    </>
  )
}

function Member({ m }: { m: V1Constituency["members"][number] }) {
  const n = m.breaks.length
  const summary =
    n === 0
      ? `Röstade som partiet i alla ${formatNumber(m.present)} omröstningar hen var med i`
      : `Röstade annorlunda än partiet ${n} ${n === 1 ? "gång" : "gånger"} av ${formatNumber(m.present)}`
  const row = (
    <>
      <Face
        name={m.name}
        partyCode={m.party}
        className="size-10 shrink-0 text-caption"
      />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-subhead font-semibold">
          {m.name}{" "}
          <span className="font-normal text-muted-foreground">({m.party})</span>
        </span>
        <span className="block text-subhead text-muted-foreground">
          {summary}
        </span>
      </span>
    </>
  )
  if (n === 0)
    return <li className="flex items-center gap-3 px-4 py-2">{row}</li>
  return (
    <li>
      <details className="group">
        <summary className="press flex cursor-pointer list-none items-center gap-3 px-4 py-2 hover:bg-muted [&::-webkit-details-marker]:hidden">
          {row}
          <ChevronDownIcon className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" />
        </summary>
        <ul className="pr-4 pb-2 pl-[68px]">
          {m.breaks.map((b) => (
            <li key={b.dokId + b.punkt}>
              <Link
                to="/v1/arende/$dokId"
                params={{ dokId: b.dokId }}
                hash={`punkt-${b.punkt}`}
                className="press -mx-1 flex items-baseline gap-2 rounded-lg px-1 py-1.5 hover:bg-muted"
              >
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-subhead">
                    {b.title ?? b.dokId}
                  </span>
                  <span className="block text-caption text-muted-foreground">
                    Punkt {b.punkt} · röstade {verb[b.vote] ?? b.vote}, partiet{" "}
                    {verb[b.line] ?? b.line}
                  </span>
                </span>
                {b.date && (
                  <time
                    dateTime={b.date}
                    className="shrink-0 text-caption text-muted-foreground"
                  >
                    {formatShortDate(b.date)}
                  </time>
                )}
              </Link>
            </li>
          ))}
        </ul>
      </details>
    </li>
  )
}

const ENOUGH = 3

function YouAndTheParties() {
  const [answers] = useState(storedAnswers)
  const points = answers.map((a) => `${a.dokId}:${a.punkt}`)
  const lines = useQuery({
    ...queries.v1Lines(points),
    enabled: answers.length >= ENOUGH,
  })

  if (answers.length < ENOUGH)
    return (
      <div className="mx-3 rounded-2xl bg-card p-3.5 shadow-card">
        <p className="text-subhead">
          För tidigt att säga. Du har svarat på {answers.length} av minst{" "}
          {ENOUGH} omröstningar.
        </p>
        <p className="mt-1 text-subhead text-muted-foreground">
          Svara på ”Vilket alternativ håller du med?” i ett ärende, så visar vi
          här hur ofta du valde samma som varje parti.
        </p>
        <Link to="/v1" className="mt-2 inline-block text-subhead text-primary">
          Till veckans ärenden
        </Link>
      </div>
    )
  if (lines.isPending) return <ListSkeleton rows={4} />
  if (lines.isError)
    return <ErrorState error={lines.error} onRetry={() => lines.refetch()} />

  const rows = youAndParties(answers, lines.data).sort(
    (a, b) => PARTY_ORDER.indexOf(a.party) - PARTY_ORDER.indexOf(b.party)
  )
  const counted = lines.data.length
  return (
    <>
      <ul className="flex flex-col gap-1.5 px-3">
        {rows.map((r) => (
          <PartyRow key={r.party} r={r} />
        ))}
      </ul>
      <p className="px-4 pt-2 text-caption text-muted-foreground">
        Räknat på {counted} av dina {answers.length} svar: de omröstningar som
        har hållits. Partierna står i riksdagens ordning, inte efter hur lika
        dig de är. Dina svar finns bara på den här enheten; för att räkna hämtar
        vi partiernas linjer i just de omröstningarna.
      </p>
    </>
  )
}

function PartyRow({ r }: { r: YouAndParty }) {
  return (
    <li>
      <details className="group rounded-2xl bg-card shadow-card">
        <summary className="flex cursor-pointer list-none items-center gap-3 p-3 [&::-webkit-details-marker]:hidden">
          <span
            className="grid size-9 shrink-0 place-items-center rounded-full text-caption font-bold text-white"
            style={{ backgroundColor: party(r.party).color }}
          >
            {r.party}
          </span>
          <span className="min-w-0 flex-1 text-subhead">
            Samma som du i {r.same} av {r.votes.length}
          </span>
          <ChevronDownIcon className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" />
        </summary>
        <ul className="border-t px-3 pt-1 pb-2">
          {r.votes.map((v) => (
            <li key={v.dokId + v.punkt}>
              <Link
                to="/v1/arende/$dokId"
                params={{ dokId: v.dokId }}
                hash={`punkt-${v.punkt}`}
                className="press -mx-1 block rounded-lg px-1 py-1.5 hover:bg-muted"
              >
                <span className="block truncate text-subhead">
                  {v.title ?? v.dokId}
                </span>
                <span className="block text-caption text-muted-foreground">
                  Punkt {v.punkt} · du {verb[v.you] ?? v.you}, {r.party}{" "}
                  {verb[v.party] ?? v.party}
                  {v.same ? " · samma" : ""}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </details>
    </li>
  )
}
