/**
 * The reporter's reel tool, a prototype on one real vote. Not linked from
 * anywhere in the app, and it asks search engines to stay away.
 *
 * The reel fills the screen and plays from the start. Under it, the guide
 * holds one next thing to do, and the reel's moments with the one that is
 * missing: the reporter. Tapping the picture tells what it rests on.
 */
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent,
  type ReactNode,
} from "react"
import { useQuery } from "@tanstack/react-query"
import { useRouterState } from "@tanstack/react-router"
import {
  CheckIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  CircleIcon,
  MaximizeIcon,
  PauseIcon,
  PlayIcon,
  Volume2Icon,
  VolumeXIcon,
  XIcon,
} from "lucide-react"

import { Button } from "@workspace/ui/components/button"
import { Input } from "@workspace/ui/components/input"
import { cn } from "@workspace/ui/lib/utils"
import "@fontsource-variable/schibsted-grotesk/wght.css"

import { NotFound } from "@/app/NotFound"
import { caseQuery } from "@/features/v2/screens"

import { AppOverlay, APPS, type App } from "./AppOverlay"
import { H, W, stageOf, type Stage } from "./dots"
import {
  dropClip,
  openCamera,
  pickedClip,
  type Camera,
  type Clip,
} from "./film"
import {
  claimsOf,
  factsOf,
  FIRST_DRAFT,
  hookOf,
  postText,
  REEL,
  REEL_PATH,
  SCRIPTS,
  secondsToSay,
  shotIndex,
  shotsOf,
  speak,
  TAKES,
  takeOf,
  type Claim,
  type Draft,
  type Facts,
  type Shot,
  type ShotKind,
  type TakeId,
} from "./model"
import { paint, REEL_FONT, type Reel } from "./paint"
import { Show, type Range } from "./show"

type Step = "take" | "script" | "film" | "review" | "name" | "done"

const MOMENT: Record<ShotKind, string> = {
  race: "Rösterna",
  ask: "Frågan",
  seats: "De fyra",
  about: "Saken",
  parties: "Partierna",
  flip: "Utfallet",
  comment: "Du",
  end: "Slutet",
}

/* ---------- What is remembered ---------- */

// The words survive a reload (a phone drops tabs, and allowing the camera
// can reload the page); the film does not. Gone when the tab is closed.
const DRAFT = "reel-draft-2"
// Who the reporter is stays on their phone, so they give it once.
const SENDER = "reel-sender"
const read = <T,>(store: () => Storage, key: string): Partial<T> => {
  try {
    return (JSON.parse(store().getItem(key) ?? "{}") ?? {}) as Partial<T>
  } catch {
    return {}
  }
}
const keep = (store: () => Storage, key: string, value: unknown) => {
  try {
    store().setItem(key, JSON.stringify(value))
  } catch {
    // Storage is off: it lasts as long as the page does.
  }
}
// Where they post is the same from one reel to the next.
const PLACE = "reel-app"
const savedPlace = (): App | null => {
  const { app } = read<{ app: App | null }>(() => localStorage, PLACE)
  return app === null ? null : (APPS.find((a) => a.id === app)?.id ?? "tiktok")
}
interface Saved {
  draft: Draft
  step: Step
}
function savedWork(): Saved {
  const s = read<Saved>(() => sessionStorage, DRAFT)
  const sender = read<Pick<Draft, "reporter" | "newsroom">>(
    () => localStorage,
    SENDER
  )
  const known = TAKES.some((t) => t.id === s.draft?.take)
  return {
    draft: { ...FIRST_DRAFT, ...sender, ...(known ? s.draft : {}) },
    // The film is gone, so back to where it is made.
    step: known && s.step && s.step !== "take" ? "script" : "take",
  }
}

/* ---------- The screen ---------- */

export default function ReelTool() {
  const path = useRouterState({ select: (r) => r.location.pathname })
  return path.replace(/\/$/, "") === REEL_PATH ? <Loaded /> : <NotFound />
}

function Loaded() {
  useEffect(() => {
    document.title = "Reel om abortlagen, prototyp"
    const robots = document.createElement("meta")
    robots.name = "robots"
    robots.content = "noindex"
    document.head.append(robots)
    return () => robots.remove()
  }, [])
  const found = useQuery(caseQuery(REEL.dokId))
  const facts = useMemo(() => found.data && factsOf(found.data), [found.data])
  const [stage, setStage] = useState<Stage | null>(null)
  useEffect(() => {
    if (!facts) return
    let here = true
    // The dots spell in the reel's own letters, so those come first.
    void document.fonts
      .load(`900 100px ${REEL_FONT}`)
      .catch(() => null)
      .then(() => here && setStage(stageOf(facts, REEL_FONT)))
    return () => {
      here = false
    }
  }, [facts])
  if (facts && stage) return <Tool facts={facts} stage={stage} />
  return (
    <div className="grid h-full place-items-center bg-[#220b2e] px-8 text-center text-white">
      {found.isError || (found.data && !facts) ? (
        <div>
          <p>
            {found.isError
              ? "Omröstningen gick inte att hämta."
              : "Uppgifterna om omröstningen har ändrats, så reelen stämmer inte längre."}
          </p>
          {found.isError && (
            <Button className="mt-4" onClick={() => found.refetch()}>
              Försök igen
            </Button>
          )}
        </div>
      ) : (
        <p>Räknar rösterna …</p>
      )}
    </div>
  )
}

