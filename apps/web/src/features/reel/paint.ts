/**
 * One frame of the reel: a pure function of the draft and the time, so what
 * plays, what a paused frame shows and what a saved file holds are the same.
 */
import {
  LOCKED,
  hookOf,
  shotIndex,
  speak,
  type Draft,
  type Facts,
  type Shot,
  type Spoken,
  type TakeId,
} from "./model"
import {
  ABOUT,
  CLUSTERS,
  CX,
  FLIP,
  H,
  PARTIES,
  RACE,
  SAFE,
  SEATS,
  W,
  chamberFocus,
  clamp,
  dotAt,
  flipCount,
  inOut,
  lerp,
  out,
  raceCount,
  ramp,
  spring,
  towerTops,
  type Palette,
  type RGB,
  type Scene,
  type Stage,
} from "./dots"

const FONT = `"Schibsted Grotesk Variable", "Arial Black", sans-serif`
export const REEL_FONT = FONT

const PLUM: RGB = [34, 11, 46]
const LILAC: RGB = [205, 187, 255]
const ORANGE: RGB = [255, 112, 38]
const CREAM: RGB = [255, 243, 226]
/** No party's colours, and yes and no differ in lightness, not just hue. */
export const PALETTES: Record<TakeId, Palette> = {
  rosten: {
    bg: PLUM,
    ink: CREAM,
    ja: LILAC,
    nej: ORANGE,
    onJa: PLUM,
    onNej: PLUM,
  },
  fragan: {
    bg: ORANGE,
    ink: PLUM,
    ja: CREAM,
    nej: PLUM,
    onJa: PLUM,
    onNej: CREAM,
  },
  felen: {
    bg: LILAC,
    ink: PLUM,
    ja: PLUM,
    nej: [196, 52, 0],
    onJa: LILAC,
    onNej: CREAM,
  },
}
export const css = (c: RGB, a = 1) =>
  `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`

export interface Film {
  image: CanvasImageSource
  width: number
  height: number
  /** The preview while filming is a mirror; the film itself is not. */
  mirror?: boolean
}
export interface Reel {
  draft: Draft
  facts: Facts
  stage: Stage
  shots: Shot[]
  film?: Film
  /** Before the reporter starts talking: the picture without the words. */
  quiet?: boolean
}
type Ctx = CanvasRenderingContext2D

/* ---------- Words ---------- */

/** Text stays clear of the buttons and captions the apps lay on top. */
const LEFT = SAFE.left
const WIDTH = SAFE.right - SAFE.left - 14

const font = (c: Ctx, size: number, weight = 850) => {
  c.font = `${weight} ${size}px ${FONT}`
  c.letterSpacing = `${-size * 0.028}px`
}

/** Breaks a sentence into the lines that fill a poster best. */
export function poster(c: Ctx, text: string, max: number, tall = 370) {
  const words = text.split(/\s+/).filter(Boolean)
  const width = (line: string[]) => {
    font(c, 100)
    return c.measureText(line.join(" ")).width
  }
  let best: { lines: string[]; size: number } = { lines: [text], size: 0 }
  for (let rows = 1; rows <= Math.min(5, words.length); rows++) {
    // The narrowest column that still holds the words in this many rows.
    for (let limit = 200; limit < 4000; limit += 40) {
      const lines: string[][] = [[]]
      for (const w of words) {
        const line = lines.at(-1)!
        if (line.length && width([...line, w]) > limit) lines.push([w])
        else line.push(w)
      }
      if (lines.length > rows) continue
      const widest = Math.max(...lines.map(width))
      const size = Math.min(
        max,
        (WIDTH / widest) * 100,
        tall / (lines.length * 0.96)
      )
      if (size > best.size)
        best = { lines: lines.map((l) => l.join(" ")), size }
      break
    }
  }
  return best
}

interface Slam {
  y: number
  u: number
  at?: number
  step?: number
  color: RGB
  max?: number
  /** Seconds in when the words leave again. */
  gone?: number
  halo?: RGB
}
/** Lines that land one after another, each a little too big at first. */
function slam(c: Ctx, text: string | string[], o: Slam) {
  const { lines, size } = Array.isArray(text)
    ? { lines: text, size: 0 }
    : poster(c, text, o.max ?? 190)
  const { u, at = 0, step = 0.13 } = o
  const leave = o.gone === undefined ? 0 : out(ramp(u, o.gone, 0.22))
  if (leave >= 1) return
  let y = o.y
  lines.forEach((line, i) => {
    font(c, 100)
    const s =
      size || Math.min(o.max ?? 230, (WIDTH / c.measureText(line).width) * 100)
    y += s * 0.9
    const k = ramp(u, at + i * step, 0.3)
    if (k <= 0) return
    const z = lerp(1.5, 1, spring(k))
    c.save()
    c.globalAlpha = clamp(k * 5) * (1 - leave)
    c.translate(LEFT, y - leave * 90)
    c.scale(z, z)
    font(c, s)
    if (o.halo) {
      c.lineJoin = "round"
      c.lineWidth = s * 0.22
      c.strokeStyle = css(o.halo)
      c.strokeText(line, 0, 0)
    }
    c.fillStyle = css(o.color)
    c.fillText(line, 0, 0)
    c.restore()
    y += s * 0.06
  })
  return y
}

