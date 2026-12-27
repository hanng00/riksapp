/**
 * Where all 349 votes are at any moment. Every shot is a formation: a pure
 * function from a member and the seconds into the shot to a dot on screen,
 * camera included. Between two shots each dot flies from one to the other,
 * so the reel is one unbroken movement and never cuts to a new slide.
 */
import type { Facts, Shot, ShotKind, Vote } from "./model"

export const W = 1080
export const H = 1920
/**
 * Where words can stand: inside the margins TikTok, Reels and Shorts lay
 * their buttons and texts over. The apps only give numbers for ads, so this
 * is the strictest of those: 288 px at the top, 672 at the bottom and 192
 * on the right. Dots may run under the buttons; words may not.
 */
export const SAFE = { left: 60, right: 888, top: 240, bottom: 1248 }
/** The middle of that, which is what the pictures are centred on. */
export const CX = 474

export type RGB = readonly [number, number, number]
export interface Palette {
  bg: RGB
  ink: RGB
  ja: RGB
  nej: RGB
  /** Text on the yes colour. */
  onJa: RGB
  onNej: RGB
}
export interface Dot {
  x: number
  y: number
  r: number
  a: number
  c: RGB
}

export const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x))
export const lerp = (a: number, b: number, k: number) => a + (b - a) * k
export const mix = (a: RGB, b: RGB, k: number): RGB => [
  lerp(a[0], b[0], k),
  lerp(a[1], b[1], k),
  lerp(a[2], b[2], k),
]
/** Progress from `at` over `dur` seconds. */
export const ramp = (u: number, at: number, dur: number) =>
  clamp((u - at) / dur)
export const out = (k: number) => 1 - Math.pow(1 - k, 3)
export const inOut = (k: number) =>
  k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2
/** Overshoots a little and settles, for things that land. */
export const spring = (k: number) =>
  k >= 1 ? 1 : 1 - Math.exp(-6 * k) * Math.cos(9 * k)

/** A fixed random number for a dot: the same reel every time it plays. */
export const noise = (i: number, salt = 0) => {
  const s = Math.sin(i * 127.1 + salt * 311.7) * 43758.5453
  return s - Math.floor(s)
}

/* ---------- The race: two towers, five wide ---------- */

const PITCH = 34
const BASE = 1600
const TOWER = { Ja: 412, Nej: 668 }
export const RACE = { level: 2.35, drop: 3.05, hit: 3.4 }

const slot = (side: "Ja" | "Nej", n: number) => ({
  x: TOWER[side] + ((n % 5) - 2) * PITCH,
  y: BASE - Math.floor(n / 5) * PITCH,
})
/** 155 is exactly 31 rows of five, so vote 156 stands alone on top. */
const TOP = slot("Ja", 154).y
const CROWN = { x: TOWER.Ja, y: TOP - PITCH }

/* ---------- Everything that doesn't change while it plays ---------- */

export interface Stage {
  facts: Facts
  /** Each member's place in the race, in the parties and so on. */
  seat: {
    race: { side: Vote; n: number; arrives: number; last: boolean }
    flip: { from: number; to: number }
    party: { from: XY; to: XY }
    chamber: { x: number; z: number; h: number }
    question: XY
    person: XY
    /** Which of the four corrections, or -1. */
    fix: number
  }[]
}
interface XY {
  x: number
  y: number
}

const spiral = (n: number, step = 14): XY => {
  const a = n * 2.39996
  return {
    x: Math.cos(a) * step * Math.sqrt(n),
    y: Math.sin(a) * step * Math.sqrt(n),
  }
}
export const CLUSTERS: Record<string, XY & { side: "Ja" | "Nej" }> = {
  S: { x: 290, y: 690, side: "Ja" },
  V: { x: 290, y: 910, side: "Ja" },
  C: { x: 290, y: 1065, side: "Ja" },
  MP: { x: 290, y: 1210, side: "Ja" },
  M: { x: 620, y: 680, side: "Nej" },
  SD: { x: 620, y: 905, side: "Nej" },
  KD: { x: 620, y: 1085, side: "Nej" },
  L: { x: 620, y: 1215, side: "Nej" },
}
/** Where the four stand before they go home: among the other side. */
const ASTRAY: Record<string, XY> = {
  "SD:Ja": { x: 440, y: 820 },
  "V:Nej": { x: 505, y: 800 },
  "MP:Nej": { x: 500, y: 1010 },
  "MP:Avstår": { x: 455, y: 1140 },
}