/** The part of the reel that shows what a step is about, and where to start. */
function stretch(s: Step, shots: Shot[]): [Range | null, number] {
  const { start, end } = shots.find((x) => x.kind === "comment")!
  if (s === "script" || s === "name") return [{ start, end }, start]
  if (s === "review")
    return [{ start: start - 0.8, end: end + 1.8 }, start - 0.8]
  return [null, 0]
}

type Saving =
  | { kind: "no" }
  | { kind: "making" }
  | { kind: "failed" }
  | { kind: "made"; file: File; mp4: boolean; saved: boolean | null }

function Tool({ facts, stage }: { facts: Facts; stage: Stage }) {
  const [first] = useState(savedWork)
  const [draft, setDraft] = useState(first.draft)
  const [step, setStep] = useState<Step>(first.step)
  const [clip, setClip] = useState<Clip | null>(null)
  const [alone, setAlone] = useState(false)
  const [sheet, setSheet] = useState<ShotKind | "list" | null>(null)
  // Someone who asked for less motion starts it themself.
  const [playing, setPlaying] = useState(
    () => !matchMedia("(prefers-reduced-motion: reduce)").matches
  )
  const [sound, setSound] = useState(false)
  const [checked, setChecked] = useState(false)
  const [saving, setSaving] = useState<Saving>({ kind: "no" })
  const [copied, setCopied] = useState(false)
  const [app, setApp] = useState<App | null>(savedPlace)
  const [big, setBig] = useState(false)

  const canvas = useRef<HTMLCanvasElement>(null)
  const show = useRef<Show | null>(null)
  const strip = useRef<HTMLOListElement>(null)

  const change = (part: Partial<Draft>) => {
    setDraft((d) => ({ ...d, ...part }))
    // A finished file no longer says what the reel says.
    setSaving({ kind: "no" })
    if ("script" in part || "hooks" in part) setChecked(false)
  }
  useEffect(() => {
    keep(() => sessionStorage, DRAFT, { draft, step })
  }, [draft, step])

  const reel = useMemo<Reel>(
    () => ({ draft, facts, stage, shots: shotsOf(draft, clip?.seconds) }),
    [draft, facts, stage, clip]
  )
  const { shots } = reel
  const claims = useMemo(() => claimsOf(draft, facts), [draft, facts])
  const own = claims.filter((c) => !c.source)

  useLayoutEffect(() => {
    const s = new Show(canvas.current!)
    show.current = s
    const fit = new ResizeObserver(() => s.fit())
    fit.observe(canvas.current!)
    return () => {
      fit.disconnect()
      s.destroy()
    }
  }, [])
  useEffect(() => show.current!.load(reel, clip), [reel, clip])
  useEffect(() => {
    // The playhead runs through the moments without redrawing the page.
    show.current!.onTick = (t) => {
      if (step === "film") return
      const at = shotIndex(shots, t)
      shots.forEach((s, i) => {
        const el = strip.current?.children[i] as HTMLElement | undefined
        const k = (t - s.start) / (s.end - s.start)
        el?.style.setProperty("--k", String(Math.min(1, Math.max(0, k))))
        if (el) el.dataset.on = String(i === at)
      })
    }
  }, [shots, step])

  /** What the reel shows while the guide asks for each thing. */
  const play = (s: Step, all: Shot[]) => {
    show.current!.play(...stretch(s, all))
    setPlaying(true)
  }
  const go = (s: Step, all = shots) => {
    setSheet(null)
    setStep(s)
    if (s !== "film") play(s, all)
  }
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches)
      show.current!.seek(4.2)
    else show.current!.play(...stretch(first.step, shotsOf(first.draft)))
  }, [first])

  const toggle = () => {
    if (playing) show.current!.pause()
    else show.current!.play()
    setPlaying(!playing)
  }
  const hear = (on: boolean) => {
    setSound(on)
    void show.current!.setSound(on)
  }
  const open = (kind: ShotKind | "list") => {
    if (kind !== "list") {
      const s = shots.find((x) => x.kind === kind)!
      const inside = show.current!.t >= s.start && show.current!.t < s.end
      show.current!.pause()
      setPlaying(false)
      if (!inside) show.current!.seek(s.start + (s.end - s.start) * 0.7)
    }
    setSheet(kind)
  }
  const close = () => {
    setSheet(null)
    play(step, shots)
  }

  /** Another thing to say, from the ones that are ready. */
  const line = (by: number) => {
    const at = SCRIPTS.findIndex((x) => x.text === draft.script)
    const to = at < 0 ? 0 : (at + by + SCRIPTS.length) % SCRIPTS.length
    const script = SCRIPTS[to]!.text
    change({ script })
    const all = shotsOf({ ...draft, script })
    show.current!.load(
      { ...reel, draft: { ...draft, script }, shots: all },
      clip
    )
    play("script", all)
  }

  /* Swiping between the takes, with the next one already moving. */
  const finger = useRef<{ x: number; dx: number; on: boolean } | null>(null)
  const others = useMemo(
    () =>
      TAKES.map((t): Reel => {
        const d = { ...draft, take: t.id }
        return { draft: d, facts, stage, shots: shotsOf(d) }
      }),
    [draft, facts, stage]
  )
  const next = (by: number) => {
    const at = TAKES.findIndex((t) => t.id === draft.take)
    return (at + by + TAKES.length) % TAKES.length
  }
  const choose = (id: TakeId, from = 0) => {
    const chosen = { ...draft, take: id }
    change({ take: id })
    show.current!.load({ ...reel, draft: chosen, shots: shotsOf(chosen) }, null)
    show.current!.drag(null, 0)
    show.current!.play(null, from)
    setPlaying(true)
  }
  const down = (e: PointerEvent) => {
    if (step === "film") return
    finger.current = {
      x: e.clientX,
      dx: 0,
      on: e.target === canvas.current,
    }
    e.currentTarget.setPointerCapture(e.pointerId)
  }
  const move = (e: PointerEvent) => {
    const f = finger.current
    if (!f || step !== "take" || sheet) return
    f.dx = ((e.clientX - f.x) / canvas.current!.clientWidth) * W
    if (Math.abs(f.dx) > 24)
      show.current!.drag(others[next(f.dx < 0 ? 1 : -1)]!, f.dx)
  }
  const up = async () => {
    const f = finger.current
    finger.current = null
    if (!f || step === "film") return
    if (Math.abs(f.dx) <= 24) {
      if (big) return setBig(false)
      if (!f.on) return
      if (sheet) return close()
      return open(shots[shotIndex(shots, show.current!.t)]!.kind)
    }
    const on = Math.abs(f.dx) > 170
    await show.current!.settle(on)
    if (on) choose(TAKES[next(f.dx < 0 ? 1 : -1)]!.id, 0.9)
    else show.current!.drag(null, 0)
  }

  /* The film */
  const [camera, setCamera] = useState<Camera | null>(null)
  const [asking, setAsking] = useState<"no" | "yes" | "refused" | "unreadable">(
    "no"
  )
  useEffect(() => () => camera?.close(), [camera])
  const startCamera = async () => {
    setAsking("yes")
    try {
      const c = await openCamera()
      setAsking("no")
      setCamera(c)
      setStep("film")
      setPlaying(false)
      show.current!.film(c)
    } catch {
      setAsking("refused")
    }
  }
  const roll = useCallback((tick: (u: number) => void) => {
    show.current!.onTick = tick
    show.current!.roll()
  }, [])
  const stopCamera = () => {
    show.current!.film(null)
    setCamera(null)
  }
  const adopt = (c: Clip) => {
    dropClip(clip)
    setClip(c)
    setAlone(false)
    setSaving({ kind: "no" })
    const all = shotsOf(draft, c.seconds)
    show.current!.load({ ...reel, shots: all }, c)
    // They pressed record a moment ago and want to hear how it went.
    hear(true)
    go("review", all)
  }
  const pick = async (file: File | undefined) => {
    if (!file) return
    try {
      adopt(await pickedClip(file))
      setAsking("no")
    } catch {
      setAsking("unreadable")
    }
  }
  const redo = () => {
    dropClip(clip)
    setClip(null)
    void startCamera()
  }

  /* The file */
  const make = async () => {
    setSheet(null)
    setBig(false)
    setSaving({ kind: "making" })
    setSound(true)
    try {
      const { blob, mp4 } = await show.current!.save()
      const end = blob.type.includes("mp4") ? "mp4" : "webm"
      const file = new File([blob], `abortlagen-${draft.take}.${end}`, {
        type: blob.type,
      })
      setSaving({ kind: "made", file, mp4, saved: null })
    } catch {
      setSaving({ kind: "failed" })
    }
    play("done", shots)
  }
  const store = async () => {
    if (saving.kind === "made")
      setSaving({ ...saving, saved: await saveFile(saving.file) })
  }

  const tasks = [
    { label: "Välj variant", done: step !== "take", to: "take" as Step },
    {
      label: "Säg din kommentar",
      done: !!clip || alone,
      to: "script" as Step,
    },
    {
      label: "Namn och redaktion",
      done: step === "done",
      to: "name" as Step,
    },
    {
      label: "Spara videon",
      done: saving.kind === "made" && !!saving.saved,
      to: "done" as Step,
    },
  ]
  const filled = OURS.length + tasks.filter((t) => t.done).length
  const all = OURS.length + tasks.length

  const making = saving.kind === "making"
  const filming = step === "film" && !!camera
  const whole = filming || big
  return (
    // An unpublished script is nobody else's business: PostHog skips it.
    <div className="ph-no-capture relative mx-auto flex h-full w-full max-w-[30rem] min-w-0 flex-col overflow-hidden bg-[#160620] text-white select-none">
      {!whole && (
        <div className="flex shrink-0 items-center gap-1 px-2 pt-1">
          <div role="group" aria-label="Visa som i" className="flex flex-1">
            {[...APPS, { id: null, name: "Ren" }].map((x) => (
              <button
                key={x.name}
                type="button"
                aria-pressed={app === x.id}
                disabled={making}
                onClick={() => {
                  setApp(x.id)
                  keep(() => localStorage, PLACE, { app: x.id })
                }}
                className="group h-11 flex-1 px-1 text-footnote font-semibold text-white/65 aria-pressed:text-white"
              >
                <span className="inline-block border-b-2 border-transparent py-1 group-aria-pressed:border-[#ff7026]">
                  {x.name}
                </span>
              </button>
            ))}
          </div>
          <Round
            label={sound ? "Stäng av ljudet" : "Sätt på ljudet"}
            disabled={making}
            onClick={() => hear(!sound)}
          >
            {sound ? <Volume2Icon /> : <VolumeXIcon />}
          </Round>
          <Round
            label="Visa i helskärm"
            disabled={making}
            onClick={() => setBig(true)}
          >
            <MaximizeIcon />
          </Round>
        </div>
      )}
      <div
        className={cn(
          "@container-size grid min-h-0 flex-1 place-items-center",
          !whole && "my-2",
          step === "take" ? "touch-pan-y" : "touch-manipulation"
        )}
        onPointerDown={making ? undefined : down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={() => {
          finger.current = null
          show.current!.drag(null, 0)
        }}
      >
        {/* The phone: as large as fits, and never under anything. */}
        <div
          className={cn(
            "relative aspect-9/16 h-[min(100cqh,177.78cqw)] overflow-hidden",
            !whole &&
              "h-[min(100cqh-12px,177.78cqw-32px)] rounded-[22px] shadow-[0_0_0_4px_#05010a,0_0_0_6px_#5b4668]"
          )}
        >
          <canvas
            ref={canvas}
            width={W}
            height={H}
            role="img"
            aria-label={`Reelen: ${hookOf(draft)}`}
            className="block size-full"
          />
          {app && !filming && !making && (
            <AppOverlay
              app={app}
              account={draft.newsroom}
              text={postText(draft, facts)}
            />
          )}
        </div>
      </div>
      {big && (
        <button
          type="button"
          autoFocus
          aria-label="Stäng helskärm"
          onClick={() => setBig(false)}
          className="absolute top-2 left-2 grid size-11 place-items-center rounded-full bg-[#160620]/80"
        >
          <XIcon className="size-5" />
        </button>
      )}

      {filming && camera ? (
        <Filming
          camera={camera}
          script={draft.script}
          onRoll={roll}
          onDone={(c) => {
            stopCamera()
            adopt(c)
          }}
          onFailed={() => {
            stopCamera()
            setAsking("refused")
            go("script")
          }}
          onLeave={() => {
            stopCamera()
            go("script")
          }}
        />
      ) : (
        <>
          <section
            aria-label="Nästa steg"
            className={cn(
              "max-h-[62%] shrink-0 overflow-y-auto overscroll-contain px-4 pb-[max(1rem,env(safe-area-inset-bottom))]",
              big && "hidden"
            )}
          >
            {sheet === "list" ? (
              <List tasks={tasks} onClose={close} onGo={(s) => go(s)} />
            ) : sheet ? (
              <Moment
                kind={sheet}
                claims={claims.filter((c) => c.shot === sheet)}
                draft={draft}
                opening={shots[0]!.kind === sheet}
                filmed={!!clip}
                change={change}
                onClose={close}
              />
            ) : making ? (
              <div className="py-3 text-center" role="status">
                <p className="text-title3 font-bold">Spelar in din reel</p>
                <p className="mt-1 text-subhead text-white/75">
                  Den spelas upp en gång och blir en fil. Lämna inte sidan.
                </p>
                <Playhead show={show} length={shots.at(-1)!.end} />
              </div>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => open("list")}
                  className="-mb-1 flex h-9 w-full items-center gap-3 text-left text-footnote font-semibold"
                >
                  <span className="flex flex-1 gap-1" aria-hidden>
                    {Array.from({ length: all }, (_, i) => (
                      <span
                        key={i}
                        className={cn(
                          "h-1.5 flex-1",
                          i < filled ? "bg-[#ff7026]" : "bg-white/25"
                        )}
                      />
                    ))}
                  </span>
                  {filled} av {all} klart
                </button>
                {/* On the shortest screens the phone needs the room more. */}
                <div className="flex items-start gap-2 [@media(max-height:600px)]:hidden">
                  <button
                    type="button"
                    onClick={toggle}
                    aria-label={playing ? "Pausa" : "Spela"}
                    className="grid h-11 w-9 shrink-0 place-items-center [&_svg]:size-5 [&_svg]:fill-current"
                  >
                    {playing ? <PauseIcon /> : <PlayIcon />}
                  </button>
                  <Strip
                    ref={strip}
                    reel={reel}
                    clip={clip}
                    missing={!clip && !alone}
                    onOpen={open}
                  />
                </div>
                <div
                  key={step}
                  className="mt-2 animate-in duration-200 fade-in"
                >
                  {step === "take" && (
                    <>
                      <div className="flex items-center gap-1">
                        <div className="min-w-0 flex-1" aria-live="polite">
                          <Say title="Avgjort med en röst">
                            {takeOf(draft.take).name}, {next(0) + 1} av{" "}
                            {TAKES.length}. Svep för fler.
                          </Say>
                        </div>
                        <Round
                          label="Förra varianten"
                          onClick={() => choose(TAKES[next(-1)]!.id)}
                        >
                          <ChevronLeftIcon />
                        </Round>
                        <Round
                          label="Nästa variant"
                          onClick={() => choose(TAKES[next(1)]!.id)}
                        >
                          <ChevronRightIcon />
                        </Round>
                      </div>
                      <Next onClick={() => go("script")}>Ta den här</Next>
                    </>
                  )}
                  {step === "script" && (
                    <>
                      <div className="flex items-center gap-1">
                        <h1 className="flex-1 text-title2 leading-tight font-bold">
                          Nu fattas bara du
                        </h1>
                        <Round label="Förra repliken" onClick={() => line(-1)}>
                          <ChevronLeftIcon />
                        </Round>
                        <Round label="Nästa replik" onClick={() => line(1)}>
                          <ChevronRightIcon />
                        </Round>
                      </div>
                      <p
                        aria-live="polite"
                        className="-mt-1 text-subhead text-white/80"
                      >
                        ”{draft.script}”
                      </p>
                      {(asking === "refused" || asking === "unreadable") && (
                        <p role="alert" className="mt-3 text-subhead">
                          {asking === "refused"
                            ? "Kameran gick inte att öppna. Tillåt kamera och mikrofon för sidan, eller välj en film du redan har."
                            : "Filmen gick inte att läsa. Prova en annan."}
                        </p>
                      )}
                      <Next disabled={asking === "yes"} onClick={startCamera}>
                        {asking === "yes"
                          ? "Tillåt kameran …"
                          : `Filma dig, ${Math.round(secondsToSay(draft.script))} sekunder`}
                      </Next>
                      <div className="mt-1 flex justify-between">
                        <Quiet onClick={() => open("comment")}>
                          Ändra orden
                        </Quiet>
                        <label className="flex min-h-11 cursor-pointer items-center text-subhead underline underline-offset-4 focus-within:outline-2">
                          Välj en film
                          <input
                            id="reel-film"
                            type="file"
                            accept="video/*"
                            className="sr-only"
                            onChange={(e) => pick(e.target.files?.[0])}
                          />
                        </label>
                        <Quiet
                          onClick={() => {
                            setAlone(true)
                            go("name")
                          }}
                        >
                          Utan mig
                        </Quiet>
                      </div>
                    </>
                  )}
                  {step === "review" && (
                    <>
                      <Say title="Så här blev du">
                        Grafiken och texten följer det du säger.
                      </Say>
                      <div className="mt-4 grid grid-cols-[1fr_2fr] gap-2">
                        <Button
                          variant="outline"
                          className="h-14 rounded-sm border-white/50 bg-transparent text-base text-white hover:bg-white/10 hover:text-white"
                          onClick={redo}
                        >
                          Ta om
                        </Button>
                        <Next
                          flush
                          onClick={() =>
                            // Someone it already knows has nothing to fill in.
                            go(
                              draft.reporter && draft.newsroom ? "done" : "name"
                            )
                          }
                        >
                          Den tar vi
                        </Next>
                      </div>
                    </>
                  )}
                  {step === "name" && (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault()
                        keep(() => localStorage, SENDER, {
                          reporter: draft.reporter,
                          newsroom: draft.newsroom,
                        })
                        go("done")
                      }}
                    >
                      <Say title="Vem är du?">
                        Syns i bild. Vi minns det till nästa gång.
                      </Say>
                      <div className="mt-3 grid grid-cols-2 gap-2">
                        <Field
                          label="Ditt namn"
                          autoComplete="name"
                          value={draft.reporter}
                          onChange={(reporter) => change({ reporter })}
                        />
                        <Field
                          label="Redaktion"
                          autoComplete="organization"
                          value={draft.newsroom}
                          onChange={(newsroom) => change({ newsroom })}
                        />
                      </div>
                      <Next type="submit">
                        {draft.reporter || draft.newsroom
                          ? "Klart"
                          : "Hoppa över"}
                      </Next>
                    </form>
                  )}
                  {step === "done" && (
                    <Done
                      saving={saving}
                      own={own}
                      checked={checked}
                      setChecked={setChecked}
                      onMake={make}
                      onStore={store}
                      copied={copied}
                      onCopy={async () => {
                        await navigator.clipboard
                          .writeText(postText(draft, facts))
                          .then(() => setCopied(true))
                          .catch(() => setCopied(false))
                      }}
                      onSources={() => open("list")}
                    />
                  )}
                </div>
              </>
            )}
          </section>
        </>
      )}
    </div>
  )
}

