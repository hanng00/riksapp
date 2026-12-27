/** The reel, playing: tap to pause, tap a part of the template to go there. */
import { useEffect, useRef, useState } from "react"
import { PauseIcon, PlayIcon } from "lucide-react"

import { ReelFrame, type Film } from "./Frame"
import {
  lengthOf,
  sceneAt,
  type Draft,
  type Facts,
  type Scene,
  type SceneId,
} from "./model"

export function ReelPlayer({
  scenes,
  draft,
  facts,
  film,
  from,
  autoPlay = false,
}: {
  scenes: Scene[]
  draft: Draft
  facts: Facts
  film: Film | null
  /** Open at this scene rather than at the start. */
  from?: SceneId
  autoPlay?: boolean
}) {
  const length = lengthOf(scenes)
  const [t, setT] = useState(
    () => scenes.find((s) => s.id === from)?.start ?? 0
  )
  const [playing, setPlaying] = useState(
    () =>
      autoPlay && !window.matchMedia("(prefers-reduced-motion: reduce)").matches
  )
  const last = useRef(0)

  useEffect(() => {
    if (!playing) return
    let id = requestAnimationFrame(function first(now) {
      last.current = now
      id = requestAnimationFrame(tick)
    })
    function tick(now: number) {
      // A tab that was asleep picks up where it was, not where it would be.
      const dt = Math.min(0.1, (now - last.current) / 1000)
      last.current = now
      setT((was) => Math.min(length, was + dt))
      id = requestAnimationFrame(tick)
    }
    return () => cancelAnimationFrame(id)
  }, [playing, length])

  const ended = t >= length
  const running = playing && !ended
  const toggle = () => {
    if (ended) setT(0)
    setPlaying(!running)
  }
  const current = sceneAt(scenes, t)
  return (
    <div>
      <button
        type="button"
        onClick={toggle}
        aria-label={running ? "Pausa reelen" : "Spela reelen"}
        className="relative mx-auto block w-[min(100%,calc((100svh-23rem)*9/16))] min-w-[210px] text-left"
      >
        <ReelFrame
          t={t}
          scenes={scenes}
          draft={draft}
          facts={facts}
          film={film}
          playing={running}
        />
        {!running && (
          <span className="absolute inset-x-0 bottom-[6%] grid place-items-center">
            <span className="grid size-14 place-items-center rounded-full bg-background text-foreground outline outline-foreground">
              <PlayIcon className="ml-1 size-6 fill-current" />
            </span>
          </span>
        )}
      </button>
      <div className="mt-3 flex items-center gap-2">
        <button
          type="button"
          onClick={toggle}
          aria-label={running ? "Pausa" : "Spela"}
          className="-ml-2.5 grid size-11 shrink-0 place-items-center"
        >
          {running ? (
            <PauseIcon className="size-5 fill-current" />
          ) : (
            <PlayIcon className="size-5 fill-current" />
          )}
        </button>
        <ol className="flex min-w-0 flex-1 gap-1">
          {scenes.map((s) => {
            const share = Math.min(
              1,
              Math.max(0, (t - s.start) / (s.end - s.start))
            )
            return (
              <li key={s.id} style={{ flexGrow: s.end - s.start }}>
                <button
                  type="button"
                  aria-label={`Gå till ${s.label}, ${s.start} sekunder in`}
                  onClick={() => setT(s.start)}
                  className="flex h-11 w-full items-center"
                >
                  <span className="h-1.5 w-full bg-border">
                    <span
                      className="block h-full bg-foreground"
                      style={{ width: `${share * 100}%` }}
                    />
                  </span>
                </button>
              </li>
            )
          })}
        </ol>
      </div>
      <p className="flex justify-between gap-3 text-footnote">
        <span className="font-semibold">{current.label}</span>
        <span className="text-muted-foreground tabular-nums">
          {Math.floor(t)} av {Math.round(length)} sekunder
        </span>
      </p>
    </div>
  )
}
