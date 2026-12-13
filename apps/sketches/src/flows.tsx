/**
 * The v2 screens in a phone you click through, on live data from the app's
 * dev server (/api is proxied to localhost:5173). The screens themselves are
 * the app's: @/features/v2/screens.
 */
import { useState, type ReactNode } from "react"
import { SearchIcon } from "lucide-react"

import { BarAction, LayerBar, LayerBody } from "@/components/system"
import {
  BACK,
  LAYER,
  ScreenView,
  Share,
  type Nav,
  type Screen,
} from "@/features/v2/screens"

import { Phone } from "./kit"

export type { Screen }

export function FlowPhone({ start, label }: { start: Screen; label?: string }) {
  const [stack, setStack] = useState<Screen[]>([start])
  const [direction, setDirection] = useState<"deeper" | "back" | null>(null)
  const top = stack.at(-1)!
  const parent = stack.at(-2)
  const nav: Nav = {
    push: (s) => {
      setDirection("deeper")
      setStack([...stack, s])
    },
  }
  return (
    <Phone label={label}>
      <div className="flex h-[800px] flex-col bg-background">
        <LayerBar
          back={parent && BACK[parent.kind]}
          onBack={() => {
            setDirection("back")
            setStack(stack.slice(0, -1))
          }}
          trail={stack.map((x) => LAYER[x.kind])}
          origin={start.kind === "hem" ? "RiksApp" : "Öppnad från en länk"}
          end={
            top.kind === "hem" ? (
              <BarAction
                icon={<SearchIcon />}
                label="Sök"
                onClick={() => nav.push({ kind: "sok" })}
              />
            ) : top.kind === "arende" || top.kind === "omrostning" ? (
              <Share s={top} />
            ) : null
          }
        />
        <LayerBody key={stack.length} direction={direction}>
          <ScreenView s={top} nav={nav} />
        </LayerBody>
      </div>
    </Phone>
  )
}

/** The grammar beside the phone, so a review can check each screen against it. */
export function Legend() {
  const rows: [ReactNode, string][] = [
    [
      <span>← Hem · Hem / Ärende</span>,
      "Var du är: lagren du gått igenom, och vart tillbaka leder.",
    ],
    [
      <span className="text-caption font-semibold tracking-[0.08em] uppercase">
        Vem ville vad?
      </span>,
      "Varje lager svarar på en fråga: raden ovanför rubriken.",
    ],
    ["Text", "Att läsa. Inget utan pil gör något."],
    [
      <span className="font-medium underline decoration-foreground/30 underline-offset-[3px]">
        Vad du hittar →
      </span>,
      "Öppnar nästa lager. Raden säger vad som finns där.",
    ],
    [<span>+ Fäll ut</span>, "Visar mer på samma lager."],
    [
      <span className="underline decoration-foreground/30 underline-offset-[3px]">
        Dokument ↗
      </span>,
      "Lämnar appen, till Riksdagen.",
    ],
    [
      "Linjer, inte lådor",
      "Det som hör ihop står mellan två linjer. Inga kort, inga skuggor.",
    ],
  ]
  return (
    <aside className="w-[300px] shrink-0 self-start border-t-2 border-foreground pt-3 text-footnote">
      <p className="mb-3 font-heading text-title3 font-semibold">
        Så läser du skärmen
      </p>
      <dl className="flex flex-col gap-3">
        {rows.map(([k, v], i) => (
          <div key={i} className="border-b border-hairline pb-3 last:border-0">
            <dt className="text-subhead">{k}</dt>
            <dd className="text-muted-foreground">{v}</dd>
          </div>
        ))}
      </dl>
    </aside>
  )
}
