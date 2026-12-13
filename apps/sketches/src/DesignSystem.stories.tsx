import { useState, type ReactNode } from "react"
import type { Meta, StoryObj } from "@storybook/react-vite"

import {
  Fold,
  LayerBar,
  LayerHeader,
  OpenCard,
  OpenList,
  OpenRow,
  Outcome,
  PartyChip,
  Quote,
  Section,
  Unfold,
} from "@/components/system"
import { PARTY_ORDER } from "@/lib/riksdag"

/**
 * Every token in globals.css and every part in @/components/system, on one
 * page. A screen built from these looks like the rest without trying.
 */
const meta: Meta = {
  title: "Designsystem",
  parameters: { layout: "fullscreen" },
}
export default meta

function Block({
  title,
  why,
  children,
}: {
  title: string
  why: string
  children: ReactNode
}) {
  return (
    <section className="border-t border-border py-8">
      <h2 className="text-title2">{title}</h2>
      <p className="mt-1 max-w-[60ch] text-subhead text-muted-foreground">
        {why}
      </p>
      <div className="mt-5">{children}</div>
    </section>
  )
}

const TYPE: [string, string, string][] = [
  ["text-large", "34 · bold", "Riksdagen"],
  ["text-title1", "28 · bold", "En förändrad abortlag"],
  ["text-title2", "22 · bold", "Två förslag stod mot varandra"],
  ["text-title3", "20 · semibold", "Liberalerna"],
  ["text-headline", "17 · semibold", "Det var allt från veckan"],
  ["text-body", "17", "Riksdagen sa ja till regeringens förslag."],
  [
    "text-reading",
    "17 · luftig",
    "Löptext att läsa i lugn och ro: sammanfattningar och citat.",
  ],
  ["text-callout", "16", "17 beslut. 4 av dem gick till omröstning."],
  ["text-subhead", "15", "Hur röstade varje parti och ledamot"],
  ["text-footnote", "13", "Vem ville vad, och fick de det?"],
  ["text-caption", "12", "Punkt 2 · Förtydligande av lagen"],
  ["text-caption2", "11", "KD"],
]

const SURFACES: [string, string, string][] = [
  [
    "bg-background",
    "Bakgrunden",
    "Text här läses, den går inte att trycka på.",
  ],
  ["bg-card", "Kort", "Vitt = går att öppna."],
  ["bg-muted", "Dämpad", "Fält och utfällt innehåll."],
  ["bg-primary", "Primär", "iOS-blått: allt du kan trycka på."],
  ["bg-highlight", "Överstrykning", "Det enda faktum skärmen handlar om."],
]

function Demo() {
  const [open, setOpen] = useState(false)
  return (
    <div className="w-[375px] rounded-[28px] border-[6px] border-bezel bg-background pb-6">
      <LayerBar
        back="Ärendet"
        onBack={() => {}}
        trail={["Hem", "Ärende", "Omröstning"]}
      />
      <LayerHeader question="Hur röstade alla?" title="Förtydligande av lagen">
        <div className="mt-2">
          <Outcome got={false} votesFor={155} votesAgainst={156} />
        </div>
      </LayerHeader>
      <Section title="Det här röstade de om" note="Jämnast först">
        <div className="px-3">
          <OpenCard
            onOpen={() => {}}
            action="Hur röstade varje parti och ledamot"
          >
            <p className="flex items-center gap-1.5 text-subhead text-muted-foreground">
              <PartyChip code="L" /> <PartyChip code="KD" />{" "}
              <PartyChip code="M" /> <PartyChip code="SD" /> ville:
            </p>
            <Quote className="mt-1.5">
              Att ordet kvinna är centralt i lagstiftning bör avspeglas i
              lagtexten.
            </Quote>
            <div className="mt-3">
              <Outcome got={false} votesFor={155} votesAgainst={156} />
            </div>
          </OpenCard>
        </div>
      </Section>
      <Section title="Partierna">
        <OpenList>
          {["V", "S", "M"].map((p) => (
            <OpenRow key={p} onOpen={() => {}}>
              <span className="flex items-center gap-2 text-subhead">
                <PartyChip code={p} /> för utskottet
              </span>
            </OpenRow>
          ))}
        </OpenList>
      </Section>
      <Section title="Utan omröstning">
        <Fold
          label="3 punkter till, som alla gick med på"
          open={open}
          onToggle={() => setOpen(!open)}
        />
        {open && (
          <Unfold className="px-5 text-subhead">
            <p className="py-2">1. Ändringar i abortlagen</p>
            <p className="py-2">4. Motioner om fosterdiagnostik</p>
          </Unfold>
        )}
      </Section>
    </div>
  )
}