/* ---------- Pieces ---------- */

const Say = ({ title, children }: { title: string; children: ReactNode }) => (
  <>
    <h1 className="text-title2 leading-tight font-bold">{title}</h1>
    <p className="mt-1 text-subhead text-white/80">{children}</p>
  </>
)
function Next({
  flush,
  ...props
}: React.ComponentProps<typeof Button> & { flush?: boolean }) {
  return (
    <Button
      {...props}
      className={cn(
        "h-14 w-full rounded-sm bg-[#ff7026] text-lg font-bold text-[#220b2e] hover:bg-[#ff8747]",
        !flush && "mt-3"
      )}
    />
  )
}
const Quiet = (p: { onClick: () => void; children: ReactNode }) => (
  <button
    type="button"
    onClick={p.onClick}
    className="min-h-11 text-subhead underline underline-offset-4"
  >
    {p.children}
  </button>
)
const Round = (p: {
  label: string
  disabled?: boolean
  onClick: () => void
  children: ReactNode
}) => (
  <button
    type="button"
    aria-label={p.label}
    disabled={p.disabled}
    onClick={p.onClick}
    className="grid size-11 shrink-0 place-items-center [&_svg]:size-5"
  >
    {p.children}
  </button>
)
const Field = (p: {
  label: string
  value: string
  autoComplete: string
  onChange: (v: string) => void
}) => (
  <label className="block text-footnote font-semibold">
    {p.label}
    <Input
      value={p.value}
      maxLength={28}
      autoComplete={p.autoComplete}
      onChange={(e) => p.onChange(e.target.value)}
      className="mt-1 h-12 rounded-sm border-white/40 bg-white/10 text-base text-white"
    />
  </label>
)