/** Dots spread evenly over a drawn shape, read off a small canvas. */
function shape(n: number, paint: (c: CanvasRenderingContext2D) => void): XY[] {
  const k = 6
  const w = W / k
  const h = H / k
  const canvas = document.createElement("canvas")
  canvas.width = w
  canvas.height = h
  const c = canvas.getContext("2d", { willReadFrequently: true })!
  c.scale(1 / k, 1 / k)
  paint(c)
  const px = c.getImageData(0, 0, w, h).data
  const inside = (x: number, y: number) =>
    x >= 0 &&
    y >= 0 &&
    x < W &&
    y < H &&
    px[(Math.floor(y / k) * w + Math.floor(x / k)) * 4 + 3]! > 128
  // The widest hexagon grid that still has room for everyone.
  let best: XY[] = []
  for (let step = 90; step > 10; step -= 0.5) {
    best = []
    for (let row = 0; row * step * 0.866 < H; row++)
      for (let x = (row % 2) * (step / 2); x < W; x += step) {
        const y = row * step * 0.866
        if (inside(x, y)) best.push({ x, y })
      }
    if (best.length >= n) break
  }
  // Drop the surplus evenly rather than from the end.
  const every = best.length / n
  return Array.from({ length: n }, (_, i) => best[Math.floor(i * every)]!)
}

