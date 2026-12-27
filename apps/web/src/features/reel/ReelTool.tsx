/**
 * The reporter's reel tool, a prototype on one real vote. Not linked from
 * anywhere in the app, and it asks search engines to stay away.
 *
 * /reel/$id/$punkt          Utkastet: the finished draft, playing
 * /reel/$id/$punkt/anpassa  Gör den till din: hook, script, film, sender
 * /reel/$id/$punkt/filma    Filma: the camera, with the script on screen
 * /reel/$id/$punkt/kolla    Kolla: what every claim rests on, then export
 */
import { useEffect, useState, type ReactNode } from "react"
import { useQuery } from "@tanstack/react-query"
import { useRouter, useRouterState } from "@tanstack/react-router"
import {
  ArrowRightIcon,
  CheckIcon,
  CopyIcon,
  ListChecksIcon,
  PencilIcon,
  PlayIcon,
  VideoIcon,
} from "lucide-react"

import { Button } from "@workspace/ui/components/button"
import { Input } from "@workspace/ui/components/input"
import { cn } from "@workspace/ui/lib/utils"

import { NotFound } from "@/app/NotFound"
import {
  Fold,
  Go,
  LayerBar,
  LayerBody,
  LayerHeader,
  Section,
  Unfold,
} from "@/components/system"
import { caseQuery } from "@/features/v2/screens"

import { FilmScreen } from "./FilmScreen"
import { ReelFrame, type Film } from "./Frame"
import {
  claimsOf,
  COLORS,
  COMMENT,
  factsOf,
  FIRST_DRAFT,
  HOOKS,
  lengthOf,
  postText,
  REEL,
  REEL_PATH,
  scenesOf,
  SCRIPTS,
  secondsToSay,
  words,
  type Claim,
  type Draft,
  type Facts,
  type HookId,
  type Scene,
} from "./model"
import { ReelPlayer } from "./Player"

type Step = "utkast" | "anpassa" | "filma" | "kolla"
const hrefOf = (s: Step) => (s === "utkast" ? REEL_PATH : `${REEL_PATH}/${s}`)
const stepOf = (pathname: string): Step | null =>
  (["utkast", "anpassa", "filma", "kolla"] as const).find(
    (s) => hrefOf(s) === pathname.replace(/\/$/, "")
  ) ?? null

const NAME: Record<Step, string> = {
  utkast: "Utkastet",
  anpassa: "Gör den till din",
  filma: "Filma",
  kolla: "Kolla källorna",
}
const PARENT: Record<Step, Step | null> = {
  utkast: null,
  anpassa: "utkast",
  filma: "anpassa",
  kolla: "anpassa",
}

// The words survive a reload (a phone drops tabs, and allowing the camera
// can reload the page); the film does not. Gone when the tab is closed.
const KEY = "reel-draft"
function savedDraft(): Draft {
  try {
    const d = JSON.parse(sessionStorage.getItem(KEY) ?? "null") as Draft | null
    return d && d.hook in HOOKS ? { ...FIRST_DRAFT, ...d } : FIRST_DRAFT
  } catch {
    return FIRST_DRAFT
  }
}

export default function ReelTool() {
  const pathname = useRouterState({ select: (r) => r.location.pathname })
  const step = stepOf(pathname)
  useEffect(() => {
    document.title = "Reel om abortlagen, prototyp"
    const robots = document.createElement("meta")
    robots.name = "robots"
    robots.content = "noindex"
    document.head.append(robots)
    return () => robots.remove()
  }, [])
  return step ? <Tool step={step} /> : <NotFound />
}