/** The reel's moments, drawn from the reel itself. The empty one is theirs. */
function Strip({
  ref,
  reel,
  clip,
  missing,
  onOpen,
}: {
  ref: React.Ref<HTMLOListElement>
  reel: Reel
  clip: Clip | null
  missing: boolean
  onOpen: (kind: ShotKind) => void
}) {
  return (
    <ol ref={ref} className="flex min-w-0 flex-1 gap-1.5">
      {reel.shots.map((s) => {
        const empty = s.kind === "comment" && missing
        return (
          <li key={s.kind} className="group min-w-0 flex-1">
            <button
              type="button"
              onClick={() => onOpen(s.kind)}
              className="block w-full text-center"
            >
              <span
                className={cn(
                  "relative block h-11 overflow-hidden",
                  empty && "border-2 border-dashed border-[#ff7026]"
                )}
              >
                {empty ? (
                  <span className="grid h-full place-items-center">
                    <CircleIcon className="size-5 fill-[#ff7026] stroke-none motion-safe:animate-pulse" />
                  </span>
                ) : (
                  <Still reel={reel} shot={s} clip={clip} />
                )}
                <span className="absolute inset-x-0 bottom-0 h-1 origin-left scale-x-[var(--k,0)] bg-[#ff7026]" />
              </span>
              <span className="mt-1 block truncate text-[11px] text-white/70 group-data-[on=true]:font-bold group-data-[on=true]:text-white">
                {MOMENT[s.kind]}
                <span className="sr-only">
                  {empty ? ", fattas" : ", klar. Visa källan"}
                </span>
              </span>
            </button>
          </li>
        )
      })}
    </ol>
  )
}
function Still({
  reel,
  shot,
  clip,
}: {
  reel: Reel
  shot: Shot
  clip: Clip | null
}) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const id = setTimeout(() => {
      const c = ref.current?.getContext("2d")
      if (!c) return
      c.setTransform(0.15, 0, 0, 0.15, 0, -60)
      paint(
        c,
        clip
          ? {
              ...reel,
              film: {
                image: clip.video,
                width: clip.video.videoWidth,
                height: clip.video.videoHeight,
              },
            }
          : reel,
        shot.start + (shot.end - shot.start) * 0.8
      )
    }, 120)
    return () => clearTimeout(id)
  }, [reel, shot, clip])
  return (
    <canvas
      ref={ref}
      width={162}
      height={160}
      aria-hidden
      className="block size-full object-cover"
    />
  )
}