export function stageOf(facts: Facts, font: string): Stage {
  const ms = facts.members
  const n = ms.length
  const isFix = (i: number) => ms[i]!.counted !== ms[i]!.meant

  // Race order: neck and neck to 155 each, in no party's favour.
  const by = (v: Vote) =>
    ms.map((_, i) => i).filter((i) => ms[i]!.counted === v)
  const shuffled = (is: number[]) =>
    [...is].sort((a, b) => noise(a, 3) - noise(b, 3))
  // The one on top is not one of the four, nor any party's hero: just last.
  const jaRace = shuffled(by("Ja"))
  const lastAt = jaRace.findLastIndex((i) => !isFix(i))
  jaRace.push(...jaRace.splice(lastAt, 1))
  const nejRace = shuffled(by("Nej"))
  // For the flip, the four stand outermost, so nobody else has to move.
  const outer = (is: number[]) =>
    [...is].sort((a, b) => Number(isFix(a)) - Number(isFix(b)))
  const jaFlip = outer(by("Ja"))
  const nejFlip = outer(by("Nej"))
  const stayJa = jaFlip.filter((i) => !isFix(i)).length
  const stayNej = nejFlip.filter((i) => !isFix(i)).length
  const fixes = ms.map((_, i) => i).filter(isFix)
  const movedTo = (i: number) => {
    const same = fixes.filter((j) => ms[j]!.meant === ms[i]!.meant)
    // The first to cross leaves room for the one still on their way out.
    const at = (same.indexOf(i) + 1) % same.length
    return (ms[i]!.meant === "Ja" ? stayJa : stayNej) + at
  }

  // The chamber, party by party from left to right, in rising rows.
  const rows = 11
  const radii = Array.from(
    { length: rows },
    (_, i) => 0.42 + (0.58 * i) / (rows - 1)
  )
  const sum = radii.reduce((a, r) => a + r, 0)
  const chairs: { angle: number; r: number }[] = []
  radii.forEach((r, i) => {
    const k = i === rows - 1 ? n - chairs.length : Math.round((n * r) / sum)
    for (let j = 0; j < k; j++)
      chairs.push({ angle: Math.PI - (Math.PI * j) / (k - 1), r })
  })
  chairs.sort((a, b) => b.angle - a.angle || b.r - a.r)

  const question = shape(n, (c) => {
    c.font = `900 940px ${font}`
    c.textAlign = "center"
    c.fillText("?", CX, 1440)
  })
  const person = shape(n, (c) => {
    c.translate(CX - W / 2, 0)
    c.beginPath()
    c.ellipse(W / 2, 800, 172, 218, 0, 0, 7)
    c.fill()
    c.beginPath()
    c.moveTo(130, 1500)
    c.bezierCurveTo(150, 1190, 330, 1130, 455, 1090)
    c.lineTo(455, 960)
    c.lineTo(625, 960)
    c.lineTo(625, 1090)
    c.bezierCurveTo(750, 1130, 930, 1190, 950, 1500)
    c.fill()
  })

  // Yes in one half of the figure and no in the other.
  person.sort((a, b) => a.x - b.x)
  const sides: Vote[] = ["Ja", "Avstår", "Frånvarande", "Nej"]
  const standing = ms
    .map((_, i) => i)
    .sort(
      (a, b) => sides.indexOf(ms[a]!.counted) - sides.indexOf(ms[b]!.counted)
    )
  const stands = new Map(standing.map((i, at) => [i, person[at]!]))
  const homes = new Map<string, number>()
  const seat = ms.map((m, i): Stage["seat"][number] => {
    const counted = m.counted
    const order = counted === "Ja" ? jaRace : counted === "Nej" ? nejRace : []
    const at = order.indexOf(i)
    const last = counted === "Ja" && at === facts.ja - 1
    const turn = at * 2 + (counted === "Nej" ? 1 : 0)
    const flipped = counted === "Ja" ? jaFlip : counted === "Nej" ? nejFlip : []
    // A home in the party's cluster for everyone who meant to be there.
    const c = CLUSTERS[m.party]
    const here = c && m.meant === c.side
    const nr = homes.get(m.party) ?? 0
    if (here) homes.set(m.party, nr + 1)
    const s = spiral(nr)
    const to = here ? { x: c.x + s.x, y: c.y + s.y } : { x: W / 2, y: 2100 }
    const chair = chairs[i]!
    return {
      race: {
        side: counted,
        n: last ? 155 : at,
        arrives: last
          ? RACE.hit
          : -0.5 + (RACE.level + 0.5) * Math.pow(turn / 310, 0.72),
        last,
      },
      flip: {
        from: flipped.indexOf(i),
        to: isFix(i) ? movedTo(i) : flipped.indexOf(i),
      },
      party: { from: isFix(i) ? ASTRAY[`${m.party}:${counted}`]! : to, to },
      chamber: {
        x: Math.cos(chair.angle) * chair.r * 1000,
        z: Math.sin(chair.angle) * chair.r * 1000,
        h: (chair.r - 0.42) * 420,
      },
      question: question[i]!,
      person: stands.get(i)!,
      fix: fixes.indexOf(i),
    }
  })
  return { facts, seat }
}

/* ---------- Formations ---------- */

/** The tops of the towers as they climb, for the camera to follow. */
const climbed = (u: number) =>
  310 * Math.pow(clamp((u + 0.5) / (RACE.level + 0.5)), 1 / 0.72)
export const raceCount = (u: number) => {
  const n = Math.floor(climbed(u))
  return {
    ja: Math.min(155, Math.ceil(n / 2)) + (u >= RACE.hit ? 1 : 0),
    nej: Math.min(155, Math.floor(n / 2)),
  }
}

function raceCamera(u: number) {
  const top = BASE - (climbed(u) / 10) * PITCH
  const close = inOut(ramp(u, RACE.level - 0.35, 0.8))
  const back = out(ramp(u, RACE.hit, 0.7))
  // Close on the climb, wide when the towers stand level, then in on the gap.
  const wide = lerp(1.95, 1.8, inOut(ramp(u, 0.2, 1.7)))
  return {
    z: lerp(lerp(wide, 1.95, close), 1.5, back),
    x: 540,
    y: lerp(top, TOP, close) + lerp(0, 150, back),
    sy: 1130,
  }
}