export const Allt: StoryObj = {
  name: "Tokens och delar",
  render: () => (
    <div className="min-h-screen bg-card px-10 py-8 text-foreground">
      <h1 className="text-large">RiksApps designsystem</h1>
      <p className="mt-2 max-w-[62ch] text-reading text-muted-foreground">
        Allt kommer från globals.css och @/components/system: inga px-storlekar,
        hex-färger eller handskrivna skuggor i skärmarna. Struktur från Apples
        riktlinjer, tokens som i shadcn, läsning som i en tidning (serif bara
        för partiernas och riksdagens egna ord), siffror som hos Our World in
        Data.
      </p>

      <Block
        title="Grammatiken"
        why="Sex regler som varje skärm följer. Delarna nedan finns för att det ska vara svårt att bryta dem."
      >
        <div className="flex flex-wrap items-start gap-10">
          <Demo />
          <ol className="flex max-w-[44ch] list-decimal flex-col gap-3 pl-5 text-callout">
            <li>
              <b>En skärm är ett lager.</b> LayerBar visar vägen hit, och
              tillbaka säger vart.
            </li>
            <li>
              <b>Varje lager svarar på en fråga</b>, ovanför rubriken
              (LayerHeader).
            </li>
            <li>
              <b>Text på bakgrunden är till för att läsas.</b> Inget händer om
              du trycker.
            </li>
            <li>
              <b>Ett vitt kort går att öppna</b> (OpenCard, OpenRow). Sista
              raden säger vad som finns där.
            </li>
            <li>
              <b>˅ fäller ut på samma lager</b> (Fold, Unfold). ↗ lämnar appen.
            </li>
            <li>
              <b>Aldrig ett kort i ett kort.</b>
            </li>
          </ol>
        </div>
      </Block>

      <Block
        title="Typografi"
        why="Apples skala, så att appen känns hemma på telefonen. Rubriker, brödtext och fotnoter: inget annat."
      >
        <table className="w-full max-w-[900px]">
          <tbody>
            {TYPE.map(([cls, spec, sample]) => (
              <tr key={cls} className="border-b border-hairline">
                <td className="w-40 py-3 align-baseline font-mono text-caption text-muted-foreground">
                  {cls}
                </td>
                <td className="w-32 py-3 align-baseline text-caption text-muted-foreground">
                  {spec}
                </td>
                <td className={`py-3 ${cls}`}>{sample}</td>
              </tr>
            ))}
            <tr>
              <td className="py-3 align-baseline font-mono text-caption text-muted-foreground">
                font-quote
              </td>
              <td className="py-3 align-baseline text-caption text-muted-foreground">
                serif · deras ord
              </td>
              <td className="py-3">
                <Quote>
                  ”Vi anser att det är av stor vikt att all statlig verksamhet
                  granskas.”
                </Quote>
              </td>
            </tr>
          </tbody>
        </table>
      </Block>

      <Block
        title="Ytor"
        why="Färg betyder något: vitt går att öppna, blått går att trycka på."
      >
        <div className="flex flex-wrap gap-4">
          {SURFACES.map(([cls, name, why]) => (
            <div key={cls} className="w-48">
              <div className={`h-20 rounded-2xl shadow-card ${cls}`} />
              <p className="mt-2 text-subhead font-semibold">{name}</p>
              <p className="font-mono text-caption text-muted-foreground">
                {cls}
              </p>
              <p className="text-footnote text-muted-foreground">{why}</p>
            </div>
          ))}
        </div>
      </Block>

      <Block
        title="Röster och partier"
        why="Röstfärger bara på röster, partifärger bara på partier. Utfall skrivs i ord, inte ja/nej."
      >
        <div className="flex flex-wrap gap-6">
          {[
            ["bg-vote-ja", "Ja"],
            ["bg-vote-nej", "Nej"],
            ["bg-vote-avstar", "Avstår"],
            ["bg-vote-franvarande", "Frånvarande"],
          ].map(([cls, name]) => (
            <div key={cls} className="flex items-center gap-2">
              <span className={`size-5 rounded-full ${cls}`} />
              <span className="text-subhead">{name}</span>
            </div>
          ))}
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          {PARTY_ORDER.filter((p) => p !== "-").map((p) => (
            <PartyChip key={p} code={p} />
          ))}
        </div>
        <div className="mt-4 flex flex-col gap-1">
          <Outcome got votesFor={175} votesAgainst={140} />
          <Outcome got={false} votesFor={155} votesAgainst={156} />
        </div>
      </Block>

      <Block
        title="Djup och rörelse"
        why="Två skuggor och två hastigheter. Djupare glider in från höger, tillbaka från vänster; utfällt faller ner ovanifrån."
      >
        <div className="flex flex-wrap gap-6">
          {[
            ["shadow-card", "Kort"],
            ["shadow-raised", "Lyft (hover)"],
          ].map(([cls, name]) => (
            <div
              key={cls}
              className={`flex h-20 w-48 items-end rounded-2xl bg-card p-3 ${cls}`}
            >
              <span className="text-footnote">
                {name} · <span className="font-mono">{cls}</span>
              </span>
            </div>
          ))}
          <p className="max-w-[40ch] text-footnote text-muted-foreground">
            duration-fast (150 ms): tryck, utfällning. duration-slow (300 ms):
            byte av lager. ease-out. Av vid reducerad rörelse.
          </p>
        </div>
      </Block>
    </div>
  ),
}