/** What one moment says, what it rests on, and the words that are theirs. */
function Moment({
  kind,
  claims,
  draft,
  opening,
  filmed,
  change,
  onClose,
}: {
  kind: ShotKind
  claims: Claim[]
  draft: Draft
  opening: boolean
  filmed: boolean
  change: (d: Partial<Draft>) => void
  onClose: () => void
}) {
  const take = takeOf(draft.take)
  return (
    <>
      <SheetHead title={MOMENT[kind]} onClose={onClose} />
      {opening && (
        <Words
          label="Kroken"
          value={draft.hooks[draft.take] ?? take.hook.text}
          max={60}
          onChange={(v) =>
            change({ hooks: { ...draft.hooks, [draft.take]: v } })
          }
        />
      )}
      {kind === "comment" && (
        <Words
          label="Det du säger"
          value={draft.script}
          max={170}
          onChange={(script) => change({ script })}
        />
      )}
      {kind === "comment" && filmed && (
        <p className="mt-2 text-footnote text-white/75">
          Ändrar du orden efter att du filmat stämmer texten inte med det du
          säger.
        </p>
      )}
      <ul className="mt-2">
        {claims.map((c) => (
          <li
            key={c.text}
            className="border-t border-white/20 py-3 text-subhead"
          >
            <Basis claim={c} />
          </li>
        ))}
      </ul>
      <Next flush onClick={onClose}>
        Klart
      </Next>
    </>
  )
}
const SheetHead = (p: { title: string; onClose: () => void }) => (
  <div className="flex items-center justify-between">
    <h1 className="text-title2 font-bold">{p.title}</h1>
    <button
      type="button"
      aria-label="Stäng"
      onClick={p.onClose}
      className="-mr-2 grid size-11 place-items-center"
    >
      <XIcon className="size-5" />
    </button>
  </div>
)
const Words = (p: {
  label: string
  value: string
  max: number
  onChange: (v: string) => void
}) => (
  <label className="mb-3 block text-footnote font-semibold">
    {p.label}
    <textarea
      rows={p.max > 100 ? 3 : 2}
      maxLength={p.max}
      value={p.value}
      onChange={(e) => p.onChange(e.target.value)}
      className="mt-1 block w-full resize-none rounded-sm border border-white/40 bg-white/10 p-3 text-base font-normal"
    />
  </label>
)
const Basis = ({ claim: c }: { claim: Claim }) => (
  <>
    <p className="font-semibold">{c.text}</p>
    {c.source ? (
      <>
        <p className="mt-1 text-white/75">{c.evidence}</p>
        <a
          href={c.source.href}
          target="_blank"
          rel="noreferrer"
          className="mt-1 inline-flex min-h-11 items-center underline underline-offset-4"
        >
          {c.source.label}
        </a>
      </>
    ) : (
      <p className="mt-1 text-[#ffb48a]">
        Dina egna ord, så du behöver kolla dem själv.
        {!!c.unknown?.length &&
          ` ${c.unknown.join(", ")} finns inte i omröstningen.`}
      </p>
    )}
  </>
)