const floating = (i: number, u: number) => ({
  x: noise(i, 5) * 1300 - 110 + Math.sin(u * 0.9 + i) * 30,
  y: ((noise(i, 6) * 2300 + u * (120 + 160 * noise(i, 7))) % 2300) - 190,
})

export interface Scene {
  stage: Stage
  palette: Palette
  filmed: boolean
  /** Which side the reporter is talking about, and how strongly, 0 to 1. */
  cue: { side: "Ja" | "Nej" | null; k: number }
}

export const SEATS = { each: 0.82, wide: 3.3 }

type Formation = (i: number, u: number, s: Scene) => Dot

const colorOf = (v: Vote, p: Palette): RGB =>
  v === "Ja" ? p.ja : v === "Nej" ? p.nej : p.ink

const race: Formation = (i, u, { stage, palette }) => {
  const me = stage.seat[i]!.race
  const f = floating(i, u)
  if (me.side !== "Ja" && me.side !== "Nej")
    return { ...f, r: 5, a: 0.25, c: palette.ink }
  const cam = raceCamera(u)
  const place = (p: XY) => ({
    x: CX + (p.x - cam.x) * cam.z,
    y: cam.sy + (p.y - cam.y) * cam.z,
  })
  const c = colorOf(me.side, palette)
  if (me.last) {
    const wait = {
      x: 540 + Math.sin(u * 31) * 3 * ramp(u, RACE.level, 0.3),
      y: TOP - 190 + Math.sin(u * 5) * 6,
    }
    const fall = ramp(u, RACE.drop, RACE.hit - RACE.drop)
    const p = place({
      x: lerp(wait.x, CROWN.x, Math.sqrt(fall)),
      y: lerp(wait.y, CROWN.y, fall * fall),
    })
    const beat = 1 + 0.25 * Math.max(0, Math.sin(u * 9)) * (1 - fall)
    return {
      ...p,
      r:
        14 *
        cam.z *
        beat *
        (1 + 0.8 * (1 - ramp(u, RACE.hit, 0.4)) * Number(u > RACE.hit)),
      a: ramp(u, RACE.level - 0.5, 0.3),
      c: mix(palette.ink, palette.ja, fall),
    }
  }
  const home = slot(me.side, me.n)
  // The last vote lands and both towers feel it.
  const w = u - RACE.hit
  if (w > 0) {
    const far = Math.hypot(home.x - CROWN.x, home.y - CROWN.y)
    const wave = Math.sin(far / 45 - w * 22) * Math.exp(-w * 4.5)
    const reached = far < w * 2600 ? 1 : 0
    home.x += wave * reached * 13 * (home.x < 540 ? -1 : 1)
    home.y += wave * reached * 9
  }
  const k = ramp(u, me.arrives - 0.42, 0.42)
  const p = place(home)
  const from = {
    x: me.side === "Ja" ? -80 - 500 * noise(i, 1) : W + 80 + 500 * noise(i, 1),
    y: p.y - 900 + 900 * noise(i, 2),
  }
  const e = k * k * (3 - 2 * k)
  return {
    x: lerp(from.x, p.x, e),
    y: lerp(from.y, p.y, k * k),
    r: 14 * cam.z * lerp(1.7, 1, e),
    a: k > 0 ? 1 : 0,
    c,
  }
}

const ask: Formation = (i, u, { stage, palette }) => {
  const q = stage.seat[i]!.question
  const k = spring(ramp(u, -0.35 + 0.35 * noise(i, 8), 0.9))
  const turn = Math.sin(u * 1.1 - 0.5) * 0.09
  const z = 1 + u * 0.05
  const x = (q.x - CX) * z
  const y = (q.y - 1080) * z
  const wave = Math.sin(u * 5 - q.y / 90) * 7
  return {
    x: lerp(
      540 + (noise(i, 9) - 0.5) * 1900,
      CX + x * Math.cos(turn) - y * Math.sin(turn) + wave,
      k
    ),
    y: lerp(
      1080 + (noise(i, 10) - 0.5) * 2400,
      1080 + x * Math.sin(turn) + y * Math.cos(turn),
      k
    ),
    r: 13 + 3 * Math.sin(u * 5 - q.y / 90),
    a: 1,
    c: i % 2 ? palette.ja : palette.nej,
  }
}