function Tool({ step }: { step: Step }) {
  const router = useRouter()
  const found = useQuery(caseQuery(REEL.dokId))
  const [draft, setDraft] = useState(savedDraft)
  const [film, setFilm] = useState<Film | null>(null)
  const go = (s: Step) => router.history.push(hrefOf(s))
  const change = (part: Partial<Draft>) => setDraft((d) => ({ ...d, ...part }))
  useEffect(() => {
    try {
      sessionStorage.setItem(KEY, JSON.stringify(draft))
    } catch {
      // Storage is off: the draft lives as long as the page does.
    }
  }, [draft])

  const parent = PARENT[step]
  const facts = found.data && factsOf(found.data)
  const screen = { draft, change, film, go, scenes: scenesOf(film?.seconds) }
  return (
    <div className="mx-auto flex h-full w-full max-w-[560px] min-w-0 flex-col bg-background sm:border-x sm:border-hairline">
      <LayerBar
        origin="Reel, prototyp"
        back={parent ? NAME[parent] : undefined}
        onBack={() => parent && go(parent)}
        trail={parent ? [NAME[step]] : []}
        end={
          parent && (
            <span className="text-caption text-muted-foreground">
              {NAME[step]}
            </span>
          )
        }
      />
      <LayerBody key={step} direction={null} name="v2-layer">
        {found.isPending ? (
          <Note>Hämtar omröstningen …</Note>
        ) : found.isError ? (
          <Note>
            Omröstningen gick inte att hämta. Ladda om sidan för att försöka
            igen.
          </Note>
        ) : !facts ? (
          <Note>
            Riksdagens uppgifter om omröstningen har ändrats sedan utkastet
            skrevs, så det visas inte.
          </Note>
        ) : step === "utkast" ? (
          <DraftScreen {...screen} facts={facts} />
        ) : step === "anpassa" ? (
          <EditScreen {...screen} facts={facts} />
        ) : step === "filma" ? (
          <FilmScreen
            script={draft.script}
            onUse={(next) => {
              if (film) URL.revokeObjectURL(film.url)
              setFilm(next)
              go("anpassa")
            }}
          />
        ) : (
          <CheckScreen {...screen} facts={facts} />
        )}
      </LayerBody>
      {step !== "filma" && <StepBar step={step} go={go} />}
    </div>
  )
}

const Note = ({ children }: { children: ReactNode }) => (
  <p className="p-5 text-subhead">{children}</p>
)

interface ScreenProps {
  draft: Draft
  change: (part: Partial<Draft>) => void
  film: Film | null
  facts: Facts
  scenes: Scene[]
  go: (s: Step) => void
}

/** The three steps, in order and always reachable, like the app's tab bar. */
const STEPS = [
  { step: "utkast", label: "1. Se utkastet", Icon: PlayIcon },
  { step: "anpassa", label: "2. Gör den till din", Icon: PencilIcon },
  { step: "kolla", label: "3. Kolla källorna", Icon: ListChecksIcon },
] as const

function StepBar({ step, go }: { step: Step; go: (s: Step) => void }) {
  return (
    <nav
      aria-label="Stegen"
      className="flex shrink-0 border-t border-foreground bg-background pb-[env(safe-area-inset-bottom)]"
    >
      {STEPS.map(({ step: s, label, Icon }) => (
        <Go
          key={s}
          href={hrefOf(s)}
          aria-current={s === step ? "page" : undefined}
          onOpen={() => (s === step ? undefined : go(s))}
          className="group relative flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 text-caption text-muted-foreground aria-[current=page]:text-foreground"
        >
          <span
            aria-hidden
            className="absolute inset-x-6 top-0 h-0.5 scale-x-0 bg-foreground group-aria-[current=page]:scale-x-100"
          />
          <Icon className="size-5" />
          {label}
        </Go>
      ))}
    </nav>
  )
}

function Next({
  onClick,
  children,
}: {
  onClick: () => void
  children: ReactNode
}) {
  return (
    <Button className="h-12 w-full text-base" onClick={onClick}>
      {children} <ArrowRightIcon />
    </Button>
  )
}

/* ---------- 1. The draft ---------- */

function DraftScreen({ draft, film, facts, scenes, go }: ScreenProps) {
  return (
    <div className="px-5 pt-4 pb-6">
      <h1 className="font-heading text-title2 font-semibold text-balance">
        Ditt utkast om abortlagen är klart
      </h1>
      <p className="mt-1 mb-4 text-subhead text-muted-foreground">
        Omröstningen {facts.ja}–{facts.nej} den 25 november.
        {!film && " Bara din kommentar saknas."}
      </p>
      <ReelPlayer
        scenes={scenes}
        draft={draft}
        facts={facts}
        film={film}
        autoPlay
      />
      <div className="mt-4">
        <Next onClick={() => go("anpassa")}>Gör den till din</Next>
      </div>
    </div>
  )
}

