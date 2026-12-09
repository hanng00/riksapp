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
packages/shared     zod schemas, Riksdagen URLs, chat rules, mappers
packages/ingest     nightly job: Riksdagen's speech zip → whole debates in R2
packages/ui         shadcn components and the RiksApp theme
```

One Worker serves both the app and `/api/*`, so there is one origin and one deploy.

Everything is fetched live from Riksdagen's API and cached at the edge, except whole debates. Those come from a nightly job that reads Riksdagen's speech zip and stores one JSON file per debate in R2. Until a debate is stored (usually the day after), its chat shows the MP's own speeches and the ones right before and after each. The chamber's votes are always fetched live.

## Run locally

Needs Node 24 (`.nvmrc`) and pnpm 11.

```bash
pnpm install
```

```bash
pnpm dev
```

The app runs at http://localhost:5173, Worker and a local R2 bucket included. To fill that bucket with whole debates, leave `pnpm dev` running and in another terminal:

```bash
pnpm ingest:local
```

Add `-- --rm 2024/25` for another riksmöte. It downloads a 20–30 MB zip into `packages/ingest/.cache` the first time.

Checks, as CI runs them:

```bash
pnpm typecheck && pnpm test && pnpm build
```

## Deploy

All infrastructure is in `apps/web/cloudflare.config.ts`; `cf deploy` creates the R2 bucket if it doesn't exist.

- `.github/workflows/ci.yml` runs the checks and a `cf deploy --dry-run` on every pull request, and deploys on every push to `main`.
- `.github/workflows/ingest.yml` stores the last 14 days of debates every night at 03:30 UTC. Run it by hand with **all** ticked once after the first deploy to store the whole riksmöte.

Both use the same two repository secrets:

| Secret | What |
| --- | --- |
| `CLOUDFLARE_API_TOKEN` | API token with **Workers Scripts: Edit** and **Workers R2 Storage: Edit** |
| `CLOUDFLARE_ACCOUNT_ID` | your Cloudflare account id |

To deploy by hand: `pnpm --filter web build` then `pnpm --filter web exec cf deploy --prebuilt`.
