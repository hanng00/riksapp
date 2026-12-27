/**
 * The reporter's film. It stays in the browser's memory: nothing is
 * uploaded, and nothing is left on the phone.
 */
import { COMMENT } from "./model"

export interface Clip {
  video: HTMLVideoElement
  seconds: number
  /** Its sound, apart from the picture, so it can be mixed with the reel's. */
  voice: AudioBuffer | null
}

/** MP4 where the phone can write it, since that is what the apps take. */
const FORMATS = [
  "video/mp4;codecs=avc1.640028,mp4a.40.2",
  "video/mp4;codecs=avc1,mp4a.40.2",
  "video/mp4",
  "video/webm;codecs=vp9,opus",
  "video/webm",
]
export const format = () =>
  FORMATS.find(
    (f) =>
      typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported(f)
  )

const player = () => {
  const v = document.createElement("video")
  v.muted = true
  v.playsInline = true
  v.preload = "auto"
  return v
}
const ready = (v: HTMLVideoElement) =>
  new Promise<void>((yes, no) => {
    v.onloadeddata = () => yes()
    v.onerror = () => no(new Error("Unreadable film"))
  })

async function clipOf(blob: Blob, seconds?: number): Promise<Clip> {
  const video = player()
  const loaded = ready(video)
  video.src = URL.createObjectURL(blob)
  await loaded
  const ctx = new OfflineAudioContext(1, 1, 44100)
  const voice = await blob
    .arrayBuffer()
    .then((b) => ctx.decodeAudioData(b))
    .catch(() => null)
  const long =
    seconds ?? (Number.isFinite(video.duration) ? video.duration : COMMENT.max)
  return {
    video,
    voice,
    seconds: Math.min(COMMENT.max, Math.max(COMMENT.min, long)),
  }
}
export const pickedClip = (file: File) => clipOf(file)

export interface Camera {
  video: HTMLVideoElement
  /** Starts filming; the returned function stops and hands over the film. */
  record: () => () => Promise<Clip>
  close: () => void
}

export async function openCamera(): Promise<Camera> {
  if (!format()) throw new Error("This browser can't record")
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: true,
    video: {
      facingMode: "user",
      width: { ideal: 1080 },
      height: { ideal: 1920 },
    },
  })
  const video = player()
  const close = () => stream.getTracks().forEach((t) => t.stop())
  try {
    const loaded = ready(video)
    video.srcObject = stream
    await loaded
    await video.play()
  } catch (e) {
    close()
    throw e
  }
  return {
    video,
    close,
    record: () => {
      const r = new MediaRecorder(stream, { mimeType: format() })
      const parts: Blob[] = []
      const began = performance.now()
      r.ondataavailable = (e) => parts.push(e.data)
      r.start()
      return () =>
        new Promise((yes, no) => {
          const seconds = (performance.now() - began) / 1000
          r.onstop = () =>
            clipOf(new Blob(parts, { type: r.mimeType }), seconds).then(yes, no)
          r.stop()
        })
    },
  }
}
export const dropClip = (c: Clip | null) => {
  if (!c) return
  c.video.pause()
  URL.revokeObjectURL(c.video.src)
}
