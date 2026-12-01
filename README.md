# Portfolios management

SJC gold price tracker and gold portfolio manager. One repository, two apps that are built and
deployed independently. `PLAN.md` is the source of truth for scope and decisions.

| Path | What |
|---|---|
| `api/` | NestJS API (prices, collector, auth, portfolios, analytics). See `api/README.md` and `api/docs/` |
| `web/` | Next.js web app. See `web/README.md` |
| `docker-compose.yml`, `.env.example` | **Local development only**: postgres, redis, and the built api/web images |
| `scripts/check-local-env.mjs` | checks the local compose files against each app's env contract |
| `.github/workflows/` | `api.yml` and `web.yml` run only when their folder changes; `local-env.yml` checks the compose files |

## Local development

```bash
cp .env.example .env               # local postgres/redis credentials
cp api/.env.example api/.env       # api env (same DB/Redis passwords as .env)
cp web/.env.example web/.env.local # web env
docker compose up --build          # whole stack: http://localhost:3000 (web), http://localhost:3001/api/v1 (api)
```

For hot reload, run only the infrastructure (`docker compose up -d postgres redis`) and start each app
with `npm run start:dev` (api) and `npm run dev` (web).

## Deployment

api and web are deployed separately, each from its own image with its own environment (PLAN.md 4.5).
The CI workflows build and test each image; they do not collect live prices. Collect locally
and use the [Gold price-transfer guide](api/docs/transfer-gold-prices.md) to sync hosted prices.

Free hosting on Vercel (Hobby, personal use): see [docs/deploy-vercel.md](docs/deploy-vercel.md).