interface Line {
  size: number
  color: RGB
  weight?: number
  alpha?: number
  align?: CanvasTextAlign
  /** The ground's colour, for words that lie on top of dots. */
  halo?: RGB
}
function line(c: Ctx, text: string, x: number, y: number, o: Line) {
  if ((o.alpha ?? 1) <= 0) return
  c.save()
  font(c, o.size, o.weight ?? 650)
  c.globalAlpha = o.alpha ?? 1
  c.textAlign = o.align ?? "left"
  if (o.halo) {
    c.lineJoin = "round"
    c.lineWidth = o.size * 0.24
    c.strokeStyle = css(o.halo)
    c.strokeText(text, x, y)
  }
  c.fillStyle = css(o.color)
  c.fillText(text, x, y)
  c.restore()
}
/** Small text in as many rows as it needs. Returns where it ended. */
function small(c: Ctx, text: string, y: number, o: Line) {
  font(c, o.size, o.weight ?? 600)
  const rows: string[] = [""]
  for (const w of text.split(" ")) {
    const next = `${rows.at(-1)} ${w}`.trim()
    if (c.measureText(next).width > WIDTH) rows.push(w)
    else rows[rows.length - 1] = next
  }
  rows.forEach((r, i) => line(c, r, LEFT, y + i * o.size * 1.18, o))
  return y + rows.length * o.size * 1.18
}

/* ---------- The words while someone talks ---------- */

const bare = (w: string) => w.toLowerCase().replace(/[^\p{L}\d–-]/gu, "")
const sideOf = (w: string): "Ja" | "Nej" | null =>
  /^ja(-|$)/.test(bare(w)) ? "Ja" : /^nej(-|$)/.test(bare(w)) ? "Nej" : null

/** Whose side the words are on right now, easing in and out. */
export function cueAt(words: Spoken[], u: number): Scene["cue"] {
  const at = words.findLastIndex((w) => sideOf(w.word) && u >= w.start)
  if (at < 0) return { side: null, k: 0 }
  const start = words[at]!.start
  // The side holds until its sentence is over.
  const stop =
    words.slice(at).find((w) => /[.?!]$/.test(w.word))?.end ?? words.at(-1)!.end
  return {
    side: sideOf(words[at]!.word),
    k: out(ramp(u, start, 0.35)) * (1 - inOut(ramp(u, stop, 0.4))),
  }
}

/** Groups of words short enough to read at a glance. */
export function phrases(words: Spoken[]) {
  const all: Spoken[][] = [[]]
  for (const w of words) {
    const now = all.at(-1)!
    const chars = now.reduce((n, x) => n + x.word.length + 1, 0)
    const ended = now.length > 0 && /[.?!:,]$/.test(now.at(-1)!.word)
    if (now.length && (ended || chars + w.word.length > 17)) all.push([w])
    else now.push(w)
  }
  return all.filter((p) => p.length)
}

function captions(c: Ctx, words: Spoken[], u: number, p: Palette) {
  const all = phrases(words)
  const now = all.findLast((x) => u >= x[0]!.start - 0.06)
  if (!now || u < now[0]!.start - 0.06 || u > words.at(-1)!.end + 0.5) return
  const text = now.map((w) => w.word).join(" ")
  const digits = /\d/.test(text)
  font(c, 100)
  const size = Math.min(
    digits ? 210 : 138,
    (WIDTH / c.measureText(text).width) * 100
  )
  const pop = lerp(1.18, 1, spring(ramp(u, now[0]!.start - 0.06, 0.28)))
  const ground = p.bg
  const idle = p.ink
  c.save()
  c.translate(LEFT + WIDTH / 2, 1205)
  c.scale(pop, pop)
  font(c, size)
  c.lineJoin = "round"
  const total = c.measureText(text).width
  let x = -total / 2
  // First the ground under every word, then the words.
  c.strokeStyle = css(ground)
  c.lineWidth = size * 0.3
  c.strokeText(text, x, 0)
  now.forEach((w, i) => {
    const said = u >= w.start
    const side = sideOf(w.word)
    const color =
      side === "Ja"
        ? p.ja
        : side === "Nej"
          ? p.nej
          : /\d/.test(w.word)
            ? p.ja
            : idle
    c.globalAlpha = said ? 1 : 0.45
    c.fillStyle = css(said ? color : idle)
    c.fillText(w.word, x, 0)
    x =
      -total / 2 +
      c.measureText(
        now
          .slice(0, i + 1)
          .map((v) => v.word)
          .join(" ") + " "
      ).width
  })
  c.restore()
}

