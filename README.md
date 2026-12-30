# RiksApp

What the Riksdag decided this week, in plain Swedish. Hem shows the week's
votes and which parties got their way; each ärende shows what was decided and
who voted how; Parti shows a party's record; Trender follows questions over
time; and Sök finds any report. Everything comes from
[Riksdagens öppna data](https://data.riksdagen.se).

## Layout

```
apps/web            Vite + React + shadcn client, and the Worker that serves it
  src/              screens, components, TanStack Router + Query
  worker/           Hono API under /api and the MCP server at /mcp: live from Riksdagen (edge-cached) + R2 + D1
  cloudflare.config.ts
apps/pipeline       nightly Workflows: Riksdagen's bulk zips → R2 and the D1 model; speech zip → debates
packages/domain     pure rules and row types: votes, margins, rebels, search rows (no I/O)
packages/riksdagen  Riksdagen's formats: the dataset catalog, bulk files → domain rows
packages/store      the only code that knows SQL: D1 migrations, writes and reads
packages/shared     zod schemas, Riksdagen URLs, case and week rules, mappers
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

An ärende (`/api/cases/{dok_id}`) is read from the model in D1 (the report, its propositions and motions, each vote's facts) plus the stored debate. The first-round vote between reservations is only in the protocol's text, so that one is still fetched and parsed. What is still ahead (`/api/v1/front`: new government documents and planned decisions), the week (`/api/v1/week`, `/api/v1/weeks`), parties (`/api/v1/party`) and search (`/api/search`) are read from D1 too. Portraits (`/api/photo/{intressent_id}/192`) are Riksdagen's, through the edge cache.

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

Optional repository variable (not a secret): `CF_BEACON_TOKEN`, a [Cloudflare Web Analytics](https://developers.cloudflare.com/web-analytics/) site token (dashboard → Web Analytics → Add a site → manual setup). With it, the build adds Cloudflare's beacon: no cookies, page views per path, so `/arende/…` counts how many readers open a vote. Locally, put it in `apps/web/.env.production` as `VITE_CF_BEACON_TOKEN`.

### Is the data keeping up?

`/api/health/data` answers 200 while the model holds every build of Riksdagen's files, and 503 with the files that are behind when one was rebuilt over 36 hours ago and the nightly load hasn't picked it up. Point any uptime monitor at it to hear when the load stalls. Hem shows the newest vote it has at its end.

### Pages for search engines and shared links

The Worker writes every page before the app takes over (`apps/web/worker/page.ts`): its own title, description and canonical link, and its text inside `#root`, so a reader without scripts gets the answer too. Titles and answer lines come from `packages/shared/src/pages.ts`, which the app uses as well; the words of `/om` and `/ai` are there too. An ärende's page also carries its data as JSON, so the app opens with it instead of fetching it again.

"Ja" is a vote for the committee's proposal, not for the subject, so titles and answers name the proposal and never say a party was for or against a topic.

`/sitemap.xml` lists every decided ärende and every week with one, straight from D1. `/robots.txt` points to it. A new kind of page needs a route in `worker/routes/pages.ts` and its path in `runWorkerFirst` in `cloudflare.config.ts`.

**Share cards:** `/arende/…` pages carry the vote's og: tags: "147–146. Vad hade du röstat?", the headline, and `/api/og/{dok_id}?punkt=…`, a 1200×630 PNG with the score, the parties on each side and the question. The link opens the vote.

### The reel tool (prototype)

`/reel/HE01SoU3/2` is a prototype of a tool for reporters: one vote as a reel of about 20 seconds, ready to play, which leads them through the parts only they can add (which take, their comment on film, their name) and makes a video file in the browser. Nothing links to it. It covers this one vote: the takes, the words and what each claim rests on are written by hand in `apps/web/src/features/reel/model.ts`, and the reel refuses to load if the vote's record no longer backs them.

Every member is a dot. `dots.ts` says where all 349 are at any second, `paint.ts` draws a frame from the draft and the time alone, `sound.ts` synthesises the sound from the same shots, and `show.ts` plays it all on one clock and records it. Films stay in the browser; nothing is uploaded.

The preview is a phone with TikTok's, Reels' or Shorts' buttons on top (`AppOverlay.tsx`), which are never in the saved video. Words stay inside `SAFE` in `dots.ts`, the strictest of the margins the three apps give for ads.

To look at it without deploying, `pnpm --filter web preview:reel` builds it as static files in `apps/web/dist/reel-preview`, with the vote's data saved in the page. Filming needs https or localhost.

### AI apps (MCP)

`/mcp` is a [Model Context Protocol](https://modelcontextprotocol.io) server: people add `https://politikerkollen.org/mcp` as a custom connector in Claude, ChatGPT or another AI app, with no sign-in (step by step for readers at `/ai`), and can then ask about votes in their own words. It only reads, keeps nothing between requests, and answers from the same code as `/api`. The tools are in `apps/web/worker/mcp/server.ts`: `search`, `get_case`, `get_debate`, `get_questions` and `get_week`. To try it locally, with `pnpm dev` running:

```bash
curl http://localhost:5173/mcp -H 'Content-Type: application/json' -H 'Accept: application/json, text/event-stream' -d '{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"search","arguments":{"query":"gårdsförsäljning"}}}'
```

### Backfill

The nightly run covers the current riksmöte, and fills in the two before it when they aren't in the search index yet, so a new deploy needs no manual backfill. To store years further back, start the Workflow once from the dashboard (Workers → Workflows → riksapp-ingest → Trigger) with params like `{"rms": ["2022/23", "2023/24", "2024/25"]}`. Add `"force": true` to rebuild years whose zip hasn't changed, for example after changing how debates are built.