/** Where the chamber's camera looks: each of the four in turn, then all. */
export function chamberFocus(stage: Stage, u: number) {
  const four = stage.seat
    .filter((x) => x.fix >= 0)
    .sort((a, b) => a.fix - b.fix)
  const j = Math.min(3, Math.floor(Math.max(0, u) / SEATS.each))
  const k = j === 0 ? 1 : inOut(ramp(u, j * SEATS.each, 0.42))
  const a = four[Math.max(0, j - 1)]!.chamber
  const b = four[j]!.chamber
  return {
    j,
    x: lerp(a.x, b.x, k),
    z: lerp(a.z, b.z, k),
    h: lerp(a.h, b.h, k),
    /** Pulls back a little on the way between two seats. */
    travel: j === 0 ? 0 : Math.sin(Math.PI * ramp(u, j * SEATS.each, 0.42)),
  }
}

const seats: Formation = (i, u, { stage, palette }) => {
  const me = stage.seat[i]!
  const at = chamberFocus(stage, u)
  const back = inOut(ramp(u, SEATS.wide, 0.9))
  const fx = lerp(at.x, 0, back)
  const fz = lerp(at.z, 470, back)
  const fh = lerp(at.h, 100, back)
  const yaw = lerp(-0.35 + 0.2 * u + at.x / 2600, 0.12 * Math.sin(u), back)
  const tilt = lerp(0.42, 0.95, back)
  const zoom = lerp(lerp(3.4, 2.2, at.travel) + 0.12 * u, 0.92, back)
  const dx = me.chamber.x - fx
  const dz = me.chamber.z - fz
  const dh = me.chamber.h - fh
  const x = dx * Math.cos(yaw) - dz * Math.sin(yaw)
  const z = dx * Math.sin(yaw) + dz * Math.cos(yaw)
  const depth = z * Math.cos(tilt) - dh * Math.sin(tilt)
  const k = 900 / Math.max(120, 900 + depth)
  const wrong = me.fix >= 0 && (me.fix <= at.j || back > 0)
  return {
    x: CX + x * k * zoom,
    y:
      lerp(860, 1010, back) -
      (dh * Math.cos(tilt) + z * Math.sin(tilt)) * k * zoom,
    r: 17 * k * zoom * (wrong ? 1.25 + 0.2 * Math.sin(u * 12) : 1),
    a: wrong ? 1 : colorAlpha(stage, i) * lerp(0.3, 0.9, back),
    c: colorOf(stage.facts.members[i]!.counted, palette),
  }
}
const colorAlpha = (stage: Stage, i: number) =>
  stage.facts.members[i]!.counted === "Ja" ||
  stage.facts.members[i]!.counted === "Nej"
    ? 1
    : 0.35

export const FLIP = { at: 0.7, each: 0.3, dur: 0.6 }
/** The count while the four cross over, one at a time. */
export function flipCount(facts: Facts, u: number, at: number) {
  let { ja, nej } = facts
  facts.members
    .filter((m) => m.counted !== m.meant)
    .forEach((m, fix) => {
      if (crossing(fix, u, at) < 0.85) return
      if (m.counted === "Ja") ja--
      if (m.counted === "Nej") nej--
      if (m.meant === "Ja") ja++
      if (m.meant === "Nej") nej++
    })
  return { ja, nej }
}
/** Where the tops of the two towers are on screen, for their numbers. */
export function towerTops(kind: "race" | "flip", u: number) {
  if (kind === "flip") {
    const z = 1.8 + 0.05 * u
    return { ja: CX - 128 * z, nej: CX + 128 * z, y: 1060 - 40 * z, z }
  }
  const cam = raceCamera(u)
  const top = Math.max(TOP, BASE - (climbed(u) / 10) * PITCH)
  return {
    ja: CX - 128 * cam.z,
    nej: CX + 128 * cam.z,
    y: cam.sy + (top - cam.y) * cam.z,
    z: cam.z,
  }
}
/** The four, on their way from how they were counted to what they meant. */
const crossing = (fix: number, u: number, at: number) =>
  inOut(ramp(u, at + fix * FLIP.each, FLIP.dur))