/* ---------- The words of each shot ---------- */

function towers(
  c: Ctx,
  kind: "race" | "flip",
  u: number,
  n: { ja: number; nej: number },
  p: Palette
) {
  const at = towerTops(kind, u)
  const size = 92 * at.z
  const hit = kind === "race" ? ramp(u, RACE.hit, 0.45) : 1
  const bump =
    kind === "race" && u > RACE.hit ? 1 + 0.35 * (1 - spring(hit)) : 1
  // Room for the last vote to land between the tower and its number.
  const y = at.y - 44 * at.z
  line(c, String(n.ja), at.ja, y, {
    size: size * bump,
    color: p.ja,
    weight: 900,
    align: "center",
    halo: p.bg,
  })
  line(c, String(n.nej), at.nej, y, {
    size,
    color: p.nej,
    weight: 900,
    align: "center",
    halo: p.bg,
  })
  line(c, "Ja", at.ja, y - size * 0.86, {
    size: size * 0.36,
    color: p.ja,
    align: "center",
    halo: p.bg,
  })
  line(c, "Nej", at.nej, y - size * 0.86, {
    size: size * 0.36,
    color: p.nej,
    align: "center",
    halo: p.bg,
  })
}

function words(
  c: Ctx,
  r: Reel,
  at: number,
  u: number,
  p: Palette,
  spoken: Spoken[]
) {
  const { draft, facts, shots } = r
  const shot = shots[at]!
  const long = shot.end - shot.start
  const hook = hookOf(draft)
  // The first frame is the cover: its words are already there.
  const opening = at === 0
  // What it is about, for whoever scrolls in halfway.
  if (["race", "seats", "flip"].includes(shot.kind))
    line(c, LOCKED.topic, LEFT, 290, {
      size: 42,
      color: p.ink,
      weight: 750,
      halo: p.bg,
    })
  switch (shot.kind) {
    case "race": {
      towers(c, "race", u, raceCount(u), p)
      if (opening)
        slam(c, hook, {
          y: 320,
          u: u + 0.4,
          color: p.ink,
          gone: RACE.level + 0.1,
          halo: p.bg,
        })
      slam(c, ["En röst."], {
        y: 325,
        u,
        at: RACE.hit + 0.08,
        color: p.ink,
        max: 260,
      })
      break
    }
    case "ask":
      slam(c, hook, { y: 320, u: u + 0.4, color: p.ink })
      break
    case "seats": {
      const f = chamberFocus(r.stage, u)
      const m = facts.members.filter((x) => x.counted !== x.meant)[f.j]!
      const k = SEATS.each * f.j
      const shown =
        ramp(u, k + (f.j ? 0.2 : -0.3), 0.15) *
        (1 - ramp(u, SEATS.wide - 0.05, 0.2))
      slam(c, hook, {
        y: 320,
        u: u + 0.4,
        color: p.ink,
        gone: SEATS.wide - 0.05,
        halo: p.bg,
      })
      const label = {
        color: p.ink,
        alpha: shown,
        align: "center" as const,
        halo: p.bg,
      }
      const verb =
        m.counted === "Avstår"
          ? "Räknad som avstår"
          : `Räknad som ${m.counted.toLowerCase()}`
      line(c, m.party, CX, 1090, { ...label, size: 140, weight: 900 })
      line(c, verb, CX, 1165, { ...label, size: 62 })
      line(c, `Menade ${m.meant.toLowerCase()}`, CX, 1235, {
        ...label,
        size: 62,
        weight: 850,
      })
      slam(c, "Vände det beslutet?", {
        y: 320,
        u,
        at: SEATS.wide + 0.1,
        color: p.ink,
        halo: p.bg,
      })
      break
    }
    case "flip": {
      towers(c, "flip", u, flipCount(facts, u, FLIP.at), p)
      slam(c, ["Nej.", "Samma utfall."], {
        y: 320,
        u,
        at: FLIP.at + 1.35,
        color: p.ink,
      })
      break
    }
    case "about": {
      const y = slam(c, LOCKED.about, {
        y: 285,
        u,
        at: 0.28,
        step: 0.2,
        color: p.onJa,
        max: 118,
      })!
      const later = (s: number) => out(ramp(u, s, 0.3))
      small(c, LOCKED.aboutNote, y + 56, {
        size: 54,
        color: p.onJa,
        weight: 750,
        alpha: later(1.3),
      })
      small(c, LOCKED.law, y + 116, {
        size: 40,
        color: p.onJa,
        alpha: later(2.1),
      })
      break
    }
    case "parties": {
      const n = flipCount(facts, u, PARTIES.home)
      const fixing = u > PARTIES.home - 0.5
      slam(c, ["Så röstade partierna"], {
        y: 275,
        u,
        at: 0.15,
        color: p.ink,
        max: 130,
        gone: PARTIES.home - 0.7,
      })
      if (fixing)
        slam(c, ["Fyra röster blev fel"], {
          y: 275,
          u,
          at: PARTIES.home - 0.45,
          color: p.ink,
          max: 130,
          gone: PARTIES.home + 1.25,
        })
      slam(c, ["Samma utfall ändå"], {
        y: 275,
        u,
        at: PARTIES.home + 1.5,
        color: p.ink,
        max: 130,
      })
      const k = out(ramp(u, 0.35, 0.3))
      const count = {
        size: 104,
        weight: 900,
        alpha: k,
        align: "center" as const,
      }
      line(c, `Ja ${n.ja}`, 290, 510, { ...count, color: p.ja })
      line(c, `Nej ${n.nej}`, 640, 510, { ...count, color: p.nej })
      for (const [party, at] of Object.entries(CLUSTERS))
        line(c, party, at.side === "Ja" ? 104 : 806, at.y + 20, {
          size: 58,
          color: p.ink,
          weight: 800,
          alpha: k,
          align: "center",
        })
      break
    }
    case "comment": {
      if (!r.quiet) captions(c, spoken, u, p)
      const k = out(ramp(u, 0.3, 0.35)) * (1 - ramp(u, long - 0.2, 0.2))
      const by = [draft.reporter.trim(), draft.newsroom.trim()].filter(Boolean)
      if (by[0])
        line(c, by[0], LEFT, 318, {
          size: 58,
          weight: 850,
          color: p.ink,
          halo: p.bg,
          alpha: k,
        })
      if (by[1])
        line(c, by[1], LEFT, 376, {
          size: 44,
          color: p.ink,
          halo: p.bg,
          alpha: k,
        })
      break
    }
    case "end": {
      const y = slam(c, LOCKED.end, {
        y: 470,
        u,
        at: 0.3,
        step: 0.12,
        color: p.ink,
        max: 185,
      })!
      const k = out(ramp(u, 0.75, 0.3))
      const next = small(c, LOCKED.endNote, y + 66, {
        size: 42,
        color: p.ink,
        weight: 700,
        alpha: k,
      })
      small(
        c,
        `Källa: Riksdagen, 2026/27:SoU3${draft.newsroom.trim() ? `. ${draft.newsroom.trim()}` : ""}`,
        next + 12,
        { size: 36, color: p.ink, alpha: k * 0.8 }
      )
      break
    }
  }
}

