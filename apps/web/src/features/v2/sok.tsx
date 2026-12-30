/**
 * Sök: Hem's cards and rows, for what the reader asked for. Nothing is
 * picked for them here, so no card says why it is shown; what there is on
 * the words comes sorted by where it stands.
 */
import { useEffect, useState, type ReactNode } from "react"
import { useQuery } from "@tanstack/react-query"
import { SearchIcon, XIcon } from "lucide-react"
import {
  burst,
  FoundDecision,
  isAbout,
  searchPicks,
  searchWords,
  V1Search,
  type Question,
} from "@workspace/shared"

import { Fold, OpenItem, Section } from "@/components/system"
import { formatShortDate, personName } from "@/lib/riksdag"

import { DateRow, LawCard, MotionCard, QuestionsCard, VoteCard } from "./cards"
import { get, today } from "./data"
import type { Nav, Screen } from "./screens"

const atRiksdagen = (id: string) =>
  `https://www.riksdagen.se/sv/dokument-och-lagar/dokument/_${id}/`

/** Rows with a heading, the first few shown and the rest a tap away. */
function Rows<T>({
  title,
  items,
  shown,
  row,
}: {
  title: string
  items: T[]
  /** How many before "Visa alla"; 0: only the way in. */
  shown: number
  row: (item: T) => ReactNode
}) {
  const [all, setAll] = useState(false)
  if (!items.length) return null
  // A way in to a single row more would take the row's own place.
  const few = items.length <= shown + 1
  return (
    <Section title={title} note={String(items.length)}>
      {(all || few ? items : items.slice(0, shown)).map(row)}
      {!few && (
        <Fold
          label={all ? "Visa färre" : `Visa alla ${items.length}`}
          open={all}
          onToggle={() => setAll(!all)}
        />
      )}
    </Section>
  )
}

const decisionOf = (d: FoundDecision): Screen =>
  d.punkt
    ? { kind: "omrostning", id: d.id, punkt: d.punkt }
    : { kind: "arende", id: d.id }

/** "med anledning av prop. …" is written without a capital. */
const capital = (s: string) => s.replace(/^\p{Ll}/u, (c) => c.toUpperCase())

const short = (iso: string) => formatShortDate(iso).replace(/\.$/, "")

function Found({
  q,
  r,
  nav,
  columns,
}: {
  q: string
  r: V1Search
  nav: Nav
  columns: boolean
}) {
  const now = today()
  const { law, motion, vote } = searchPicks(r.cases, q)
  const titled = r.questions.filter((x) => isAbout(q, x.title))
  const hot = burst(titled, now)
  const on = (c: { decided: string | null }) =>
    c.decided ? `, ${short(c.decided)} ${c.decided.slice(0, 4)}` : ""

  // Ahead: decisions with a day, and the days ministers are to answer.
  const answers = titled.filter((x) => !x.answered && x.due && x.due >= now)
  const coming = [
    ...r.ahead.map((a) => ({
      key: a.id,
      date: a.date,
      row: (
        <DateRow
          key={a.id}
          date={a.date}
          title={a.title}
          note={
            a.kind === "prop"
              ? "Proposition, dag för beslut är inte satt"
              : a.date
                ? "Riksdagen beslutar"
                : "Utskottet arbetar, dag för beslut är inte satt"
          }
          to={{ kind: "arende", id: a.id }}
          nav={nav}
        />
      ),
    })),
    ...answers.map((x) => ({
      key: x.id,
      date: x.due,
      row: (
        <DateRow
          key={x.id}
          date={x.due}
          title={x.title}
          note={`${personName(x.to)} svarar ${x.from}`}
          href={atRiksdagen(x.id)}
          nav={nav}
        />
      ),
    })),
  ].sort((a, b) => (a.date ?? "9").localeCompare(b.date ?? "9"))

  const waiting = r.motions.filter((m) => !m.report)
  const handled = r.motions.filter((m) => m.report)
  const questions = [
    ...titled,
    ...r.questions.filter((x) => !titled.includes(x)),
  ]
  const nothing =
    !r.decided.length &&
    !coming.length &&
    !r.motions.length &&
    !questions.length
  if (nothing)
    return (
      <Section title="Inga träffar">
        <p className="mt-2 text-callout">
          Riksdagen har inget om ”{q}” sedan hösten 2022. Prova ett kortare ord
          eller en annan stavning.
        </p>
      </Section>
    )

  const cards = (
    <>
      {hot && (
        <QuestionsCard
          kind={`Frågor, ${short(hot.from)} till ${short(hot.to)}`}
          topic={q}
          b={hot}
          nav={nav}
        />
      )}
      {law && <LawCard kind={`Proposition${on(law)}`} c={law} nav={nav} />}
      {motion && (
        <MotionCard kind={`Motion${on(motion.c)}`} picked={motion} nav={nav} />
      )}
      {vote && (
        <VoteCard kind={`Omröstning${on(vote.c)}`} picked={vote} nav={nav} />
      )}
    </>
  )
  const rows = (
    <>
      <Rows
        title="Beslut"
        items={r.decided}
        shown={5}
        row={(d) => (
          <DateRow
            key={`${d.id} ${d.punkt}`}
            date={d.done}
            title={d.title}
            note={d.line}
            to={decisionOf(d)}
            nav={nav}
          />
        )}
      />
      <Rows title="Kommande" items={coming} shown={4} row={(x) => x.row} />
      <Rows
        title="Motioner som väntar på beslut"
        items={waiting}
        shown={4}
        row={(m) => (
          <DateRow
            key={m.id}
            date={m.date}
            title={capital(m.title)}
            note={m.by}
            href={atRiksdagen(m.id)}
            nav={nav}
          />
        )}
      />
      <Rows
        title="Avgjorda motioner"
        items={handled}
        shown={0}
        row={(m) => (
          <DateRow
            key={m.id}
            date={m.date}
            title={capital(m.title)}
            note={m.by}
            to={{ kind: "arende", id: m.report! }}
            nav={nav}
          />
        )}
      />
      <Rows
        title="Frågor till ministrar"
        items={questions}
        shown={0}
        row={(x: Question) => (
          <DateRow
            key={x.id}
            date={x.date}
            title={x.title}
            note={`${x.from} till ${personName(x.to)}${x.answered ? `, svar ${short(x.answered)}` : ""}`}
            href={atRiksdagen(x.id)}
            nav={nav}
          />
        )}
      />
    </>
  )
  const source = (
    <p className="mx-5 mt-4 text-caption text-muted-foreground">
      Källa: Riksdagens öppna data sedan hösten 2022. Foto: Sveriges riksdag.
    </p>
  )
  const pictured = hot || law || motion || vote
  return columns && pictured ? (
    <div className="grid grid-cols-2 items-start gap-x-3">
      <div className="min-w-0">{cards}</div>
      <div className="min-w-0">
        {rows}
        {source}
      </div>
    </div>
  ) : (
    <>
      {cards}
      {rows}
      {source}
    </>
  )
}