/* ---------- 2. Make it yours ---------- */

/** A still of the scene being changed, beside what changes it. */
function Beside({
  at,
  children,
  ...reel
}: Pick<ScreenProps, "draft" | "facts" | "film" | "scenes"> & {
  at: number
  children: ReactNode
}) {
  return (
    <div className="mt-3 grid grid-cols-[7.5rem_minmax(0,1fr)] gap-4">
      <div aria-hidden>
        <ReelFrame t={at} {...reel} />
      </div>
      <div>{children}</div>
    </div>
  )
}

const FIELD = "h-11 rounded-sm border-foreground/50 text-body md:text-body"
const AREA =
  "mt-1 block w-full resize-none rounded-sm border border-foreground/50 bg-transparent p-3 text-body field-sizing-content"

function EditScreen(p: ScreenProps) {
  const { draft, change, film, scenes, go } = p
  const start = (id: Scene["id"]) => scenes.find((s) => s.id === id)!.start
  const hookWords = words(draft.hookText).length
  const seconds = secondsToSay(draft.script)
  return (
    <div className="pb-6">
      <LayerHeader
        question="Fakta är låsta, orden är dina"
        title="Gör reelen till din"
      />
      <Section title="Krok" note="de första 2 sekunderna">
        <Beside {...p} at={1}>
          <div role="radiogroup" aria-label="Välj krok">
            {(Object.keys(HOOKS) as HookId[]).map((id) => (
              <Choice
                key={id}
                name="hook"
                checked={draft.hook === id}
                onChange={() => change({ hook: id, hookText: HOOKS[id].text })}
                label={HOOKS[id].label}
                text={HOOKS[id].text}
              />
            ))}
          </div>
        </Beside>
        <label className="mt-3 block text-footnote" htmlFor="reel-hook">
          Ändra orden
        </label>
        <textarea
          id="reel-hook"
          rows={1}
          maxLength={60}
          value={draft.hookText}
          onChange={(e) => change({ hookText: e.target.value })}
          className={AREA}
        />
        {hookWords > 8 && (
          <Hint>{hookWords} ord hinner få läsa på 2 sekunder. Sikta på 8.</Hint>
        )}
      </Section>

      <Section title="Din kommentar" note={`${COMMENT.default} sekunder`}>
        <Beside {...p} at={start("comment") + 0.1}>
          <p className="text-footnote text-muted-foreground">
            Förslag på manus
          </p>
          <div role="radiogroup" aria-label="Välj manus">
            {SCRIPTS.map((s) => (
              <Choice
                key={s.label}
                name="script"
                checked={draft.script === s.text}
                onChange={() => change({ script: s.text })}
                label={s.label}
              />
            ))}
          </div>
        </Beside>
        <label className="mt-3 block text-footnote" htmlFor="reel-script">
          Ditt manus, tar ungefär {seconds} sekunder att säga
        </label>
        <textarea
          id="reel-script"
          rows={3}
          maxLength={240}
          value={draft.script}
          onChange={(e) => change({ script: e.target.value })}
          className={AREA}
        />
        {seconds > COMMENT.max && (
          <Hint>
            Kommentaren får vara högst {COMMENT.max} sekunder. Korta texten.
          </Hint>
        )}
        <Button
          variant={film ? "outline" : "default"}
          className="mt-3 h-12 w-full text-base"
          disabled={!draft.script.trim()}
          onClick={() => go("filma")}
        >
          <VideoIcon />
          {film ? "Filma om" : "Filma med manuset på skärmen"}
        </Button>
      </Section>

      <Section title="Avsändare" note="syns i kommentaren och på slutet">
        <Beside {...p} at={start("next") + 1}>
          <label className="text-footnote" htmlFor="reel-reporter">
            Ditt namn
          </label>
          <Input
            id="reel-reporter"
            autoComplete="name"
            maxLength={30}
            value={draft.reporter}
            onChange={(e) => change({ reporter: e.target.value })}
            className={FIELD}
          />
          <label className="mt-3 block text-footnote" htmlFor="reel-newsroom">
            Redaktion
          </label>
          <Input
            id="reel-newsroom"
            autoComplete="organization"
            maxLength={30}
            value={draft.newsroom}
            onChange={(e) => change({ newsroom: e.target.value })}
            className={FIELD}
          />
        </Beside>
        <div className="mt-3 flex flex-wrap items-center gap-x-1">
          <span className="mr-2 text-footnote">Färg</span>
          {COLORS.map((c) => (
            <label
              key={c.value}
              title={c.name}
              className="grid size-11 cursor-pointer place-items-center"
            >
              <input
                type="radio"
                name="color"
                aria-label={c.name}
                checked={draft.color === c.value}
                onChange={() => change({ color: c.value })}
                className="peer sr-only"
              />
              <span
                className="grid size-8 place-items-center rounded-full text-white outline-offset-2 outline-foreground peer-focus-visible:outline-2 [&_svg]:opacity-0 peer-checked:[&_svg]:opacity-100"
                style={{ backgroundColor: c.value }}
              >
                <CheckIcon className="size-4" />
              </span>
            </label>
          ))}
        </div>
        <p className="text-footnote text-muted-foreground">
          Inga partifärger, så att ingen tror att ni tagit ställning.
        </p>
      </Section>

      <div className="mt-8 px-5">
        <Next onClick={() => go("kolla")}>Kolla källorna</Next>
      </div>
    </div>
  )
}

