import type { Meta, StoryObj } from "@storybook/react-vite"
import type { Case } from "@workspace/shared"

import { Alternatives, StateCard } from "@/features/v1/CaseOverview"
import { PollCard } from "@/features/v1/PollCard"

import { Board, caseArg, CASE_KEYS, CASES, type CaseKey, Phone } from "./kit"
import {
  AppHeader,
  focusPoint,
  Karta,
  Matchen,
  TradarList,
  TradarThread,
} from "./directions"

/**
 * How does an ärende hang together? Three answers next to what /v1 does
 * today, each a whole phone screen from the same real case.
 */
const meta: Meta<{ case: CaseKey }> = {
  title: "Hierarki/Tre riktningar",
  args: { case: CASE_KEYS[0] },
  argTypes: { case: caseArg },
}
export default meta
type Story = StoryObj<{ case: CaseKey }>

/** /v1 as it is, with the app's own components. */
function Now({ c }: { c: Case }) {
  const p = focusPoint(c)
  return (
    <>
      <AppHeader c={c} />
      <div className="bg-wallpaper px-3 pb-8">
        <StateCard c={c} />
        <Alternatives c={c} />
        {p && <PollCard caseId={`sketch-${c.id}`} point={p} of={c.points.length} />}
      </div>
    </>
  )
}

const one = (Screen: (p: { c: Case }) => React.ReactNode, label: string): Story => ({
  name: label,
  render: ({ case: k }) => (
    <Board>
      <Phone label={label}>
        <Screen c={CASES[k]} />
      </Phone>
    </Board>
  ),
})

export const SideBySide: Story = {
  name: "Sida vid sida",
  render: ({ case: k }) => {
    const c = CASES[k]
    return (
      <Board>
        <Phone label="Nu (/v1)">
          <Now c={c} />
        </Phone>
        <Phone label="A · Karta: punkterna som en kontur">
          <Karta c={c} />
        </Phone>
        <Phone label="B · Matchen: ja mot nej, sida mot sida">
          <Matchen c={c} />
        </Phone>
        <Phone label="C1 · Trådar: ärendet som gruppens trådlista">
          <TradarList c={c} />
        </Phone>
        <Phone label="C2 · Trådar: inne i en punkt">
          <TradarThread c={c} />
        </Phone>
      </Board>
    )
  },
}

export const A_Karta = one(Karta, "A · Karta")
export const B_Matchen = one(Matchen, "B · Matchen")
export const C1_Tradar = one(TradarList, "C1 · Trådar, lista")
export const C2_Trad = one(TradarThread, "C2 · Trådar, en punkt")