const flip: Formation = (i, u, { stage, palette }) => {
  const m = stage.facts.members[i]!
  const me = stage.seat[i]!
  const z = 1.8 + 0.05 * u
  const place = (p: XY) => ({
    x: CX + (p.x - 540) * z,
    y: 1060 + (p.y - TOP - 40) * z,
  })
  if (me.fix < 0) {
    if (m.counted !== "Ja" && m.counted !== "Nej")
      return { ...floating(i, u), r: 5, a: 0, c: palette.ink }
    return {
      ...place(slot(m.counted, me.flip.from)),
      r: 14 * z,
      a: 1,
      c: colorOf(m.counted, palette),
    }
  }
  const k = crossing(me.fix, u, FLIP.at)
  const a =
    m.counted === "Ja" || m.counted === "Nej"
      ? slot(m.counted, me.flip.from)
      : { x: 540, y: TOP - 110 }
  const b = slot(m.meant as "Ja" | "Nej", me.flip.to)
  const p = place({
    x: lerp(a.x, b.x, k),
    y: lerp(a.y, b.y, k) - Math.sin(Math.PI * k) * 95,
  })
  return {
    ...p,
    r: 14 * z * (1 + 0.35 * Math.sin(Math.PI * k)),
    a: 1,
    c: mix(colorOf(m.counted, palette), colorOf(m.meant, palette), k),
  }
}

export const PARTIES = { home: 2.7 }
const parties: Formation = (i, u, { stage, palette }) => {
  const m = stage.facts.members[i]!
  const me = stage.seat[i]!
  const z = 1 + 0.012 * u
  const breathe = (p: XY): XY => ({
    x: CX + (p.x - CX) * z + Math.sin(u * 2.2 + p.y / 80) * 4,
    y: 950 + (p.y - 950) * z + Math.cos(u * 1.9 + p.x / 90) * 4,
  })
  if (me.fix >= 0) {
    const k = crossing(me.fix, u, PARTIES.home)
    const a = breathe(me.party.from)
    const b = breathe(me.party.to)
    return {
      x: lerp(a.x, b.x, k),
      y: lerp(a.y, b.y, k) - Math.sin(Math.PI * k) * 130,
      r: lerp(19 + 3 * Math.sin(u * 8), 10.4, k) + 10 * Math.sin(Math.PI * k),
      a: 1,
      c: mix(colorOf(m.counted, palette), colorOf(m.meant, palette), k),
    }
  }
  const voted = m.counted === "Ja" || m.counted === "Nej"
  return {
    ...(voted ? breathe(me.party.to) : floating(i, u)),
    r: voted ? 10.4 : 5,
    a: m.counted === "Avstår" ? 0.5 : voted ? 1 : 0.18,
    c: colorOf(m.counted, palette),
  }
}

/**
 * Everyone inside one circle whose edge is blurred, until it is drawn sharp.
 * That is the question: not who gets in, but how clearly the line is drawn.
 */
export const ABOUT = { x: CX, y: 1235, r: 255, sharp: 1.75 }
const about: Formation = (i, u, { palette }) => {
  const k = spring(ramp(u, ABOUT.sharp, 0.7))
  const ring = Math.sqrt((i + 0.5) / 349)
  const a = i * 2.39996 + u * lerp(0.35, 0.2, k)
  const loose = ring * ABOUT.r * 1.12 + (noise(i, 12) - 0.5) * 165
  const d = lerp(loose + Math.sin(u * 3 + i) * 18, ring * (ABOUT.r - 23), k)
  return {
    x: ABOUT.x + Math.cos(a) * d,
    y: ABOUT.y + Math.sin(a) * d,
    r: lerp(5 + 7 * noise(i, 13), 9.3, k),
    a: lerp(0.35 + 0.5 * noise(i, 21), 1, k),
    c: palette.onJa,
  }
}