/** Done before they came: most of the work, and it is worth seeing. */
const OURS = [
  "Alla 349 ledamöter räknade",
  "Fyra rättade röster medräknade",
  "Källa till varje påstående",
  "Text till inlägget",
]
function List({
  tasks,
  onGo,
  onClose,
}: {
  tasks: { label: string; done: boolean; to: Step }[]
  onGo: (s: Step) => void
  onClose: () => void
}) {
  const now = tasks.findIndex((t) => !t.done)
  return (
    <>
      <SheetHead title="Din reel" onClose={onClose} />
      <h2 className="mt-1 text-footnote text-white/70">Gjort åt dig</h2>
      <ul className="mt-1">
        {OURS.map((label) => (
          <li
            key={label}
            className="flex min-h-9 items-center gap-3 text-subhead"
          >
            <CheckIcon className="size-5 text-[#ff7026]" /> {label}
          </li>
        ))}
      </ul>
      <h2 className="mt-3 text-footnote text-white/70">Ditt</h2>
      <ol className="mt-1">
        {tasks.map((t, i) => (
          <li key={t.label}>
            <button
              type="button"
              disabled={!t.done && i !== now}
              onClick={() => onGo(t.to)}
              className="flex min-h-11 w-full items-center gap-3 text-left text-body disabled:text-white/50"
            >
              {t.done ? (
                <CheckIcon className="size-5 text-[#ff7026]" />
              ) : (
                <span
                  className={cn(
                    "m-0.5 size-4 rounded-full border-2",
                    i === now ? "border-[#ff7026]" : "border-white/40"
                  )}
                />
              )}
              <span className={cn(i === now && "font-bold")}>{t.label}</span>
              {i === now && (
                <span className="ml-auto text-subhead font-bold text-[#ff7026]">
                  Nu
                </span>
              )}
            </button>
          </li>
        ))}
      </ol>
    </>
  )
}