const Hint = ({ children }: { children: ReactNode }) => (
  <p role="status" className="mt-1.5 text-footnote font-medium text-vote-nej">
    {children}
  </p>
)

function Choice({
  name,
  checked,
  onChange,
  label,
  text,
}: {
  name: string
  checked: boolean
  onChange: () => void
  label: string
  text?: string
}) {
  return (
    <label className="flex min-h-11 cursor-pointer items-center gap-3 border-b border-hairline py-2 last:border-0">
      <input
        type="radio"
        name={name}
        checked={checked}
        onChange={onChange}
        className="size-5 shrink-0 accent-foreground"
      />
      <span className="min-w-0">
        <span className={cn("block text-subhead", checked && "font-semibold")}>
          {label}
        </span>
        {text && (
          <span className="block text-footnote text-muted-foreground">
            {text}
          </span>
        )}
      </span>
    </label>
  )
}

/* ---------- 3. Check, then export ---------- */

function CheckScreen({ draft, film, facts, scenes, go }: ScreenProps) {
  const claims = claimsOf(draft, facts)
  const own = claims.filter((c) => !c.source)
  const [vouched, setVouched] = useState<string[]>([])
  const left = own.filter((c) => !vouched.includes(c.text)).length
  const missing = [
    !film && { text: "Din kommentar är inte filmad", to: "filma" as const },
    !(draft.reporter && draft.newsroom) && {
      text: "Namn eller redaktion saknas",
      to: "anpassa" as const,
    },
  ].filter((x) => x !== false)
  return (
    <div className="pb-8">
      <LayerHeader
        question="Innan du publicerar"
        title={
          left === 0
            ? "Varje påstående har en källa"
            : left === 1
              ? "En mening är din egen"
              : `${left} meningar är dina egna`
        }
      >
        <p className="mt-2 text-subhead text-muted-foreground">
          {left === 0
            ? "Fäll ut för att se vad det står där."
            : "Den har ingen källa hos oss. Läs den en gång till och godkänn."}
        </p>
      </LayerHeader>

      <Section title="Det reelen säger">
        <ol>
          {claims.map((c) => (
            <ClaimRow
              key={`${c.scene}:${c.text}`}
              claim={c}
              scene={scenes.find((s) => s.id === c.scene)!}
              vouched={vouched.includes(c.text)}
              onVouch={() =>
                setVouched((v) =>
                  v.includes(c.text)
                    ? v.filter((x) => x !== c.text)
                    : [...v, c.text]
                )
              }
            />
          ))}
        </ol>
      </Section>

      <Section title="Lätt att få fel">
        <ul className="list-disc space-y-2 py-2 pl-5 text-subhead">
          <li>
            Omröstningen gällde inte abortlagen i sig, utan en uppmaning om att
            förtydliga den.
          </li>
          <li>
            Ett nej var ett nej till uppmaningen, inte till rätten till abort.
          </li>
          <li>
            {facts.ja}–{facts.nej} är det officiella resultatet.{" "}
            {facts.meant.ja}–{facts.meant.nej} är hur ledamöterna säger att de
            avsåg att rösta.
          </li>
        </ul>
      </Section>

      <Section title="Reelen" note={`${Math.round(lengthOf(scenes))} sekunder`}>
        <div className="pt-3">
          <ReelPlayer scenes={scenes} draft={draft} facts={facts} film={film} />
        </div>
        {missing.map((m) => (
          <Go
            key={m.text}
            href={hrefOf(m.to)}
            onOpen={() => go(m.to)}
            className="flex min-h-11 w-full items-center justify-between border-b border-hairline text-left text-subhead"
          >
            {m.text} <ArrowRightIcon className="size-4" />
          </Go>
        ))}
      </Section>

      <Section title="Exportera">
        <p className="py-2 text-subhead">
          Prototypen kan inte spara videon än. Tanken är att du här får en
          stående MP4 i 1080 × 1920, klar för TikTok, Reels och Shorts.
        </p>
        <PostText text={postText(draft, facts)} />
      </Section>
    </div>
  )
}

