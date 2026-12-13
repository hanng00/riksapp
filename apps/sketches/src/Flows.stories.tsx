import type { Meta, StoryObj } from "@storybook/react-vite"

import { Board } from "./kit"
import { FlowPhone, Legend } from "./flows"

/**
 * The flows, clickable, on live data (run the app with `pnpm dev`; /api is
 * proxied to it). Each starts where a real visit starts.
 */
const meta: Meta = { title: "Flöden" }
export default meta

type Args = { dokId: string; vecka: number }

export const F1: StoryObj<Args> = {
  name: "F1 · Länk → beslut → bevis",
  args: { dokId: "HD01AU6" },
  argTypes: {
    dokId: {
      control: { type: "select" },
      options: ["HD01AU6", "HC01SoU24", "HD01JuU11", "HE01FiU1", "HE01SoU3"],
    },
  },
  render: ({ dokId }) => (
    <Board>
      <FlowPhone
        key={dokId}
        label="Någon delade en länk"
        start={{ kind: "arende", id: dokId }}
      />
      <Legend />
    </Board>
  ),
}

export const F2: StoryObj<Args> = {
  name: "F2 · Hem → beslut",
  args: { vecka: 2 },
  argTypes: { vecka: { control: { type: "number", min: 0, max: 10 } } },
  render: ({ vecka }) => (
    <Board>
      <FlowPhone
        key={vecka}
        label="Öppnar appen igen"
        start={{ kind: "hem", vecka }}
      />
      <Legend />
    </Board>
  ),
}

export const AllaSteg: StoryObj<Args> = {
  name: "Alla steg sida vid sida",
  args: { dokId: "HD01AU6", vecka: 2 },
  render: ({ dokId, vecka }) => (
    <Board>
      <FlowPhone label="Hem" start={{ kind: "hem", vecka }} />
      <FlowPhone label="Ärendet" start={{ kind: "arende", id: dokId }} />
      <FlowPhone label="Källor" start={{ kind: "kallor", id: dokId }} />
    </Board>
  ),
}