function Done(p: {
  saving: Saving
  own: Claim[]
  checked: boolean
  setChecked: (on: boolean) => void
  onMake: () => void
  onStore: () => void
  copied: boolean
  onCopy: () => void
  onSources: () => void
}) {
  const { saving, own } = p
  const made = saving.kind === "made" ? saving : null
  return (
    <>
      <Say
        title={made?.saved ? "Sparad. Dags att lägga ut." : "Din reel är klar"}
      >
        {made
          ? made.mp4
            ? "En MP4 i full storlek, 1080 × 1920."
            : "Den här webbläsaren gör en filtyp som Instagram och TikTok kanske inte tar emot. Prova en annan webbläsare om det inte går."
          : "Titta en gång till. Tryck på bilden om du vill se en källa."}
      </Say>
      {!!own.length && !made && (
        <label className="mt-3 flex min-h-11 items-start gap-3 text-subhead">
          <input
            type="checkbox"
            checked={p.checked}
            onChange={(e) => p.setChecked(e.target.checked)}
            className="mt-0.5 size-5 shrink-0 accent-[#ff7026]"
          />
          <span>
            Jag har kollat det jag skrivit själv: ”
            {own.map((c) => c.text).join("” och ”")}”
          </span>
        </label>
      )}
      {saving.kind === "failed" && (
        <p role="alert" className="mt-3 text-subhead">
          Videon blev inte klar. Håll sidan öppen och försök igen, eller prova i
          Chrome.
        </p>
      )}
      {made?.saved === false && (
        <p role="alert" className="mt-3 text-subhead">
          Videon sparades inte. Försök igen och godkänn att den sparas.
        </p>
      )}
      {made ? (
        <Next onClick={p.onStore}>
          {made.saved ? "Spara igen" : "Spara i telefonen"}
        </Next>
      ) : (
        <Next disabled={!!own.length && !p.checked} onClick={p.onMake}>
          Gör videofilen
        </Next>
      )}
      <div className="mt-1 text-center">
        <Quiet onClick={p.onCopy}>
          {p.copied ? "Texten är kopierad" : "Kopiera text till inlägget"}
        </Quiet>
      </div>
    </>
  )
}