const SUGGESTIONS = ["abort", "kärnkraft", "a-kassa", "vargjakt", "AI"]

/** Before a word is typed: somewhere to start, and votes that nearly tipped. */
function Start({ onPick, nav }: { onPick: (q: string) => void; nav: Nav }) {
  const closest = useQuery({
    queryKey: ["flow", "closest"],
    queryFn: () => get("/v1/closest", (x) => FoundDecision.array().parse(x)),
    staleTime: Infinity,
  }).data
  return (
    <>
      <div className="mx-5 my-4 flex flex-wrap gap-2 text-subhead">
        {SUGGESTIONS.map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => onPick(t)}
            className="min-h-11 rounded-full bg-card px-4 transition-colors hover:bg-border"
          >
            {t}
          </button>
        ))}
      </div>
      {closest && closest.length > 0 && (
        <Section title="Avgjordes av fem röster eller färre">
          {closest.map((d) => (
            <DateRow
              key={d.id}
              date={d.done}
              title={d.title}
              note={d.line}
              to={decisionOf(d)}
              nav={nav}
            />
          ))}
        </Section>
      )}
      <Section title="Hellre fråga med egna ord?">
        <OpenItem
          href="/ai"
          onOpen={() => nav.push({ kind: "ai" })}
          action="Så kopplar du din AI-app"
        >
          <p className="text-subhead">
            Claude eller ChatGPT kan söka här åt dig.
          </p>
        </OpenItem>
      </Section>
    </>
  )
}

export function Sok({
  q0,
  nav,
  columns = false,
}: {
  q0: string
  nav: Nav
  columns?: boolean
}) {
  const [q, setQ] = useState(q0)
  const [term, setTerm] = useState(q0.trim())
  useEffect(() => {
    const t = setTimeout(() => setTerm(q.trim()), 250)
    return () => clearTimeout(t)
  }, [q])
  // The term in the address: back from a hit, or a shared link, searches again.
  useEffect(() => {
    if (term !== q0.trim()) (nav.replace ?? nav.push)({ kind: "sok", q: term })
  }, [term, q0, nav])
  const asked = searchWords(term).length > 0
  const found = useQuery({
    queryKey: ["flow", "search", term],
    queryFn: async () => ({
      q: term,
      r: await get(`/v1/search?q=${encodeURIComponent(term)}`, (x) =>
        V1Search.parse(x)
      ),
    }),
    enabled: asked,
    placeholderData: (prev) => prev,
  })
  return (
    <div className="pb-4">
      <h1 className="sr-only">Sök bland riksdagens beslut</h1>
      <div className="bg-card px-5 py-3">
        <label className="flex items-center gap-2 border-b-2 border-foreground">
          <SearchIcon className="size-5 shrink-0" />
          <span className="sr-only">Sök</span>
          <input
            autoFocus={!q0}
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="abort, kärnkraft, vargjakt …"
            className="min-h-11 w-full bg-transparent text-reading outline-none placeholder:text-muted-foreground [&::-webkit-search-cancel-button]:hidden"
          />
          {q && (
            <button
              type="button"
              aria-label="Rensa"
              onClick={() => setQ("")}
              className="-mr-3 grid size-11 shrink-0 place-items-center"
            >
              <XIcon className="size-5" />
            </button>
          )}
        </label>
      </div>
      {!asked ? (
        <Start onPick={setQ} nav={nav} />
      ) : found.isError ? (
        <p className="p-5 text-subhead text-vote-nej">{found.error.message}</p>
      ) : !found.data ? (
        <p className="p-5 text-subhead text-muted-foreground">Söker …</p>
      ) : (
        <div
          key={found.data.q}
          className={found.isPlaceholderData ? "opacity-50" : undefined}
        >
          <Found
            q={found.data.q}
            r={found.data.r}
            nav={nav}
            columns={columns}
          />
        </div>
      )}
    </div>
  )
}
