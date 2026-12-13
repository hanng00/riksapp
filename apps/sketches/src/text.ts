/** Turning legal prose into parts the eye can scan. */

export interface MotionRef {
  nr: string
  who: string
  parties: string[]
  yrkande?: string
}

const MOTION =
  /(\d{4}\/\d{2}):(\d+) av ((?:(?!\d{4}\/\d{2}:).)+?) \(((?:båda |alla )?[A-ZÅÄÖ, -]+?)\)(?: yrkande(?:na)? (\d+(?:[-–]\d+)?(?![\d/])(?:(?:, | och )\d+(?:[-–]\d+)?(?![\d/]))*))?/g

/** Every "2025/26:3872 av NN m.fl. (S) yrkande 2" in a text. */
export function motionRefs(text: string): MotionRef[] {
  return [...text.matchAll(MOTION)].map((m) => ({
    nr: m[2]!,
    who: m[3]!.replace(/ m\.fl\.$/, " m.fl."),
    parties: m[4]!
      .replace(/^(båda|alla) /, "")
      .split(/,\s*/)
      .filter(Boolean),
    yrkande: m[5]?.trim(),
  }))
}

/**
 * A committee proposal split into what it says yes to, what it says no to
 * and the rest, with the motion references pulled out of the prose.
 */
export function parseProposal(text: string) {
  const sentences = text.split(/(?<=\.)\s+(?=[A-ZÅÄÖ])/)
  const yes: MotionRef[] = []
  const no: MotionRef[] = []
  const prose: string[] = []
  let government = false
  for (const s of sentences) {
    const refs = motionRefs(s)
    if (!refs.length) {
      prose.push(s)
      continue
    }
    // "bifaller ... och avslår ..." can share one sentence: split on the verb.
    const parts = s.split(/(?=\b(?:bifaller|avslår)\b)/)
    let lead = ""
    for (const part of parts) {
      const r = motionRefs(part)
      if (/^bifaller/.test(part)) {
        yes.push(...r)
        if (/proposition/.test(part)) government = true
      }
      else if (/^avslår/.test(part)) no.push(...r)
      else lead += part
    }
    const clean = lead
      .replace(/Därmed\s*$/, "")
      .replace(/\s+och\s*$/, "")
      .trim()
    if (clean && clean !== "Riksdagen" && !motionRefs(clean).length)
      prose.push(clean.replace(/[,.]?$/, "."))
  }
  return { prose, yes, no, government }
}

/** First sentence, and the rest. */
export const lead = (text: string) => {
  const i = text.search(/(?<=[.!?])\s+(?=[A-ZÅÄÖ])/)
  return i < 0 ? [text, ""] : [text.slice(0, i), text.slice(i + 1).trim()]
}
