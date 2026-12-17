/**
 * The Worker's vote detail, parsed with the shared schema, so a contract
 * break shows up here, not in a component.
 */
import { z } from "zod"
import { VoteDetail } from "@workspace/shared"

export class ApiError extends Error {
  readonly status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

async function get<S extends z.ZodType>(
  path: string,
  schema: S
): Promise<z.infer<S>> {
  const res = await fetch(`/api${path}`)
  const body: unknown = await res.json().catch(() => null)
  if (!res.ok) {
    const message = z.object({ error: z.string() }).safeParse(body)
    throw new ApiError(
      res.status,
      message.success ? message.data.error : `Request failed (${res.status})`
    )
  }
  return schema.parse(body)
}

export const api = {
  vote: (voteId: string) => get(`/votes/${voteId}`, VoteDetail),
}
