/**
 * What a page says about itself: the title, description and first line that
 * a search engine, a shared link and the app's own tab show. The Worker
 * writes them into the HTML and the app keeps them up to date as the reader
 * moves, so both say the same. The two pages that are only text, /om and
 * /ai, have their words here too, for the same reason.
 */
import { utskottOf } from "@workspace/domain"
import { aheadLine, type Ahead } from "./ahead.ts"
import { andList, byMargin, partiesVoting } from "./reading.ts"
import type { Case, CasePoint } from "./schemas.ts"
import { weekNumber, type WeekKey } from "./weeks.ts"

/** The one address search engines should know a page by. */
export const SITE = "https://politikerkollen.org"
export const MCP_URL = `${SITE}/mcp`

export type PageHead = { title: string; description: string }

const named = (title: string) => `${title} · Politikerkollen`

/** "23 april 2025" */
export const longDay = (iso: string) =>
  new Intl.DateTimeFormat("sv-SE", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${iso.slice(0, 10)}T00:00:00Z`))

/* ---------- An ärende ---------- */

const counted = (p: CasePoint) => (p.totals.Ja ?? 0) + (p.totals.Nej ?? 0) > 0

/**
 * Who won a vote, and with what. Ja is a vote for the committee's proposal
 * and Nej for the one put against it, never for or against the subject, so
 * that is what the line says.
 */
export function voteResult(p: CasePoint): string {
  const ja = p.totals.Ja ?? 0
  const nej = p.totals.Nej ?? 0
  if (ja === nej) return `det stod lika, ${ja}–${nej}`
  return ja > nej
    ? `utskottets förslag vann med ${ja} röster mot ${nej}`
    : `motförslaget vann med ${nej} röster mot ${ja}`
}

/** "För utskottets förslag: L, KD, M och SD. För motförslaget: V, S och MP. Lade ned: C." */
export function voteSides(p: CasePoint): string {
  return (
    [
      ["För utskottets förslag", partiesVoting(p, "Ja")],
      ["För motförslaget", partiesVoting(p, "Nej")],
      ["Lade ned", partiesVoting(p, "Avstår")],
    ] as const
  )
    .filter(([, parties]) => parties.length)
    .map(([label, parties]) => `${label}: ${andList(parties)}.`)
    .join(" ")
}

/** The answer in one line: what the chamber did, and when. */
export function caseAnswer(c: Case): string {
  if (!c.decided) return "Riksdagen har inte beslutat om det här än."
  const on = `den ${longDay(c.decided)}`
  const voted = c.points.filter((p) => p.voted)
  if (!voted.length)
    return c.points.length
      ? `Riksdagen fattade beslutet ${on}, utan omröstning.`
      : `Riksdagen behandlade ärendet ${on}.`
  const p = byMargin(c)[0]?.point
  if (!p || !counted(p))
    return `Riksdagen röstade ${on}. Röstsiffrorna har inte kommit än.`
  return voted.length === 1
    ? `Riksdagen röstade ${on}: ${voteResult(p)}.`
    : `Riksdagen röstade om ${voted.length} saker ${on}. Jämnast var ”${p.title}”: ${voteResult(p)}.`
}

/**
 * A headline is a sentence of its own ("Nej till motioner om taxi"), so the
 * question people search for follows it instead of being built around it.
 */
export function caseHead(c: Case): PageHead {
  const name = c.headline ?? c.title
  const p = byMargin(c)[0]?.point
  const what = !c.decided
    ? "förslag i riksdagen"
    : p && counted(p)
      ? "så röstade partierna"
      : "riksdagens beslut"
  return {
    title: named(`${name}: ${what}`),
    description: [
      caseAnswer(c),
      p && c.points.filter((x) => x.voted).length === 1 ? voteSides(p) : "",
    ]
      .filter(Boolean)
      .join(" "),
  }
}

/** An ärende nobody has decided: when it is, and what happens until then. */
export const aheadHead = (a: Ahead, today: string): PageHead => ({
  title: named(
    `${a.title}: ${a.report ? "på väg till beslut" : a.doc?.kind === "skr" ? "ny skrivelse" : "ny proposition"}`
  ),
  description: aheadLine(a, today),
})

/** Words that say what kind of paper a report is, not what it is about. */
const FORM = new Set(
  "motioner riksdagen regeringen regeringens förslag skrivelse behandlats rapport riksrevisionens utgiftsområde statens ändringar ändring vissa frågor genomförande genom enligt bättre regler införs under mellan andra budget miljarder miljoner kronor möjligheter förutsättningar fråga".split(
    " "
  )
)

/**
 * A report's title and headline → FTS5 queries for others on its subject, to
 * try in order: its words as they are, then how they begin, since Swedish
 * writes "alkoholdrycker" where the next report says "alkohol".
 */
export function relatedQueries(text: string): string[] {
  const words = [
    ...new Set(
      text
        .toLowerCase()
        .split(/[^\p{L}-]+/u)
        .map((w) => w.replace(/^-+|-+$/g, ""))
        .filter((w) => w.length >= 5 && !FORM.has(w))
    ),
  ].slice(0, 12)
  if (!words.length) return []
  const any = (ws: string[]) =>
    `{title preview} : (${[...new Set(ws)].map((w) => `"${w}"`).join(" OR ")})`
  return [any(words), any(words.map((w) => w.slice(0, 7)))]
}

/** A related report is by the same committee: "HC01SoU24" → "SoU". */
export const committeeOfId = (dokId: string) => utskottOf(dokId.slice(4))

/* ---------- The other pages ---------- */

export const PARTY_NAMES: Record<string, string> = {
  V: "Vänsterpartiet",
  S: "Socialdemokraterna",
  MP: "Miljöpartiet",
  C: "Centerpartiet",
  L: "Liberalerna",
  KD: "Kristdemokraterna",
  M: "Moderaterna",
  SD: "Sverigedemokraterna",
}

export const HEAD = {
  hem: {
    title: "Politikerkollen: så röstade partierna i riksdagen",
    description:
      "Se vad riksdagen beslutade i veckan, hur partierna röstade och var uppgifterna kommer från. Gratis och utan konto.",
  },
  sok: {
    title: named("Sök bland riksdagens beslut"),
    description:
      "Sök bland beslut, förslag och motioner i riksdagen sedan 2022, och se hur partierna röstade.",
  },
  trender: {
    title: named("Trender: vad riksdagen pratar om"),
    description:
      "Vilka ämnen som tas upp oftare eller mer sällan i riksdagen, och vad ledamöterna frågar ministrarna om just nu.",
  },
  om: {
    title: "Om Politikerkollen: se vad riksdagen faktiskt röstade",
    description:
      "Informationen om riksdagens beslut finns där, men få har tid att kartlägga den. Därför finns Politikerkollen.",
  },
  ai: {
    title: named("Fråga riksdagen i Claude eller ChatGPT"),
    description:
      "Koppla Politikerkollen till din AI-app och fråga hur partierna röstade. Gratis och utan inloggning hos oss.",
  },
} satisfies Record<string, PageHead>

export const weekHead = (k: WeekKey): PageHead => ({
  title: named(`Riksdagens beslut vecka ${weekNumber(k)} ${k.slice(0, 4)}`),
  description: `Vad riksdagen beslutade vecka ${weekNumber(k)} ${k.slice(0, 4)}, och hur partierna röstade.`,
})

export const partyHead = (name: string): PageHead => ({
  title: named(`${name} i riksdagen: vilka de röstar med`),
  description: `Hur ofta ${name} röstar som de andra partierna i riksdagen, med omröstningarna bakom varje siffra.`,
})

/* ---------- /om ---------- */

export const OM = {
  question: "Om Politikerkollen",
  title: "Se vad riksdagen faktiskt röstade",
  /**
   * 86 of 785: votes on the substance ("sakfrågan") with a margin of five or
   * less, counted from Riksdagen's votering-202526.json.zip.
   */
  lead: "Du röstar vart fjärde år. Däremellan röstar riksdagen hundratals gånger. Under riksmötet 2025/26 avgjordes 86 av 785 omröstningar i sakfrågan med fem rösters marginal eller mindre.",
  /** So that a close vote is not read as someone failing to turn up. */
  note: "Jämna siffror beror inte nödvändigtvis på frånvaro. Partierna kvittar ofta frånvaro mot varandra, så att frånvaron inte ska avgöra.",
  why: {
    title: "Varför Politikerkollen finns",
    paragraphs: [
      "Demokratin har ett tillgänglighetsproblem. Riksdagens beslut är offentliga, men informationen är utspridd i betänkanden, motioner, protokoll och röstlistor, och få har tid eller kunskap att kartlägga allt.",
      "Politikerkollen samlar uppgifterna på ett ställe, så att fler kan följa vad som beslutas och hur partierna röstar. Siffrorna räknas på samma sätt för alla partier.",
    ],
  },
  what: {
    title: "Det här får du se",
    points: [
      "Vad frågan gällde, och vem som ville vad.",
      "Hur varje parti och ledamot röstade.",
      "Var uppgifterna kommer från, med länk till riksdagens egna dokument.",
    ],
  },
  source:
    "Allt bygger på Riksdagens öppna data och hämtas varje natt. Sidan är gratis och kräver inget konto.",
}

/* ---------- /ai ---------- */

/** Steps checked against each company's help pages on 27 December 2026. */
export const AI = {
  question: "Politikerkollen i din AI-app",
  title: "Fråga riksdagen i din AI-app",
  lead: "Koppla Politikerkollen till Claude eller ChatGPT och fråga med egna ord. Gratis, och utan inloggning hos oss.",
  apps: [
    {
      name: "Claude",
      open: {
        label: "Öppna Connectors i Claude",
        href: "https://claude.ai/customize/connectors",
      },
      steps: [
        "Klicka på + Add och välj Add custom connector.",
        "Klistra in adressen och klicka på Continue.",
        "Välj No sign-in om det inte redan är valt, och klicka på Add.",
        "I chatten: tryck på +, välj Connectors och slå på Politikerkollen.",
      ],
      note: "Fungerar även med gratiskonto, som får ha en egen koppling. I Team och Enterprise lägger en administratör till den först.",
    },
    {
      name: "ChatGPT",
      open: {
        label: "Öppna Plugins i ChatGPT",
        href: "https://chatgpt.com/plugins",
      },
      steps: [
        "Tryck på plustecknet och välj Add custom MCP server.",
        "Skriv namnet Politikerkollen och klistra in adressen under Server URL.",
        "Välj No authentication, läs varningen och kryssa i att du förstår.",
        "Välj Create as a plugin och installera pluginet.",
        "I en ny chatt: skriv @ och välj Politikerkollen.",
      ],
      note: "Görs i webbläsaren, inte i mobilappen. OpenAI bekräftar att det går i Business, Enterprise och Edu, om administratören tillåter det. Ser du inte valet ingår det troligen inte i ditt konto.",
    },
  ],
  other:
    "Använder du en annan app som stödjer MCP? Lägg till samma adress där.",
  questions: [
    "Hur röstade partierna om gårdsförsäljning?",
    "Vad beslutade riksdagen förra veckan?",
    "Vad har ministrarna svarat om a-kassan?",
  ],
  safe: "Kopplingen kan bara läsa riksdagens öppna uppgifter. AI-appar kan ha fel, så följ länken till Politikerkollen och kontrollera svaret.",
}
