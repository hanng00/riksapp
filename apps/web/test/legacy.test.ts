import { expect, it } from "vitest"
import { legacyHref } from "../src/features/v2/legacy"

it("moves /v2 addresses to the root, keeping query and hash", () => {
  expect(legacyHref("/v2", "")).toBe("/")
  expect(legacyHref("/v2/arende/HD01SoU24", "", "#punkt-3")).toBe(
    "/arende/HD01SoU24#punkt-3"
  )
  expect(legacyHref("/v2/sok", "?q=abort")).toBe("/sok?q=abort")
  expect(legacyHref("/v2/vecka/2026-48", "")).toBe("/vecka/2026-48")
})

it("sends the old screens to the nearest layer that exists", () => {
  expect(legacyHref("/v1/arende/HD01SoU24", "")).toBe("/arende/HD01SoU24")
  expect(legacyHref("/v1/parti/S", "")).toBe("/parti/S")
  expect(legacyHref("/v1", "")).toBe("/")
  expect(legacyHref("/dm/HD10123", "")).toBe("/")
  expect(legacyHref("/idag", "")).toBe("/")
  expect(legacyHref("/partier/SD", "")).toBe("/parti/SD")
  expect(legacyHref("/0246927519019/chats/x", "")).toBe("/")
})

it("leaves current addresses alone", () => {
  for (const p of ["/", "/arende/HD01SoU24", "/sok", "/trender/abort", "/vecka/2026-48"])
    expect(legacyHref(p, "")).toBeNull()
})
