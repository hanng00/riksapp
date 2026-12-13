import { useState } from "react"
import type { Meta, StoryObj } from "@storybook/react-vite"
import { TREND_TERMS } from "@workspace/shared"

import { LayerBody } from "@/components/system"

import { Board, Phone } from "./kit"
import { Berattelse, Pulsen, Tidslinje, VemDriver } from "./trender"

/**
 * Trender, four directions on live data (run the app with `pnpm dev`; /api
 * is proxied to it). A: the list. B: one trend. C: parties × trends.
 * D: one trend told as its milestones.
 */
const meta: Meta = { title: "Trender" }
export default meta

type Args = { term: string }
const termArg = {
  control: { type: "select" as const },
  options: TREND_TERMS.map((t) => t.id),
}

const Scroll = ({ children }: { children: React.ReactNode }) => (
  <div className="h-[800px] overflow-y-auto">{children}</div>
)

export const AllaRiktningar: StoryObj<Args> = {
  name: "Alla fyra sida vid sida",
  args: { term: "gardsforsaljning" },
  argTypes: { term: termArg },
  render: ({ term }) => (
    <Board>
      <Phone label="A · Pulsen: alla ämnen">
        <Scroll>
          <Pulsen />
        </Scroll>
      </Phone>
      <Phone label="B · Tidslinje: ett ämne">
        <Scroll>
          <Tidslinje key={term} id={term} />
        </Scroll>
      </Phone>
      <Phone label="C · Vem driver vad">
        <Scroll>
          <VemDriver />
        </Scroll>
      </Phone>
      <Phone label="D · Från fråga till beslut">
        <Scroll>
          <Berattelse key={term} id={term} />
        </Scroll>
      </Phone>
    </Board>
  ),
}

/** A and B joined: tap a trend in the list to open it. */
function Clickable() {
  const [open, setOpen] = useState<string | null>(null)
  const [dir, setDir] = useState<"deeper" | "back" | null>(null)
  const go = (id: string | null) => {
    setDir(id ? "deeper" : "back")
    setOpen(id)
  }
  return (
    <Phone label="Pulsen → Tidslinje">
      <div className="flex h-[800px] flex-col">
        <LayerBody key={open ?? "list"} direction={dir}>
          {open ? (
            <>
              <button
                type="button"
                onClick={() => go(null)}
                className="mx-5 mt-3 min-h-9 text-subhead font-medium"
              >
                ← Trender
              </button>
              <Tidslinje id={open} />
            </>
          ) : (
            <Pulsen onOpen={go} />
          )}
        </LayerBody>
      </div>
    </Phone>
  )
}

export const Klickbar: StoryObj = {
  name: "Pulsen → Tidslinje, klickbar",
  render: () => (
    <Board>
      <Clickable />
    </Board>
  ),
}
