import { expect, it } from "vitest"
import { Case } from "@workspace/shared"
import {
  captions,
  claimsOf,
  factsOf,
  FIRST_DRAFT,
  HOOKS,
  lengthOf,
  postText,
  scenesOf,
  SCRIPTS,
  unknownNumbers,
} from "../src/features/reel/model"
import fixture from "./fixtures/HE01SoU3.json"

const found = Case.parse(fixture)
const facts = factsOf(found)!

it("counts the vote as recorded and as the members meant it", () => {
  expect([facts.ja, facts.nej]).toEqual([156, 155])
  expect(facts.meant).toEqual({ ja: 158, nej: 154, members: 4 })
})

it("gives no reel when the ärende no longer backs its corrections", () => {
  const changed = structuredClone(found)
  changed.points.find((p) => p.punkt === "2")!.notes.pop()
  expect(factsOf(changed)).toBeNull()
})

it("runs 20 seconds, and follows the length of the film", () => {
  expect(lengthOf(scenesOf())).toBe(20)
  expect(lengthOf(scenesOf(9))).toBe(23)
})

it("has a source for every claim in the draft it hands over", () => {
  for (const c of claimsOf(FIRST_DRAFT, facts)) expect(c.source).toBeDefined()
  for (const s of [...Object.values(HOOKS), ...SCRIPTS])
    expect(unknownNumbers(s.text, facts)).toEqual([])
  expect(unknownNumbers(postText(FIRST_DRAFT, facts), facts)).toEqual([])
})

it("flags numbers the vote doesn't have, in words the reporter changed", () => {
  expect(unknownNumbers("Det blev 156-155.", facts)).toEqual([])
  expect(unknownNumbers("Det blev 156–154.", facts)).toEqual(["156–154"])
  expect(unknownNumbers("Två röstade fel, 157 sa ja.", facts)).toEqual(["157"])
  expect(unknownNumbers("Fem röstade fel.", facts)).toEqual(["fem"])
  const own = claimsOf({ ...FIRST_DRAFT, script: "157 sa ja." }, facts)
  expect(own.find((c) => c.scene === "comment")).toEqual({
    scene: "comment",
    text: "157 sa ja.",
    unknown: ["157"],
  })
})

it("cuts captions at sentence ends", () => {
  expect(captions("Ett två. Tre fyra fem sex sju åtta.")).toEqual([
    "Ett två.",
    "Tre fyra fem sex sju",
    "åtta.",
  ])
})
