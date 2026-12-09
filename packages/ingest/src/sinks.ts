/**
 * Where debates get written. Both sinks put one JSON object per key into the
 * `riksapp-data` bucket; only the transport differs.
 */
import { AwsClient } from "aws4fetch"
import { BUCKET } from "@workspace/shared"

export type Sink = {
  name: string
  /** How many uploads to run at once. */
  concurrency: number
  put: (key: string, body: string) => Promise<void>
}

async function check(res: Response, key: string): Promise<void> {
  if (!res.ok) throw new Error(`PUT ${key}: ${res.status} ${await res.text()}`)
}

/**
 * The bucket `pnpm dev` simulates, through its local S3 endpoint. The
 * credentials are the placeholders set in apps/web/cloudflare.config.ts.
 */
export function localSink(
  endpoint = process.env.LOCAL_S3_ENDPOINT ??
    "http://localhost:5173/cdn-cgi/local/r2/s3"
): Sink {
  const s3 = new AwsClient({
    accessKeyId: "local",
    secretAccessKey: "local",
    service: "s3",
    region: "auto",
  })
  return {
    name: `local bucket via ${endpoint}`,
    concurrency: 16,
    put: async (key, body) =>
      check(
        await s3.fetch(`${endpoint}/${BUCKET}/${key}`, {
          method: "PUT",
          body,
          headers: { "Content-Type": "application/json" },
        }),
        key
      ),
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

/**
 * The deployed bucket, through Cloudflare's API with the same token CI
 * deploys with. Retries when rate limited.
 */
export function cloudflareSink(): Sink {
  const { CLOUDFLARE_ACCOUNT_ID: account, CLOUDFLARE_API_TOKEN: token } =
    process.env
  if (!account || !token) {
    throw new Error("Set CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN")
  }
  const base = `https://api.cloudflare.com/client/v4/accounts/${account}/r2/buckets/${BUCKET}/objects`
  return {
    name: `R2 bucket ${BUCKET}`,
    concurrency: 4,
    put: async (key, body) => {
      for (let attempt = 1; ; attempt++) {
        const res = await fetch(`${base}/${encodeURIComponent(key)}`, {
          method: "PUT",
          body,
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
        })
        if ((res.status === 429 || res.status >= 500) && attempt < 5) {
          await sleep(2 ** attempt * 1000)
          continue
        }
        return check(res, key)
      }
    },
  }
}
