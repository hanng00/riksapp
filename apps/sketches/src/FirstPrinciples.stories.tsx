import type { Meta, StoryObj } from "@storybook/react-vite"

import { Board, caseArg, CASE_KEYS, CASES, type CaseKey, Phone } from "./kit"
import { Blindtest, StoryBeats, VilleFick } from "./firstprinciples"

/**
 * Starting over from what a reader wants to know: who wanted what, did they
 * get it, and who decided. No procedure words on the first screen.
 */
const meta: Meta<{ case: CaseKey }> = {
  title: "Från grunden/Ville, fick, kammaren",
  args: { case: CASE_KEYS[0] },
  argTypes: { case: caseArg },
}
export default meta
type Story = StoryObj<{ case: CaseKey }>

export const SideBySide: Story = {
  name: "Sida vid sida",
  render: ({ case: k }) => {
    const c = CASES[k]
    return (
      <Board>
        <Phone label="F1 · Ville / Fick">
          <VilleFick c={c} />
        </Phone>
        <Phone label="F3 · Blindtest, före">
          <Blindtest c={c} />
        </Phone>
        <Phone label="F3 · Blindtest, efter">
          <Blindtest c={c} revealed />
        </Phone>
      </Board>
    )
  },
}

export const Story4: Story = {
  name: "F2 · Berättelsen, fyra steg",
  render: ({ case: k }) => (
    <Board>
      {[0, 1, 2, 3].map((i) => (
        <Phone key={i} label={["1 · Frågan", "2 · Två svar", "3 · Kammaren", "4 · Därför"][i]}>
          <StoryBeats c={CASES[k]} beat={i} />
        </Phone>
      ))}
    </Board>
  ),
}
