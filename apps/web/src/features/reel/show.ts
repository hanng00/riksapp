/**
 * Plays the reel on a canvas: one clock for the picture, the reporter's film
 * and the sound. The same playing makes the video file, by recording it.
 */
import { H, W, clamp, out } from "./dots"
import { format, type Camera, type Clip } from "./film"
import { lengthOf, type Shot } from "./model"
import { paint, type Reel } from "./paint"
import { soundOf } from "./sound"

export interface Range {
  start: number
  end: number
}

export interface Made {
  blob: Blob
  /** H.264 in MP4, the kind the video apps take. */
  mp4: boolean
}

export class Show {
  t = 0
  playing = false
  onTick: (t: number) => void = () => {}
  onEnd: () => void = () => {}

  private canvas: HTMLCanvasElement
  private ctx: CanvasRenderingContext2D
  private frame = 0
  private reel: Reel | null = null
  private clip: Clip | null = null
  private range: Range | null = null
  private began = 0
  private audio: AudioContext | null = null
  private bed: { key: string; buffer: Promise<AudioBuffer> } | null = null
  private nodes: AudioScheduledSourceNode[] = []
  private loud = false
  private tap: MediaStreamAudioDestinationNode | null = null
  /** The next take on its way in while a finger drags. */
  private side: { reel: Reel; dx: number } | null = null
  private camera: { cam: Camera; since: number | null } | null = null
  private saving = false

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas
    this.ctx = canvas.getContext("2d", { alpha: false })!
    this.fit()
    const loop = () => {
      this.frame = requestAnimationFrame(loop)
      this.step()
    }
    this.frame = requestAnimationFrame(loop)
  }

  destroy() {
    cancelAnimationFrame(this.frame)
    this.hush()
    this.clip?.video.pause()
    void this.audio?.close()
  }

  fit() {
    if (this.saving) return
    const w = Math.round(
      this.canvas.clientWidth * Math.min(2, devicePixelRatio || 1)
    )
    this.canvas.width = Math.min(W, Math.max(1, w))
    this.canvas.height = Math.round((this.canvas.width * H) / W)
  }

  /* ---------- What to play ---------- */

  load(reel: Reel, clip: Clip | null) {
    this.reel = clip
      ? {
          ...reel,
          film: {
            image: clip.video,
            width: clip.video.videoWidth,
            height: clip.video.videoHeight,
          },
        }
      : reel
    if (this.clip !== clip) this.clip?.video.pause()
    this.clip = clip
    this.t = Math.min(this.t, this.length - 0.01)
    if (this.playing) this.play()
  }
  get length() {
    return this.reel ? lengthOf(this.reel.shots) : 0
  }
  /** Plays one stretch over and over, or the whole reel. */
  play(range: Range | null = this.range, from = this.t) {
    this.range = range
    const r = range ?? { start: 0, end: this.length }
    this.t = from >= r.start && from < r.end - 0.05 ? from : r.start
    this.playing = true
    this.began = performance.now() - this.t * 1000
    if (this.loud) void this.sing()
  }
  pause() {
    this.playing = false
    this.hush()
    this.clip?.video.pause()
  }
  seek(t: number) {
    this.t = clamp(t, 0, Math.max(0, this.length - 0.01))
    if (this.playing) this.play()
  }

  /* ---------- Sound ---------- */

  /** Has to be called from a tap: browsers keep pages quiet until then. */
  async setSound(on: boolean) {
    this.loud = on
    if (!on) return this.hush()
    this.audio ??= new AudioContext()
    await this.audio.resume()
    if (this.playing) await this.sing()
  }
  private hush() {
    for (const n of this.nodes) n.stop()
    this.nodes = []
  }
  private async sing() {
    const { audio, reel, clip } = this
    if (!audio || !reel) return
    this.hush()
    const key = JSON.stringify(reel.shots) + !!clip
    if (this.bed?.key !== key)
      this.bed = { key, buffer: soundOf(reel.shots, !!clip) }
    const buffer = await this.bed.buffer
    if (!this.playing || !this.loud || this.bed.key !== key) return
    this.hush()
    // From here the sound is the clock; the picture follows it.
    const at = audio.currentTime + 0.03
    this.began = performance.now() + 30 - this.t * 1000
    const say = (b: AudioBuffer, start: number, long: number, gain: number) => {
      const into = this.t - start
      if (into >= long) return
      const s = audio.createBufferSource()
      const g = audio.createGain()
      s.buffer = b
      g.gain.value = gain
      s.connect(g)
      g.connect(audio.destination)
      if (this.tap) g.connect(this.tap)
      s.start(
        at + Math.max(0, -into),
        Math.max(0, into),
        long - Math.max(0, into)
      )
      this.nodes.push(s)
    }
    say(buffer, 0, this.length, 0.8)
    const talk = this.talk
    if (clip?.voice && talk) {
      let peak = 0.05
      for (const x of clip.voice.getChannelData(0))
        peak = Math.max(peak, Math.abs(x))
      say(
        clip.voice,
        talk.start,
        talk.end - talk.start,
        Math.min(5, 0.9 / peak)
      )
    }
  }
  private get talk(): Shot | undefined {
    return this.reel?.shots.find((s) => s.kind === "comment")
  }

  /* ---------- Swiping ---------- */

  drag(reel: Reel | null, dx: number) {
    this.side = reel ? { reel, dx } : null
  }
  /** Lets go of the drag: on to the next take, or back. Resolves when there. */
  settle(on: boolean) {
    return new Promise<void>((done) => {
      if (!this.side) return done()
      const from = this.side.dx
      const to = on ? Math.sign(from) * W : 0
      const began = performance.now()
      const move = () => {
        const k = clamp((performance.now() - began) / 200)
        if (this.side) this.side.dx = from + (to - from) * out(k)
        if (k < 1) return void requestAnimationFrame(move)
        done()
      }
      move()
    })
  }

  /* ---------- Filming ---------- */

  film(cam: Camera | null) {
    this.camera = cam && { cam, since: null }
    if (cam) this.pause()
  }
  roll() {
    if (this.camera) this.camera.since = performance.now()
  }

  /* ---------- Each frame ---------- */

  private step() {
    const { ctx, reel, canvas } = this
    if (!reel) return
    const z = canvas.width / W
    ctx.setTransform(z, 0, 0, z, 0, 0)
    if (this.camera) {
      const { cam, since } = this.camera
      const u = since === null ? null : (performance.now() - since) / 1000
      const at = u ?? 1 + ((performance.now() / 1000) % 600)
      paint(
        ctx,
        {
          ...reel,
          quiet: u === null,
          shots: [{ kind: "comment", start: 0, end: 1000 }],
          film: {
            image: cam.video,
            width: cam.video.videoWidth,
            height: cam.video.videoHeight,
            mirror: true,
          },
        },
        at
      )
      if (u !== null) this.onTick(u)
      return
    }
    if (this.playing) {
      this.t = (performance.now() - this.began) / 1000
      const end = this.range?.end ?? this.length
      if (this.t >= end) {
        this.onEnd()
        if (this.saving) return
        this.t = this.range?.start ?? 0
        this.play()
      }
    }
    this.t = Math.max(0, this.t)
    this.follow()
    const dx = this.side?.dx ?? 0
    ctx.save()
    if (dx) ctx.translate(dx, 0)
    paint(ctx, reel, this.t)
    ctx.restore()
    if (this.side && dx) {
      ctx.save()
      ctx.translate(dx - Math.sign(dx) * W, 0)
      ctx.beginPath()
      ctx.rect(0, 0, W, H)
      ctx.clip()
      paint(ctx, this.side.reel, 0.9)
      ctx.restore()
    }
    this.onTick(this.t)
  }

  /** Keeps the film at the reel's clock. */
  private follow() {
    const v = this.clip?.video
    const talk = this.talk
    if (!v || !talk) return
    const u = this.t - talk.start
    const on = this.playing && u >= 0 && u < talk.end - talk.start
    if (on && v.paused) {
      v.currentTime = Math.max(0, u)
      void v.play().catch(() => {})
    } else if (on && !v.seeking && Math.abs(v.currentTime - u) > 0.2)
      v.currentTime = u
    else if (!on) {
      if (!v.paused) v.pause()
      const still = clamp(u, 0, talk.end - talk.start - 0.1)
      if (!v.seeking && Math.abs(v.currentTime - still) > 0.05)
        v.currentTime = still
    }
  }

  /* ---------- The video file ---------- */

  /** Plays the reel once at full size and records it. Call it from a tap. */
  async save(): Promise<Made> {
    const type = format()
    if (!type || !this.canvas.captureStream)
      throw new Error("This browser can't make a video")
    this.pause()
    await this.setSound(true)
    this.saving = true
    this.canvas.width = W
    this.canvas.height = H
    this.t = 0
    this.tap = this.audio!.createMediaStreamDestination()
    const stream = new MediaStream([
      ...this.canvas.captureStream(30).getVideoTracks(),
      ...this.tap.stream.getAudioTracks(),
    ])
    const r = new MediaRecorder(stream, {
      mimeType: type,
      videoBitsPerSecond: 8_000_000,
    })
    const parts: Blob[] = []
    const hidden = () => {
      if (document.hidden && r.state === "recording") {
        parts.length = 0
        r.stop()
      }
    }
    document.addEventListener("visibilitychange", hidden)
    try {
      return await new Promise<Made>((yes, no) => {
        r.ondataavailable = (e) => parts.push(e.data)
        r.onerror = () => no(new Error("The recording failed"))
        r.onstop = () => {
          const blob = new Blob(parts, { type: type.split(";")[0] })
          if (document.hidden || !blob.size) no(new Error("Interrupted"))
          else yes({ blob, mp4: /mp4.*avc1/.test(r.mimeType) })
        }
        this.onEnd = () => r.state === "recording" && r.stop()
        r.start(1000)
        this.play(null, 0)
      })
    } finally {
      document.removeEventListener("visibilitychange", hidden)
      stream.getTracks().forEach((x) => x.stop())
      this.onEnd = () => {}
      this.pause()
      this.tap = null
      this.saving = false
      this.t = 0
      this.fit()
    }
  }
}