/**
 * Around the reporter: yes along one edge, no along the other, and the side
 * they talk about steps forward. Without a film the dots stand in for them.
 */
const comment: Formation = (i, u, s) => {
  const { stage, palette, filmed, cue } = s
  const m = stage.facts.members[i]!
  const c = colorOf(m.counted, palette)
  if (!filmed) {
    const p = stage.seat[i]!.person
    const head = p.y < 1040
    const nod = head ? Math.sin(u * 3.1) * 9 : 0
    const lit = cue.side === m.counted ? cue.k : 0
    const dim = cue.side && cue.side !== m.counted ? cue.k : 0
    return {
      x: p.x + Math.sin(u * 1.6 + p.y / 200) * 8 + nod,
      y:
        p.y +
        Math.sin(u * 2.3 + p.x / 140) * 5 +
        (head ? Math.abs(Math.sin(u * 6)) * -5 : 0),
      r: 13.5 + lit * 5 - dim * 5,
      a: 1 - dim * 0.55,
      c,
    }
  }
  if (m.counted !== "Ja" && m.counted !== "Nej")
    return { x: 540, y: -60, r: 0, a: 0, c }
  const me = stage.seat[i]!.race
  const k = cue.side === m.counted ? cue.k : 0
  const off = cue.side && cue.side !== m.counted ? cue.k : 0
  const run = ((me.n / 156 + u * 0.035) % 1) * 2100 - 90
  const deep = noise(i, 14)
  const swell = 0.6 + 0.4 * Math.sin(run / 170 + u * 1.7)
  const inwards =
    lerp(8 + deep * 62 * swell, 10 + deep * 190 * swell, k) - off * 70
  return {
    x: m.counted === "Ja" ? inwards : W - inwards,
    y: run,
    r: lerp(9 + 9 * deep, 12 + 17 * deep, k),
    a: 1,
    c,
  }
}

/** All of them become one again: where the first take began. */
const end: Formation = (i, u, { stage, palette }) => {
  const k = inOut(ramp(u, 0.05 + 0.25 * noise(i, 15), 0.6))
  const a = noise(i, 16) * 6.283 + u * 2.5
  const d = (1 - k) * (260 + 500 * noise(i, 17))
  const last = stage.seat[i]!.race.last
  return {
    x: CX + Math.cos(a) * d,
    y: 370 + Math.sin(a) * d,
    r: last ? lerp(12, 66 + 8 * Math.sin(u * 7), k) : lerp(12, 6, k),
    a: last ? 1 : 1 - ramp(k, 0.9, 0.1),
    c: last ? palette.ja : colorOf(stage.facts.members[i]!.counted, palette),
  }
}

const FORMATIONS: Record<ShotKind, Formation> = {
  race,
  ask,
  seats,
  about,
  parties,
  flip,
  comment,
  end,
}

/** Seconds a dot has to get from one shot's formation to the next. */
const FLIGHT = 0.6
const SPREAD = 0.28

export function dotAt(
  i: number,
  shots: Shot[],
  at: number,
  t: number,
  scene: Scene
): Dot {
  const shot = shots[at]!
  const u = t - shot.start
  const here = FORMATIONS[shot.kind](i, u, scene)
  const before = shots[at - 1]
  const h = noise(i, 20)
  const k = inOut(ramp(u, h * SPREAD, FLIGHT))
  if (!before || k >= 1) return here
  const there = FORMATIONS[before.kind](i, before.end - before.start + u, scene)
  // A curved way over, a little different for each.
  const bow = Math.sin(Math.PI * k) * (h - 0.5) * 420
  const dx = here.x - there.x
  const dy = here.y - there.y
  const len = Math.hypot(dx, dy) || 1
  return {
    x: lerp(there.x, here.x, k) - (dy / len) * bow,
    y: lerp(there.y, here.y, k) + (dx / len) * bow,
    r: lerp(there.r, here.r, k),
    a: lerp(there.a, here.a, k),
    c: mix(there.c, here.c, k),
  }
}
