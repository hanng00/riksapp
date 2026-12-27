/**
 * Film the comment with the script on screen. The film stays in the
 * browser's memory: nothing is uploaded, and nothing is kept on the phone.
 */
import { useCallback, useEffect, useRef, useState } from "react"
import { CircleIcon, SquareIcon } from "lucide-react"

import { Button } from "@workspace/ui/components/button"

import type { Film } from "./Frame"
import { COMMENT, secondsToSay } from "./model"

type Step =
  | { kind: "script" }
  | { kind: "asking" }
  | { kind: "refused" }
  | { kind: "ready" }
  | { kind: "counting"; left: number }
  | { kind: "recording" }
  | { kind: "review"; film: Film }

/** MP4 where the phone can write it, since that is what the apps take. */
const FORMATS = ["video/mp4;codecs=avc1,mp4a.40.2", "video/mp4", "video/webm"]
const format = () =>
  FORMATS.find(
    (f) =>
      typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported(f)
  )

const clamp = (s: number) =>
  Math.round(Math.min(COMMENT.max, Math.max(COMMENT.min, s)) * 10) / 10

export function FilmScreen({
  script,
  onUse,
}: {
  script: string
  onUse: (film: Film) => void
}) {
  const [step, setStep] = useState<Step>({ kind: "script" })
  const [elapsed, setElapsed] = useState(0)
  const [unreadable, setUnreadable] = useState(false)
  const stream = useRef<MediaStream | null>(null)
  const recorder = useRef<MediaRecorder | null>(null)
  const mounted = useRef(true)

  const close = useCallback(() => {
    stream.current?.getTracks().forEach((x) => x.stop())
    stream.current = null
  }, [])
  // Leaving the screen turns the camera off.
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
      const r = recorder.current
      if (r) r.ondataavailable = r.onstop = null
      if (r?.state === "recording") r.stop()
      close()
    }
  }, [close])

  const live = useCallback((v: HTMLVideoElement | null) => {
    if (v && v.srcObject !== stream.current) v.srcObject = stream.current
  }, [])

  const open = async () => {
    setStep({ kind: "asking" })
    try {
      if (!format()) throw new Error("This browser can't record")
      const s = await navigator.mediaDevices.getUserMedia({
        audio: true,
        video: {
          facingMode: "user",
          width: { ideal: 1080 },
          height: { ideal: 1920 },
        },
      })
      if (!mounted.current) return s.getTracks().forEach((x) => x.stop())
      stream.current = s
      setStep({ kind: "ready" })
    } catch {
      if (mounted.current) setStep({ kind: "refused" })
    }
  }

  const record = useCallback(() => {
    const s = stream.current
    if (!s) return
    const r = new MediaRecorder(s, { mimeType: format() })
    const parts: Blob[] = []
    let began = 0
    r.ondataavailable = (e) => parts.push(e.data)
    r.onstart = () => (began = performance.now())
    r.onstop = () => {
      const seconds = clamp((performance.now() - began) / 1000)
      const url = URL.createObjectURL(new Blob(parts, { type: r.mimeType }))
      setStep({ kind: "review", film: { url, seconds } })
    }
    recorder.current = r
    r.start()
    setElapsed(0)
    setStep({ kind: "recording" })
  }, [])

  const counting = step.kind === "counting" ? step.left : null
  useEffect(() => {
    if (counting === null) return
    const id = setTimeout(
      () =>
        counting > 1
          ? setStep({ kind: "counting", left: counting - 1 })
          : record(),
      1000
    )
    return () => clearTimeout(id)
  }, [counting, record])

  const stop = () => {
    if (recorder.current?.state === "recording") recorder.current.stop()
  }
  const recording = step.kind === "recording"
  useEffect(() => {
    if (!recording) return
    const began = performance.now()
    const id = setInterval(() => {
      const s = (performance.now() - began) / 1000
      setElapsed(s)
      if (s >= COMMENT.max) stop()
    }, 100)
    return () => clearInterval(id)
  }, [recording])

  const pick = (file: File | undefined) => {
    if (!file) return
    setUnreadable(false)
    const url = URL.createObjectURL(file)
    const v = document.createElement("video")
    v.preload = "metadata"
    v.onloadedmetadata = () =>
      setStep({
        kind: "review",
        film: {
          url,
          seconds: clamp(
            Number.isFinite(v.duration) ? v.duration : COMMENT.max
          ),
        },
      })
    v.onerror = () => {
      URL.revokeObjectURL(url)
      setUnreadable(true)
    }
    v.src = url
  }

  const again = () => {
    if (step.kind === "review") URL.revokeObjectURL(step.film.url)
    setStep({ kind: stream.current ? "ready" : "script" })
  }

  if (
    step.kind === "script" ||
    step.kind === "asking" ||
    step.kind === "refused"
  )
    return (
      <div className="px-5 pt-5 pb-8">
        <h1 className="font-heading text-title1 font-semibold">
          Säg det högt en gång
        </h1>
        <p className="mt-2 text-subhead text-muted-foreground">
          Texten ligger kvar över bilden när du filmar. Den tar ungefär{" "}
          {secondsToSay(script)} sekunder.
        </p>
        <p className="mt-6 text-title1 leading-tight font-semibold text-balance">
          {script}
        </p>
        {step.kind === "refused" ? (
          <p role="alert" className="mt-8 text-subhead">
            Kameran går inte att öppna här. Tillåt kamera och mikrofon för sidan
            i webbläsaren, eller välj en film du redan har.
          </p>
        ) : (
          <p className="mt-8 text-footnote text-muted-foreground">
            Filmen stannar i din telefon. Inget laddas upp.
          </p>
        )}
        <Button
          className="mt-4 h-12 w-full text-base"
          disabled={step.kind === "asking"}
          onClick={open}
        >
          {step.kind === "asking"
            ? "Väntar på att du tillåter kameran …"
            : step.kind === "refused"
              ? "Försök igen"
              : "Slå på kameran"}
        </Button>
        <label className="mt-2 flex min-h-11 cursor-pointer items-center justify-center text-subhead underline decoration-foreground/30 underline-offset-[3px] focus-within:outline-2">
          Välj en film från telefonen
          <input
            id="reel-film"
            type="file"
            accept="video/*"
            className="sr-only"
            onChange={(e) => pick(e.target.files?.[0])}
          />
        </label>
        {unreadable && (
          <p role="alert" className="text-center text-subhead text-vote-nej">
            Filmen gick inte att läsa. Prova en MP4.
          </p>
        )}
      </div>
    )

  if (step.kind === "review")
    return (
      <div className="flex h-full flex-col bg-black text-white">
        <video
          src={step.film.url}
          controls
          autoPlay
          playsInline
          className="min-h-0 flex-1 object-contain"
        />
        <div className="grid grid-cols-2 gap-3 p-5">
          <button
            type="button"
            onClick={again}
            className="h-12 rounded-lg border border-white/60 text-callout font-medium"
          >
            Ta om
          </button>
          <button
            type="button"
            onClick={() => onUse(step.film)}
            className="h-12 rounded-lg bg-white text-callout font-medium text-black"
          >
            Använd filmen
          </button>
        </div>
      </div>
    )

  return (
    <div className="relative h-full overflow-hidden bg-black text-white">
      <video
        ref={live}
        autoPlay
        muted
        playsInline
        className="absolute inset-0 size-full -scale-x-100 object-cover"
      />
      {/* High up, so the eyes stay near the lens. */}
      <p className="absolute inset-x-0 top-0 bg-black/65 px-5 py-4 text-title2 text-balance">
        {script}
      </p>
      {step.kind === "counting" && (
        <p
          aria-live="assertive"
          className="absolute inset-0 grid place-items-center text-[9rem] font-bold tabular-nums"
        >
          {step.left}
        </p>
      )}
      <div className="absolute inset-x-0 bottom-0 bg-black/65 p-5 text-center">
        {recording ? (
          <>
            <div className="mb-3 h-1.5 bg-white/30">
              <div
                className="h-full bg-white"
                style={{ width: `${(elapsed / COMMENT.max) * 100}%` }}
              />
            </div>
            <button
              type="button"
              onClick={stop}
              className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-lg bg-white text-callout font-medium text-black"
            >
              <SquareIcon className="size-4 fill-current" /> Stoppa,{" "}
              <span className="tabular-nums">{Math.floor(elapsed)}</span> sek
            </button>
          </>
        ) : (
          <button
            type="button"
            disabled={step.kind === "counting"}
            onClick={() => setStep({ kind: "counting", left: 3 })}
            className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-lg bg-white text-callout font-medium text-black disabled:opacity-60"
          >
            <CircleIcon className="size-4 fill-vote-nej stroke-vote-nej" />{" "}
            Spela in
          </button>
        )}
      </div>
    </div>
  )
}