/* ---------- The frame ---------- */

function cover(c: Ctx, f: Film) {
  const k = Math.max(W / f.width, H / f.height)
  c.save()
  if (f.mirror) {
    c.translate(W, 0)
    c.scale(-1, 1)
  }
  c.drawImage(
    f.image,
    (W - f.width * k) / 2,
    (H - f.height * k) / 2,
    f.width * k,
    f.height * k
  )
  c.restore()
}

/** What fills the screen behind the dots during a shot. */
function ground(c: Ctx, kind: Shot["kind"], r: Reel, p: Palette) {
  c.fillStyle = css(kind === "about" ? p.ja : p.bg)
  c.fillRect(0, 0, W, H)
  if (kind !== "comment" || !r.film) return
  cover(c, r.film)
  // The words need something to stand on, whatever is behind the reporter.
  const g = c.createLinearGradient(0, 0, 0, H)
  g.addColorStop(0, css(PLUM, 0.45))
  g.addColorStop(0.22, css(PLUM, 0))
  g.addColorStop(0.55, css(PLUM, 0))
  g.addColorStop(1, css(PLUM, 0.6))
  c.fillStyle = g
  c.fillRect(0, 0, W, H)
}
const groundOf = (s: Shot, filmed: boolean) =>
  s.kind === "about"
    ? "about"
    : s.kind === "comment" && filmed
      ? "film"
      : "plain"

