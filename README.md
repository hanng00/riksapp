# RiksApp

The Riksdag as a messaging app. Pick an MP and read their phone: debates are
group chats, interpellations are DMs with a minister, votes are reactions, and
motions are posts. Everything comes from [Riksdagens öppna data](https://data.riksdagen.se).

## Layout

```
apps/web            Vite + React + shadcn client, and the Worker that serves it
  src/              screens, components, TanStack Router + Query
  worker/           Hono API under /api: live from Riksdagen (edge-cached) + R2
  cloudflare.config.ts
apps/pipeline       nightly Workflow: Riksdagen's speech zip → bronze, silver, gold
packages/shared     zod schemas, Riksdagen URLs, chat rules, mappers
packages/ui         shadcn components and the RiksApp theme
```

One Worker serves both the app and `/api/*`, so there is one origin and one deploy.

Everything is fetched live from Riksdagen's API and cached at the edge, except whole debates. Those come from a nightly Cloudflare Workflow in `apps/pipeline`, in three layers:

- **Bronze:** Riksdagen's speech zip, copied as-is: `raw/anforande-202526.json.zip`.
- **Silver:** one row per speech, gzipped NDJSON per chamber day: `silver/speeches/rm=202526/HD0910.ndjson.gz`. Query it with DuckDB, e.g. `select party, count(*) from read_json('s3://riksapp-data/silver/speeches/*/*.ndjson.gz') group by all`.
- **Gold:** one JSON file per debate, the shape the app reads: `debates/202526/{id}.json`.

Riksdagen rebuilds each riksmöte's zip as speeches arrive, so each night the Workflow fetches the current year's zip and, if it changed, rewrites that year (about 10 s). The key layout lives in `packages/shared/src/storage.ts`.

Until a debate is stored (usually the night after), its chat shows the MP's own speeches and the ones right before and after each. The chamber's votes are always fetched live.

## Run locally

Needs Node 24 (`.nvmrc`) and pnpm 11.

```bash
pnpm install
```

```bash
pnpm dev
```

This starts the app at http://localhost:5173 and the pipeline Worker at http://localhost:5174; they share one local R2 bucket. To fill it with whole debates, with `pnpm dev` running:

```bash
pnpm ingest:local
```

That runs the Workflow for 2025/26. For more years, open `http://localhost:5174/run?rm=2023/24&rm=2024/25&force` (`force` rebuilds even if the zip hasn't changed).

Checks, as CI runs them:

```bash
pnpm typecheck && pnpm test && pnpm build
```

## Deploy

Infrastructure lives in each app's `cloudflare.config.ts`. `cf deploy` creates the R2 bucket and the Workflow's schedule (03:30 UTC).

`.github/workflows/ci.yml` runs the checks and a dry-run deploy of both Workers on every pull request, and deploys both on every push to `main`. It needs two repository secrets:

| Secret                  | What                                                                      |
| ----------------------- | ------------------------------------------------------------------------- |
| `CLOUDFLARE_API_TOKEN`  | API token with **Workers Scripts: Edit** and **Workers R2 Storage: Edit** |
| `CLOUDFLARE_ACCOUNT_ID` | your Cloudflare account id                                                |

### Backfill

The nightly run only covers the current riksmöte. To store older years, start the Workflow once from the dashboard (Workers → Workflows → riksapp-ingest → Trigger) with params like `{"rms": ["2022/23", "2023/24", "2024/25"]}`. Add `"force": true` to rebuild years whose zip hasn't changed, for example after changing how debates are built.
