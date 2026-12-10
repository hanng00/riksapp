# RiksApp

The Riksdag as a messaging app. Every ärende is a group chat (proposition,
motions, committee, debate) that ends in a vote you can answer as a poll;
every question to a minister is a DM; "Idag i Riksdagen" shows the day as
stories; and search finds any of it. Under Ledamöter you can also pick an MP
and read their phone. Everything comes from [Riksdagens öppna data](https://data.riksdagen.se).

## Layout

```
apps/web            Vite + React + shadcn client, and the Worker that serves it
  src/              screens, components, TanStack Router + Query
  worker/           Hono API under /api: live from Riksdagen (edge-cached) + R2 + D1
  cloudflare.config.ts
apps/pipeline       nightly Workflows: Riksdagen's bulk zips → R2 and the D1 model; speech zip → debates
packages/domain     pure rules and row types: votes, margins, rebels, search rows (no I/O)
packages/riksdagen  Riksdagen's formats: the dataset catalog, bulk files → domain rows
packages/store      the only code that knows SQL: D1 migrations, writes and reads
packages/shared     zod schemas, Riksdagen URLs, chat, case and DM rules, mappers
packages/ui         shadcn components and the RiksApp theme
```

One Worker serves both the app and `/api/*`, so there is one origin and one deploy.

Everything is fetched live from Riksdagen's API and cached at the edge, except whole debates. Those come from a nightly Cloudflare Workflow in `apps/pipeline`, in three layers:

- **Bronze:** Riksdagen's speech zip, copied as-is: `raw/anforande-202526.json.zip`.
- **Silver:** one row per speech, gzipped NDJSON per chamber day: `silver/speeches/rm=202526/HD0910.ndjson.gz`. Query it with DuckDB, e.g. `select party, count(*) from read_json('s3://riksapp-data/silver/speeches/*/*.ndjson.gz') group by all`.
- **Gold:** one JSON file per debate, the shape the app reads: `debates/202526/{id}.json`, plus `debates/202526/by-doc.json`, which debates were about which report or interpellation.

The model lives in one D1 database, `riksapp`, loaded from Riksdagen's bulk datasets (from 2022/23 on): reports, propositions, motions, interpellations and written questions with their activities, committee points and reservations; every member's vote in every vote; and every member. Each night the `Ingest` Workflow reads Riksdagen's dataset catalog and starts one `LoadFile` Workflow per zip that changed, four at a time. Each copies its zip as-is to R2 (`raw/{dataset}/{file}@{built}.zip`), loads its rows, and records the file in `source_file`, so the next night skips it. A file that fails is retried on its own without holding up the rest.

While loading, the pipeline also writes:

- **Vote facts:** per vote, its margin and whether the absent could have changed it (`vote_fact`), each party's votes and line (`party_vote`), and each member who broke it (`deviation`). They feed "Se röster" (`/api/votes/{votering_id}`).
- **Search:** every report, proposition, interpellation and written question in `docs`, with an FTS5 index using the trigram tokenizer, so "försäljning" finds "gårdsförsäljning". It feeds the home list and `/api/search`.

The schema is in `packages/store/src/migrations.ts`; the Workflow applies it before loading.

Riksdagen rebuilds each riksmöte's zip as speeches arrive, so each night the Workflow fetches the current year's zip and, if it changed, rewrites that year (about 10 s). The key layout lives in `packages/shared/src/storage.ts`.

Until a debate is stored (usually the night after), its chat shows the MP's own speeches and the ones right before and after each. The chamber's votes are always fetched live.

An ärende (`/api/cases/{dok_id}`) and a DM (`/api/dms/{dok_id}`) are read from the model in D1 (the report, its propositions and motions, each vote's facts; questions and their answers) plus the stored debate. The first-round vote between reservations is only in the protocol's text, so that one is still fetched and parsed. "Idag i Riksdagen" (`/api/today`) is live, cached for 10 minutes, since today's votes reach the model only at night.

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

That runs the Workflow: it loads every changed bulk zip into the local D1 and builds 2025/26's debates. For more years of debates, open `http://localhost:5174/run?rm=2023/24&rm=2024/25&force` (`force` reloads and rebuilds even if nothing changed).

Checks, as CI runs them:

```bash
pnpm typecheck && pnpm test && pnpm build
```

## Deploy

Infrastructure lives in each app's `cloudflare.config.ts`. `cf deploy` creates the R2 bucket, the D1 database and the Workflow's schedule (03:30 UTC).

`.github/workflows/ci.yml` runs the checks and a dry-run deploy of both Workers on every pull request, and deploys both on every push to `main`. It needs two repository secrets:

| Secret                  | What                                                                                    |
| ----------------------- | --------------------------------------------------------------------------------------- |
| `CLOUDFLARE_API_TOKEN`  | API token with **Workers Scripts: Edit**, **Workers R2 Storage: Edit** and **D1: Edit** |
| `CLOUDFLARE_ACCOUNT_ID` | your Cloudflare account id                                                              |

### Backfill

The nightly run covers the current riksmöte, and fills in the two before it when they aren't in the search index yet, so a new deploy needs no manual backfill. To store years further back, start the Workflow once from the dashboard (Workers → Workflows → riksapp-ingest → Trigger) with params like `{"rms": ["2022/23", "2023/24", "2024/25"]}`. Add `"force": true` to rebuild years whose zip hasn't changed, for example after changing how debates are built.
