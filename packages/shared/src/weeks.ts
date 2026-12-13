/**
 * Weeks as Swedish calendars count them (ISO 8601): Monday to Sunday, week 1
 * the one with the year's first Thursday. A week's key, "2026-50", is its
 * permanent address: /v2/vecka/2026-50 means the same week forever.
 */

const DAY = 86_400_000
const ms = (iso: string) => Date.parse(`${iso}T00:00:00Z`)
const iso = (t: number) => new Date(t).toISOString().slice(0, 10)

/** "2026-50": ISO year and week, the week number two digits. */
export type WeekKey = string

const pad = (n: number) => String(n).padStart(2, "0")

/** The week a day (YYYY-MM-DD) falls in. */
export function weekOf(day: string): WeekKey {
  const t = ms(day)
  const dow = (new Date(t).getUTCDay() + 6) % 7 // Monday 0
  const thursday = t + (3 - dow) * DAY
  const year = new Date(thursday).getUTCFullYear()
  const week = Math.floor((thursday - Date.UTC(year, 0, 1)) / (7 * DAY)) + 1
  return `${year}-${pad(week)}`
}

/** "2026-50" → its parts, or null when it is not a real week. */
export function parseWeek(key: string): { year: number; week: number } | null {
  const m = key.match(/^(\d{4})-(\d{1,2})$/)
  if (!m) return null
  const year = Number(m[1])
  const week = Number(m[2])
  if (week < 1 || week > 53) return null
  // Week 53 exists only in years whose 28 December falls in it.
  if (week === 53 && weekOf(`${year}-12-28`) !== `${year}-53`) return null
  return { year, week }
}

/** A week's Monday and Sunday. */
export function weekRange(key: WeekKey): { from: string; to: string } {
  const p = parseWeek(key)
  if (!p) throw new Error(`not a week: ${key}`)
  // 4 January is always in week 1.
  const jan4 = Date.UTC(p.year, 0, 4)
  const monday1 = jan4 - ((new Date(jan4).getUTCDay() + 6) % 7) * DAY
  const from = monday1 + (p.week - 1) * 7 * DAY
  return { from: iso(from), to: iso(from + 6 * DAY) }
}

/** The week `n` weeks after (negative: before) `key`. */
export const addWeeks = (key: WeekKey, n: number): WeekKey =>
  weekOf(iso(ms(weekRange(key).from) + n * 7 * DAY))

/** Weeks from `a` to `b`, both included, oldest first. */
export function weeksBetween(a: WeekKey, b: WeekKey): WeekKey[] {
  const out: WeekKey[] = []
  for (let k = a; k <= b && out.length < 2000; k = addWeeks(k, 1)) out.push(k)
  return out
}

/** "2026-50" → "50": what a reader calls it. */
export const weekNumber = (key: WeekKey) => String(parseWeek(key)?.week ?? "")
