/**
 * One frame of the reel at a given second: a 1080×1920 picture drawn only
 * from the draft, the facts and the time. No clock and no state in here, so
 * the same scenes can be handed to a video renderer later.
 *
 * Sizes are in the picture's own pixels (px), scaled to the frame's width.
 * Words stay clear of the top, bottom and right edge, where TikTok,
 * Instagram and YouTube put their own buttons and captions.
 */
import { memo, useEffect, useRef, type CSSProperties } from "react"

import { party } from "@/lib/riksdag"
import { Hemicycle } from "@/features/v2/Hemicycle"

import {
  captionAt,
  correctionLine,
  LOCKED,
  sceneAt,
  type Draft,
  type Facts,
  type Scene,
} from "./model"

export interface Film {
  url: string
  seconds: number
}

const px = (n: number) => `${n / 10.8}cqw`
const type = (size: number, weight = 800, line = 1.04): CSSProperties => ({
  fontSize: px(size),
  fontWeight: weight,
  lineHeight: line,
  letterSpacing: size > 80 ? "-0.03em" : "-0.01em",
})

/** 0 before `at`, 1 once `over` seconds have passed, eased out. */
const ease = (t: number, at: number, over = 0.35) => {
  const x = Math.min(1, Math.max(0, (t - at) / over))
  return 1 - Math.pow(1 - x, 3)
}
const enter = (k: number): CSSProperties => ({
  opacity: k,
  transform: `translateY(${px((1 - k) * 60)})`,
})

const SAFE: CSSProperties = {
  position: "absolute",
  top: px(230),
  bottom: px(400),
  left: px(72),
  right: px(120),
  display: "flex",
  flexDirection: "column",
}

const Chamber = memo(function Chamber({ facts }: { facts: Facts }) {
  return (
    <div className="[&_svg]:h-auto [&_svg]:w-full">
      <Hemicycle point={facts.point} labels={false} />
    </div>
  )
})

export function ReelFrame({
  t,
  scenes,
  draft,
  facts,
  film,
  playing = false,
}: {
  t: number
  scenes: Scene[]
  draft: Draft
  facts: Facts
  film: Film | null
  playing?: boolean
}) {
  const scene = sceneAt(scenes, t)
  const u = t - scene.start
  const dark = scene.id !== "votes"
  const comment = scenes.find((s) => s.id === "comment")!
  return (
    <div
      className="relative aspect-[9/16] w-full overflow-hidden outline outline-border"
      style={{ containerType: "inline-size" }}
    >
      <div
        className="absolute inset-0"
        style={{
          backgroundColor: dark ? draft.color : "var(--card)",
          color: dark ? "#fff" : "var(--foreground)",
        }}
      >
        {film && (
          <FilmLayer
            film={film}
            at={t - comment.start}
            shown={scene.id === "comment"}
            playing={playing}
          />
        )}
        {scene.id === "hook" && <Hook u={u} draft={draft} facts={facts} />}
        {scene.id === "about" && <About u={u} />}
        {scene.id === "votes" && <Votes u={u} facts={facts} />}
        {scene.id === "comment" && (
          <Comment
            u={u}
            seconds={scene.end - scene.start}
            draft={draft}
            filmed={film !== null}
          />
        )}
        {scene.id === "next" && <Next u={u} draft={draft} />}
      </div>
    </div>
  )
}

/** Readable from the very first frame: that is also the reel's cover. */
function Hook({ u, draft, facts }: { u: number; draft: Draft; facts: Facts }) {
  const punch = 1 + 0.06 * (1 - ease(u, 0, 0.5))
  const big: CSSProperties = {
    ...type(430, 800, 0.84),
    letterSpacing: "-0.055em",
    transform: `scale(${punch})`,
    transformOrigin: "left center",
    fontVariantNumeric: "tabular-nums",
  }
  return (
    <div style={{ ...SAFE, justifyContent: "center", gap: px(70) }}>
      {draft.hook === "siffran" && (
        <div style={big}>
          {facts.ja}
          <br />
          {facts.nej}
        </div>
      )}
      {draft.hook === "ovantat" && (
        <div style={{ ...big, fontSize: px(700) }}>{facts.meant.members}</div>
      )}
      <p
        className="break-words"
        style={type(draft.hook === "fragan" ? 172 : 112, 800, 1)}
      >
        {draft.hookText}
      </p>
    </div>
  )
}

function About({ u }: { u: number }) {
  return (
    <div style={{ ...SAFE, justifyContent: "center", gap: px(64) }}>
      <p style={{ ...type(98, 800, 1.06), ...enter(ease(u, 0)) }}>
        {LOCKED.about}
      </p>
      <p style={{ ...type(50, 500, 1.25), ...enter(ease(u, 1.3)) }}>
        {LOCKED.aboutNote}
      </p>
    </div>
  )
}

