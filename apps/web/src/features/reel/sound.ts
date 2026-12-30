/**
 * The reel's sound, made from the same shots as its picture: a tick for the
 * votes as they land, a held breath, a hit. Synthesised here, so there is no
 * music to license.
 */
import { ABOUT, FLIP, PARTIES, RACE, SEATS, clamp } from "./dots"
import { lengthOf, type Shot } from "./model"

const RATE = 44100

export async function soundOf(shots: Shot[], filmed: boolean) {
  const long = lengthOf(shots)
  const ctx = new OfflineAudioContext(1, Math.ceil(long * RATE), RATE)
  const out = ctx.createDynamicsCompressor()
  out.connect(ctx.destination)
  const hiss = ctx.createBuffer(1, RATE, RATE)
  const data = hiss.getChannelData(0)
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1

  const tone = (
    at: number,
    hz: number,
    dur: number,
    gain: number,
    to = hz,
    type: OscillatorType = "sine"
  ) => {
    if (at < 0 || at >= long) return
    const o = ctx.createOscillator()
    const g = ctx.createGain()
    o.type = type
    o.frequency.setValueAtTime(hz, at)
    o.frequency.exponentialRampToValueAtTime(to, at + dur)
    g.gain.setValueAtTime(0.0001, at)
    g.gain.exponentialRampToValueAtTime(gain, at + 0.006)
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur)
    o.connect(g).connect(out)
    o.start(at)
    o.stop(at + dur + 0.02)
  }
  const air = (
    at: number,
    dur: number,
    gain: number,
    from: number,
    to: number
  ) => {
    const s = ctx.createBufferSource()
    const f = ctx.createBiquadFilter()
    const g = ctx.createGain()
    s.buffer = hiss
    s.loop = true
    f.type = "bandpass"
    f.Q.value = 1.2
    f.frequency.setValueAtTime(from, at)
    f.frequency.exponentialRampToValueAtTime(to, at + dur)
    g.gain.setValueAtTime(0.0001, at)
    g.gain.exponentialRampToValueAtTime(gain, at + dur * 0.45)
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur)
    s.connect(f).connect(g).connect(out)
    s.start(at)
    s.stop(at + dur + 0.02)
  }
  const pluck = (at: number, hz: number, gain = 0.22) => {
    tone(at, hz, 0.35, gain, hz, "triangle")
    tone(at, hz * 2, 0.16, gain * 0.4)
  }
  const thump = (at: number, gain: number) => tone(at, 130, 0.28, gain, 42)

  shots.forEach(({ kind, start, end }, i) => {
    if (i)
      air(
        Math.max(0, start - 0.05),
        0.55,
        kind === "comment" ? 0.12 : 0.3,
        400,
        2600
      )
    // A pulse under everything, far down while someone talks.
    if (kind !== "race")
      for (let t = start + 0.5; t < end - 0.1; t += 0.5)
        thump(t, kind === "comment" ? (filmed ? 0.05 : 0.12) : 0.3)
    switch (kind) {
      case "race": {
        for (let u = 0, n = 0; u < RACE.level; u += 0.052, n++)
          tone(
            start + u,
            420 + 520 * clamp(u / RACE.level) + (n % 2) * 90,
            0.05,
            0.16,
            300,
            "triangle"
          )
        for (const u of [0, 0.5, 1, 1.5, 2]) thump(start + u, 0.35)
        thump(start + RACE.level + 0.12, 0.5)
        thump(start + RACE.level + 0.42, 0.5)
        tone(start + RACE.drop, 1500, RACE.hit - RACE.drop, 0.12, 320)
        tone(start + RACE.hit, 110, 1, 0.95, 30)
        air(start + RACE.hit, 0.5, 0.5, 2400, 180)
        pluck(start + RACE.hit + 0.08, 523)
        break
      }
      case "seats":
        for (let j = 0; j < 4; j++)
          pluck(start + SEATS.each * j + 0.2, 330 + 55 * j, 0.3)
        break
      case "flip":
      case "parties": {
        const at = kind === "flip" ? FLIP.at : PARTIES.home
        for (let j = 0; j < 4; j++)
          pluck(
            start + at + FLIP.each * j + FLIP.dur * 0.8,
            440 * 2 ** (j / 6),
            0.3
          )
        break
      }
      case "ask":
        pluck(start + 0.05, 392, 0.3)
        pluck(start + 0.3, 523, 0.3)
        break
      case "about":
        for (let j = 0; j < 4; j++)
          tone(start + 0.28 + 0.2 * j, 196, 0.12, 0.25, 150, "triangle")
        for (const hz of [392, 494, 587])
          pluck(start + ABOUT.sharp + 0.35, hz, 0.16)
        break
      case "end":
        for (const hz of [262, 392, 523]) pluck(start + 0.55, hz, 0.2)
        break
    }
  })
  return ctx.startRendering()
}
