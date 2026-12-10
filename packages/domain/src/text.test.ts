import assert from "node:assert/strict"
import { test } from "node:test"
import { decodeEntities, htmlParagraphs, splitRole } from "./text.ts"

test("splitRole separates a minister's title from their name", () => {
  assert.deepEqual(splitRole("Finansminister Elisabeth Svantesson"), {
    role: "Finansminister",
    name: "Elisabeth Svantesson",
  })
  assert.deepEqual(
    splitRole(
      "Minister för internationellt utvecklingssamarbete och utrikeshandel Benjamin Dousa"
    ),
    {
      role: "Minister för internationellt utvecklingssamarbete och utrikeshandel",
      name: "Benjamin Dousa",
    }
  )
})

test("htmlParagraphs keeps inline spans in one paragraph", () => {
  assert.deepEqual(
    htmlParagraphs(
      "<p><span>Karin Sundin</span> <span>har frågat mig</span></p><ul><li>Ett</li></ul>"
    ),
    ["Karin Sundin har frågat mig", "Ett"]
  )
})

test("decodeEntities handles Swedish letters in either case", () => {
  assert.equal(
    decodeEntities("f&ouml;rslag &Aring;r&#160;1"),
    "förslag År\u00a01"
  )
})

