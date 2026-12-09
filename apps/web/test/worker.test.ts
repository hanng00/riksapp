import { exports } from "cloudflare:workers"
import { expect, it } from "vitest"

const get = (path: string) =>
  exports.default.fetch(`https://riksapp.test${path}`)

it("answers health checks", async () => {
  const res = await get("/api/health")
  expect(res.status).toBe(200)
  expect(await res.json()).toEqual({ ok: true })
})

it("rejects unknown API routes with JSON", async () => {
  const res = await get("/api/nope")
  expect(res.status).toBe(404)
  expect(await res.json()).toMatchObject({ error: expect.any(String) })
})