function Playhead({
  show,
  length,
}: {
  show: React.RefObject<Show | null>
  length: number
}) {
  const [k, setK] = useState(0)
  useEffect(() => {
    const id = setInterval(() => setK((show.current?.t ?? 0) / length), 100)
    return () => clearInterval(id)
  }, [show, length])
  return (
    <div className="mt-4 h-1.5 bg-white/25">
      <div
        className="h-full origin-left bg-[#ff7026]"
        style={{ transform: `scaleX(${k})` }}
      />
    </div>
  )
}

/** On air: the words near the lens, and the reel already around them. */
function Filming({
  camera,
  script,
  onRoll,
  onDone,
  onFailed,
  onLeave,
}: {
  camera: Camera
  script: string
  onRoll: (tick: (u: number) => void) => void
  onDone: (c: Clip) => void
  onFailed: () => void
  onLeave: () => void
}) {
  const [left, setLeft] = useState<number | null>(null)
  const [said, setSaid] = useState(-1)
  const stop = useRef<(() => Promise<Clip>) | null>(null)
  const words = useMemo(() => speak(script), [script])
  const rolling = said >= 0
  const now = useRef<HTMLSpanElement>(null)

  const finish = useCallback(() => {
    const end = stop.current
    stop.current = null
    end?.().then(onDone, onFailed)
  }, [onDone, onFailed])
  const roll = useCallback(() => {
    stop.current = camera.record()
    setSaid(0)
    const long = secondsToSay(script) + 0.6
    onRoll((u) => {
      setSaid(
        Math.max(
          0,
          words.findLastIndex((w) => u >= w.start)
        )
      )
      if (u >= long) finish()
    })
  }, [camera, script, onRoll, words, finish])

  useEffect(() => {
    if (left === null) return
    const id = setTimeout(() => {
      if (left > 1) return setLeft(left - 1)
      setLeft(null)
      roll()
    }, 800)
    return () => clearTimeout(id)
  }, [left, roll])
  useEffect(() => now.current?.scrollIntoView({ block: "center" }), [said])

  return (
    <>
      <div className="absolute inset-x-0 top-0 bg-[#160620]/80 px-4 pt-3 pb-4">
        <p className="max-h-[7.5rem] overflow-hidden text-title2 leading-snug font-bold">
          {words.map((w, i) => (
            <span
              key={i}
              ref={i === said ? now : undefined}
              className={cn(
                rolling && (i <= said ? "text-[#ff7026]" : "text-white")
              )}
            >
              {w.word}{" "}
            </span>
          ))}
        </p>
      </div>
      {left !== null && (
        <p
          key={left}
          aria-live="assertive"
          className="pointer-events-none absolute inset-0 grid animate-in place-items-center text-[11rem] font-black duration-200 zoom-in-150"
        >
          {left}
        </p>
      )}
      <div className="absolute inset-x-0 bottom-0 bg-[#160620] px-4 pt-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] text-center">
        <button
          type="button"
          disabled={left !== null}
          onClick={() => (rolling ? finish() : setLeft(3))}
          aria-label={rolling ? "Stoppa" : "Spela in"}
          className="mx-auto grid size-20 place-items-center rounded-full border-4 border-white"
        >
          <span
            className={cn(
              "bg-[#ff7026] transition-[width,height,border-radius] duration-200",
              rolling ? "size-8 rounded-sm" : "size-15 rounded-full"
            )}
          />
        </button>
        <p className="mt-2 text-subhead">
          {rolling
            ? "Stannar själv när du läst klart"
            : "Läs högt. Grafiken följer med."}
        </p>
        {!rolling && left === null && <Quiet onClick={onLeave}>Tillbaka</Quiet>}
      </div>
    </>
  )
}

/* ---------- Saving to the phone ---------- */

interface Downloads {
  save: (f: { filename: string; data: Blob }) => Promise<unknown>
}
/** True once the file has left the page: shared, or in the downloads. */
async function saveFile(file: File): Promise<boolean> {
  // The prototype's own page isn't allowed to download without asking.
  const host = (
    window as { claude?: { use?: (n: string) => Promise<unknown> } }
  ).claude
  if (host?.use) {
    const d = (await host
      .use("downloads")
      .catch(() => null)) as Downloads | null
    if (!d) return false
    return d.save({ filename: file.name, data: file }).then(
      () => true,
      () => false
    )
  }
  if (
    matchMedia("(pointer: coarse)").matches &&
    navigator.canShare?.({ files: [file] })
  )
    return navigator.share({ files: [file] }).then(
      () => true,
      () => false
    )
  const a = document.createElement("a")
  a.href = URL.createObjectURL(file)
  a.download = file.name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 60_000)
  return true
}
