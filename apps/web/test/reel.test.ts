import { expect, it } from "vitest"
import { Case } from "@workspace/shared"
import {
  claimsOf,
  factsOf,
  FIRST_DRAFT,
  lengthOf,
  postText,
  SCRIPTS,
  secondsToSay,
  shotIndex,
  shotsOf,
  TAKES,
  unknownNumbers,
} from "../src/features/reel/model"
import fixture from "./fixtures/HE01SoU3.json"

const found = Case.parse(fixture)
const facts = factsOf(found)!

it("counts the vote as recorded and as the members meant it", () => {
  expect(facts.members).toHaveLength(349)
  expect([facts.ja, facts.nej]).toEqual([156, 155])
  expect(facts.meant).toEqual({ ja: 158, nej: 154, members: 4 })
  const wrong = facts.members.filter((m) => m.counted !== m.meant)
  expect(wrong.map((m) => `${m.party} ${m.counted} ${m.meant}`).sort()).toEqual(
    ["MP Avstår Ja", "MP Nej Ja", "SD Ja Nej", "V Nej Ja"]
  )
})

it("gives no reel when the ärende no longer backs its words", () => {
  const changed = structuredClone(found)
  changed.points.find((p) => p.punkt === "2")!.notes.pop()
  expect(factsOf(changed)).toBeNull()
})

it("runs 20 to 25 seconds in every take, and follows the film's length", () => {
  for (const { id } of TAKES) {
    for (const s of SCRIPTS) {
      const long = lengthOf(
        shotsOf({ ...FIRST_DRAFT, take: id, script: s.text })
      )
      expect(long).toBeGreaterThan(19)
      expect(long).toBeLessThan(26)
    }
    const filmed = shotsOf({ ...FIRST_DRAFT, take: id }, 9)
    const talk = filmed.find((s) => s.kind === "comment")!
    expect(talk.end - talk.start).toBeCloseTo(9)
    expect(filmed[shotIndex(filmed, talk.start + 1)]).toBe(talk)
    expect(shotIndex(filmed, 1000)).toBe(filmed.length - 1)
  }
})

it("gives a reporter time to say each script", () => {
  for (const s of SCRIPTS) {
    const pace = s.text.split(" ").length / secondsToSay(s.text)
    expect(pace).toBeLessThan(3)
  }
})

it("has a source for every claim in the drafts it hands over", () => {
  for (const { id, hook } of TAKES) {
    for (const c of claimsOf({ ...FIRST_DRAFT, take: id }, facts))
      expect(c.source).toBeDefined()
    expect(unknownNumbers(hook.text, facts)).toEqual([])
  }
  for (const s of SCRIPTS) expect(unknownNumbers(s.text, facts)).toEqual([])
  expect(unknownNumbers(postText(FIRST_DRAFT, facts), facts)).toEqual([])
})

it("flags numbers the vote doesn't have, in words the reporter changed", () => {
  expect(unknownNumbers("Det blev 156-155.", facts)).toEqual([])
  expect(unknownNumbers("Det blev 156–154.", facts)).toEqual(["156–154"])
  expect(unknownNumbers("Två röstade fel, 157 sa ja.", facts)).toEqual(["157"])
  expect(unknownNumbers("Fem röstade fel.", facts)).toEqual(["fem"])
  const own = claimsOf({ ...FIRST_DRAFT, script: "157 sa ja." }, facts)
  expect(own.find((c) => c.shot === "comment")).toEqual({
    shot: "comment",
    text: "157 sa ja.",
    unknown: ["157"],
  })
})