function ClaimRow({
  claim: c,
  scene,
  vouched,
  onVouch,
}: {
  claim: Claim
  scene: Scene
  vouched: boolean
  onVouch: () => void
}) {
  const [open, setOpen] = useState(false)
  return (
    <li className="border-b border-hairline py-3 last:border-0">
      <p className="text-caption text-muted-foreground">{scene.label}</p>
      <p className="mt-0.5 text-body font-medium">{c.text || "Tom text"}</p>
      {c.source ? (
        <>
          <Fold
            label={c.source.label}
            open={open}
            onToggle={() => setOpen(!open)}
          />
          {open && (
            <Unfold className="pb-1 pl-6 text-subhead">
              <p>{c.evidence}</p>
              <a
                className="mt-1 inline-flex min-h-11 items-center link"
                href={c.source.href}
                target="_blank"
                rel="noreferrer"
              >
                Öppna källan ↗
              </a>
            </Unfold>
          )}
        </>
      ) : (
        <>
          {c.unknown!.length > 0 && (
            <Hint>
              {c.unknown!.join(", ")} finns inte i omröstningens siffror.
            </Hint>
          )}
          <label className="mt-1 flex min-h-11 cursor-pointer items-center gap-3 text-subhead">
            <input
              type="checkbox"
              checked={vouched}
              onChange={onVouch}
              className="size-5 accent-foreground"
            />
            Mina egna ord, jag har kollat dem
          </label>
        </>
      )}
    </li>
  )
}

function PostText({ text }: { text: string }) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle")
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text)
      setState("copied")
      setTimeout(() => setState("idle"), 1800)
    } catch {
      setState("failed")
    }
  }
  return (
    <>
      <h3 className="mt-3 text-subhead font-semibold">Text till inlägget</h3>
      <p className="mt-1 text-subhead whitespace-pre-line select-text">
        {text}
      </p>
      <Button
        variant="outline"
        className="mt-4 h-12 w-full border-foreground text-base"
        onClick={copy}
      >
        {state === "copied" ? <CheckIcon /> : <CopyIcon />}
        {state === "copied" ? "Kopierad" : "Kopiera texten"}
      </Button>
      {state === "failed" && (
        <Hint>
          Det gick inte att kopiera. Markera texten och kopiera själv.
        </Hint>
      )}
    </>
  )
}