function Votes({ u, facts }: { u: number; facts: Facts }) {
  const side = (vote: "Ja" | "Nej", total: number, at: number) => (
    <div style={{ flex: 1, ...enter(ease(u, at)) }}>
      <p
        style={{ ...type(48, 700), color: `var(--vote-${vote.toLowerCase()})` }}
      >
        {vote}
      </p>
      <p
        style={{ ...type(218, 800, 0.95), fontVariantNumeric: "tabular-nums" }}
      >
        {total}
      </p>
      <ul style={{ marginTop: px(22) }}>
        {facts.point.byParty
          .filter((p) => p[vote] > 0)
          .sort((a, b) => b[vote] - a[vote])
          .map((p) => (
            <li
              key={p.party}
              className="flex items-center"
              style={{ ...type(46, 600, 1.3), gap: px(16) }}
            >
              <span
                className="rounded-full"
                style={{
                  width: px(28),
                  height: px(28),
                  backgroundColor: party(p.party).color,
                }}
              />
              <span style={{ width: px(84) }}>{p.party}</span>
              <span className="tabular-nums">{p[vote]}</span>
            </li>
          ))}
      </ul>
    </div>
  )
  return (
    <div style={{ ...SAFE, justifyContent: "space-between" }}>
      <p style={type(70)}>Ska lagen förtydligas?</p>
      <Chamber facts={facts} />
      <div className="flex" style={{ gap: px(40) }}>
        {side("Ja", facts.ja, 0.3)}
        {side("Nej", facts.nej, 0.7)}
      </div>
      <p style={{ ...type(40, 500, 1.25), ...enter(ease(u, 2.4)) }}>
        {correctionLine(facts)}
      </p>
    </div>
  )
}

function Comment({
  u,
  seconds,
  draft,
  filmed,
}: {
  u: number
  seconds: number
  draft: Draft
  filmed: boolean
}) {
  const line = captionAt(draft.script, u, seconds)
  return (
    <>
      {!filmed && (
        <p
          className="absolute"
          style={{
            top: px(230),
            left: px(72),
            border: `${px(3)} dashed currentColor`,
            padding: `${px(18)} ${px(28)}`,
            ...type(42, 600),
          }}
        >
          Här kommer din film
        </p>
      )}
      <div style={{ ...SAFE, justifyContent: "flex-end", gap: px(44) }}>
        {line && (
          <p
            style={
              filmed
                ? {
                    ...type(82, 800, 1.24),
                    // A strip behind each line, so it reads on any picture.
                    display: "inline",
                  }
                : type(112, 800, 1.04)
            }
          >
            <span
              style={
                filmed
                  ? {
                      backgroundColor: "#000c",
                      boxDecorationBreak: "clone",
                      WebkitBoxDecorationBreak: "clone",
                      padding: `${px(6)} ${px(20)}`,
                    }
                  : undefined
              }
            >
              {line}
            </span>
          </p>
        )}
        <p
          className="self-start"
          style={{
            backgroundColor: filmed ? draft.color : "transparent",
            padding: filmed ? `${px(14)} ${px(22)}` : 0,
            ...type(46, 700, 1.2),
          }}
        >
          {draft.reporter || "Ditt namn"}
          <br />
          <span style={{ fontWeight: 500 }}>
            {draft.newsroom || "Din redaktion"}
          </span>
        </p>
      </div>
    </>
  )
}

function Next({ u, draft }: { u: number; draft: Draft }) {
  return (
    <div style={{ ...SAFE, justifyContent: "space-between" }}>
      <p style={type(64, 800)}>{draft.newsroom || "Din redaktion"}</p>
      <div className="flex flex-col" style={{ gap: px(44) }}>
        <p style={{ ...type(140, 800, 1), ...enter(ease(u, 0, 0.25)) }}>
          {LOCKED.next}
        </p>
        <p style={type(54, 500, 1.25)}>{LOCKED.nextNote}</p>
      </div>
      <p style={type(36, 500, 1.3)}>
        Källa: riksdagen, SoU3 punkt 2,
        <br />
        25 november 2026
      </p>
    </div>
  )
}

/** The reporter's film, kept in step with the reel's own clock. */
function FilmLayer({
  film,
  at,
  shown,
  playing,
}: {
  film: Film
  at: number
  shown: boolean
  playing: boolean
}) {
  const ref = useRef<HTMLVideoElement>(null)
  const run = shown && playing
  useEffect(() => {
    const v = ref.current
    if (!v) return
    if (!run) {
      v.pause()
      return
    }
    // Without a tap first, browsers only play it silent.
    v.play().catch(() => {
      v.muted = true
      v.play().catch(() => {})
    })
  }, [run])
  // Follow the reel when it is paused, or when the two have drifted apart.
  useEffect(() => {
    const v = ref.current
    const want = Math.min(film.seconds, Math.max(0, at))
    if (v && Math.abs(v.currentTime - want) > (run ? 0.4 : 0.05))
      v.currentTime = want
  }, [at, run, film.seconds])
  return (
    <video
      ref={ref}
      src={film.url}
      playsInline
      preload="auto"
      className="absolute inset-0 size-full object-cover"
      style={{ opacity: shown ? 1 : 0 }}
    />
  )
}
