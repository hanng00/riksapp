/**
 * /mcp: Politikerkollen as a connector for Claude, ChatGPT and other AI apps
 * (Model Context Protocol). Stateless: each request gets its own server and
 * nothing is kept between them, so it needs no session and no Durable Object.
 *
 * No login, and any origin may call it: it only reads what /api already
 * gives everyone, so there is nothing here a page could borrow a visitor's
 * rights to reach.
 */
import { createMcpHandler } from "@modelcontextprotocol/server"
import { Hono } from "hono"
import { cors } from "hono/cors"
import type { AppEnv } from "../env.ts"
import { politikerkollen } from "../mcp/server.ts"

export const mcp = new Hono<AppEnv>()

mcp.use(cors())
mcp.all("/", (c) =>
  createMcpHandler(() => politikerkollen(c), {
    onerror: (e) => console.warn("mcp", e),
  }).fetch(c.req.raw)
)
