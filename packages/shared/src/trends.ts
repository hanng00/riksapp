/**
 * Trender: what the Riksdag talks about more, less, and right now. It counts
 * attention, not opinion: where a party stands shows only in how it votes,
 * so every topic leads on to Sök, which has the decisions.
 *
 * More and less are counted in motions, which every member may write each
 * autumn; right now in the questions members put to ministers, any week.
 */
import { z } from "zod"
import { Question, recentFrom } from "./find.ts"
import { hasWord } from "./search.ts"

/**
 * The matters followed, each by the word it is counted and searched with: a
 * word inside longer ones ("bostad" counts "Bostadsrätter"). Which of them
 * show is worked out, not chosen; this only leaves out words like "bättre".
 */
export const TOPICS =
  `abort AI a-kassa alkohol ambulans apotek arbetsmiljö arbetsrätt artskydd
  asyl barnfattigdom batteri beredskap bistånd biogas bostad brottsoffer bygglov
  cancer civilsamhälle cykel demens djurskydd domstol drivmedel drönare elbil
  elnät elpris export familj fiske fjärrvärme folkbildning folkhälsa friluftsliv
  friskola funktionsnedsättning förlossning förskola försvar föräldraförsäkring
  gruv gårdsförsäljning gäng Gaza hbtq hedersförtryck hemlöshet hemtjänst
  hyresrätt idrott innovation invandring Iran Israel jakt järnväg jämställdhet
  Kina klimat kollektivtrafik konkurrenskraft kultur kvinnor kärnkraft körkort
  landsbygd livsmedel LSS läkemedel lärare medborgarskap migration miljöbalk
  mineral minoritetsspråk museer narkotika Nato naturreservat neuropsykiatrisk
  palestina patient pension polis postnord psykisk reduktionsplikt
  regelförenkling rovdjur rymd rättspsykiatri Ryssland samer sexualbrott sjukvård
  självmord sjöfart skatt skog skolfrånvaro snus spel strandskydd studiemedel
  Taiwan tandvård taxi trafiksäkerhet tullen turism Turkiet Ukraina underhåll
  universitet upphandling varg vattenbruk vattenkraft veteran vildsvin vindkraft
  vuxenutbildning vårdkö värnplikt våldtäkt äganderätt äldreomsorg Öresund`.split(
    /\s+/
  )

/** Motions on a topic, one count for each of the autumns in V1Trends. */
export const Mover = z.object({ topic: z.string(), n: z.array(z.number()) })
export type Mover = z.infer<typeof Mover>

export const V1Trends = z.object({
  /** The years whose autumns are counted, oldest first. */
  autumns: z.array(z.string()),
  /** Every motion in each autumn: a topic's count is read against it. */
  motions: z.array(z.number()),
  up: z.array(Mover),
  down: z.array(Mover),
  /** What members ask ministers about right now; null when nothing stands out. */
  now: z.object({ topic: z.string(), questions: z.array(Question) }).nullable(),
  /** How many topics are followed. */
  topics: z.number(),
})
export type V1Trends = z.infer<typeof V1Trends>

type Titled = { title: string; date: string }

/** Fewer motions than this is an autumn that has only begun. */
const WHOLE_AUTUMN = 500
/** Too few to tell a trend from chance. */
const FEW = 8
/** How many standard errors the share has to move. */
const MOVED = 1.2
const SHOWN = 6

/** September to December, when members may write motions on anything. */
const autumnOf = (date: string) =>
  date.slice(5, 7) >= "09" ? date.slice(0, 4) : null

const capital = (w: string) => w.charAt(0).toUpperCase() + w.slice(1)

/**
 * The topics whose share of the autumn's motions moved most since the one
 * before. By share, since the number of motions swings between years; the
 * count has to have moved the same way, as that is what a reader sees.
 */
export function movers(all: Titled[], topics = TOPICS) {
  const byYear = new Map<string, string[]>()
  for (const m of all) {
    const y = autumnOf(m.date)
    if (y) byYear.set(y, [...(byYear.get(y) ?? []), m.title])
  }
  const autumns = [...byYear.keys()]
    .filter((y) => byYear.get(y)!.length >= WHOLE_AUTUMN)
    .sort()
    .slice(-5)
  const motions = autumns.map((y) => byYear.get(y)!.length)
  const [A = 0, B = 0] = motions.slice(-2)
  const moved =
    autumns.length < 2
      ? []
      : topics
          .map((topic) => {
            const n = autumns.map(
              (y) => byYear.get(y)!.filter((t) => hasWord(t, topic)).length
            )
            const [a = 0, b = 0] = n.slice(-2)
            const share = (a + b) / (A + B)
            const z = (b / B - a / A) / Math.sqrt(share * (1 / A + 1 / B) || 1)
            return { topic: capital(topic), n, a, b, z }
          })
          .filter((t) => Math.max(t.a, t.b) >= FEW)
  const row = ({ topic, n }: Mover): Mover => ({ topic, n })
  return {
    autumns,
    motions,
    up: moved
      .filter((t) => t.z >= MOVED && t.b > t.a)
      .sort((x, y) => y.z - x.z)
      .slice(0, SHOWN)
      .map(row),
    down: moved
      .filter((t) => t.z <= -MOVED && t.b < t.a)
      .sort((x, y) => x.z - y.z)
      .slice(0, SHOWN)
      .map(row),
  }
}

/** At least this many questions, this many times as common as before. */
const HOT_SIZE = 5
const HOT_TIMES = 5

/**
 * The word that suddenly fills members' questions: many of the last weeks'
 * titles have it, and few before did. Of words that say the same ("värme",
 * "fjärrvärme"), the longer one, which says more.
 */
export function hotWord(recent: string[], before: string[]): string | null {
  const count = (titles: string[], w: string) =>
    titles.filter((t) => hasWord(t, w)).length
  const words = new Set(
    recent.flatMap((t) =>
      t
        .toLowerCase()
        .split(/[^\p{L}-]+/u)
        .filter((w) => w.length >= 5)
    )
  )
  const hot = [...words]
    .map((word) => {
      const n = count(recent, word)
      if (n < HOT_SIZE) return { word, n, times: 0 }
      const usual = (count(before, word) + 1) / (before.length + 1)
      return { word, n, times: n / recent.length / usual }
    })
    .filter((w) => w.times >= HOT_TIMES)
    .sort((a, b) => b.n * Math.log(b.times) - a.n * Math.log(a.times))
  const top = hot[0]
  if (!top) return null
  const longer = hot
    .filter((w) => w.word.includes(top.word) && w.n >= top.n * 0.75)
    .sort((a, b) => b.word.length - a.word.length)
  return longer[0]!.word
}

/** What Trender is worked out from: the store reads it. */
export type TrendReads = {
  motionTitles: () => Promise<Titled[]>
  questionsSince: (from: string) => Promise<Question[]>
  /** The titles of every question before a day. */
  questionTitles: (before: string) => Promise<string[]>
}

/** Trender whole, as the nightly run stores it. */
export async function buildTrends(
  read: TrendReads,
  today: string
): Promise<V1Trends> {
  const from = recentFrom(today)
  const [motions, recent, before] = await Promise.all([
    read.motionTitles(),
    read.questionsSince(from),
    read.questionTitles(from),
  ])
  const word = hotWord(
    recent.map((q) => q.title),
    before
  )
  return {
    ...movers(motions),
    now: word
      ? {
          topic: capital(word),
          questions: recent.filter((q) => hasWord(q.title, word)),
        }
      : null,
    topics: TOPICS.length,
  }
}
