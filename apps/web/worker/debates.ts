/** Whole debates as apps/pipeline stores them in R2. */
import { z } from "zod"
import { Debate, debateKey, debatesByDocKey } from "@workspace/shared"

export async function readDebate(
  bucket: R2Bucket,
  rm: string,
  id: string
): Promise<Debate | null> {
  const obj = await bucket.get(debateKey(rm, id))
  return obj && Debate.parse(await obj.json())
}

/** The debate about a document (a report or an interpellation), once stored. */
export async function debateAbout(
  bucket: R2Bucket,
  rm: string,
  dokId: string
): Promise<Debate | null> {
  const obj = await bucket.get(debatesByDocKey(rm))
  if (!obj) return null
  const ids = z.record(z.string(), z.array(z.string())).parse(await obj.json())[
    dokId
  ]
  return ids?.[0] ? readDebate(bucket, rm, ids[0]) : null
}