export function paint(c: Ctx, r: Reel, t: number) {
  const { shots, stage } = r
  const palette = PALETTES[r.draft.take]
  const at = shotIndex(shots, t)
  const shot = shots[at]!
  const before = shots[at - 1]
  const u = t - shot.start
  const spoken = speak(r.draft.script)
  const talk = shots.find((s) => s.kind === "comment")
  const scene: Scene = {
    stage,
    palette,
    filmed: !!r.film,
    cue:
      talk && !r.quiet ? cueAt(spoken, t - talk.start) : { side: null, k: 0 },
  }
  const dots = stage.seat.map((_, i) => dotAt(i, shots, at, t, scene))
  const last = stage.seat.findIndex((s) => s.race.last)

  // A new ground opens out of one vote, and closes into one again.
  const opens =
    !!before && groundOf(before, !!r.film) !== groundOf(shot, !!r.film)
  const k = opens ? ramp(u, 0, 0.5) : 1
  if (k < 1) {
    const d = dots[last]!
    const x = clamp(d.x, 100, W - 100)
    const y = clamp(d.y, 100, H - 100)
    const far = Math.hypot(Math.max(x, W - x), Math.max(y, H - y))
    const grows = shot.kind === "about" || (shot.kind === "comment" && r.film)
    const [under, over] = grows ? [before!, shot] : [shot, before!]
    ground(c, under.kind, r, palette)
    c.save()
    c.beginPath()
    c.arc(x, y, far * (grows ? k * k * k : 1 - out(k)), 0, 7)
    c.clip()
    ground(c, over.kind, r, palette)
    c.restore()
  } else ground(c, shot.kind, r, palette)

  // Same-coloured dots in one stroke; the few that differ, one by one.
  for (const d of dots) {
    if (d.a <= 0.01 || d.r <= 0.3) continue
    if (d.x < -d.r || d.x > W + d.r || d.y < -d.r || d.y > H + d.r) continue
    c.globalAlpha = d.a
    c.fillStyle = css(d.c)
    c.beginPath()
    c.arc(d.x, d.y, d.r, 0, 7)
    c.fill()
  }
  c.globalAlpha = 1
  // The towers sink into the ground where the apps write the post's text.
  if (shot.kind === "race" || shot.kind === "flip") {
    const g = c.createLinearGradient(0, 1380, 0, 1640)
    g.addColorStop(0, css(palette.bg, 0))
    g.addColorStop(1, css(palette.bg, 0.85 * (before ? ramp(u, 0, 0.5) : 1)))
    c.fillStyle = g
    c.fillRect(0, 1380, W, H - 1380)
  }
  rings(c, r, at, u, dots, palette, last)
  words(c, r, at, u, palette, spoken)
}

function rings(
  c: Ctx,
  r: Reel,
  at: number,
  u: number,
  dots: { x: number; y: number; r: number }[],
  p: Palette,
  last: number
) {
  const kind = r.shots[at]!.kind
  const ring = (x: number, y: number, radius: number, a: number, w = 7) => {
    c.globalAlpha = a
    c.strokeStyle = css(p.ink)
    c.lineWidth = w
    c.beginPath()
    c.arc(x, y, radius, 0, 7)
    c.stroke()
    c.globalAlpha = 1
  }
  // The last vote lands: a ring runs out over everything.
  if (kind === "race" && u > RACE.hit && u < RACE.hit + 0.7) {
    const k = ramp(u, RACE.hit, 0.7)
    const d = dots[last]!
    ring(d.x, d.y, 40 + out(k) * 1100, (1 - k) * 0.9, 26 * (1 - k) + 2)
  }
  if (kind === "about" && u > ABOUT.sharp) {
    const k = ramp(u, ABOUT.sharp, 0.45)
    c.strokeStyle = css(p.onJa)
    c.lineWidth = 12
    c.beginPath()
    c.arc(ABOUT.x, ABOUT.y, ABOUT.r, -1.57, -1.57 + 6.284 * inOut(k))
    c.stroke()
  }
  if (kind !== "parties" && kind !== "seats" && kind !== "flip") return
  r.stage.seat.forEach((s, i) => {
    if (s.fix < 0) return
    if (
      kind === "seats" &&
      u < SEATS.wide &&
      s.fix > chamberFocus(r.stage, u).j
    )
      return
    const beat = (u * 1.7 + s.fix * 0.13) % 1
    const d = dots[i]!
    ring(
      d.x,
      d.y,
      d.r * (1.35 + beat * 0.7),
      ramp(u, 0.4, 0.3) * (1 - beat) + 0.15,
      6
    )
  })
}
