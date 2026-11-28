# Deploying on Vercel (free / Hobby plan)

Hobby is for personal, non-commercial use only. Turning on paid features (`BILLING_ENABLED`) makes
the project commercial and needs a paid Vercel plan.

## Architecture

```
browser ──> https://<web>.vercel.app            Vercel project "web" (Next.js, root: web/)
              │  /api/v1/*  (Next.js rewrite, API_PROXY_TARGET)
              ▼
            https://<api>.vercel.app            Vercel project "api" (NestJS as one Vercel Function, root: api/)
              │                    │
              ▼                    ▼
            Neon Postgres       Upstash Redis   (Vercel Marketplace, free tiers)

GitHub Actions (.github/workflows/collect-prices.yml) ──POST /api/v1/internal/collect──> api
```

- **Same origin for the browser.** Separate `*.vercel.app` projects are different sites, so the
  refresh cookie would never be sent cross-site. The web project proxies `/api/v1/*` to the API,
  and the browser only talks to the web origin.
- **API as a function.** `api/api/index.js` re-exports `dist/serverless.js`, compiled by
  `nest build` (tsc keeps the decorator metadata that Nest DI and ValidationPipe need).
  `api/vercel.json` rewrites every path to that function.
- **No BullMQ on serverless.** `COLLECTOR_MODE=http` turns the scheduler off; GitHub Actions calls
  the collect endpoint with `COLLECT_SECRET` (same cadence as `PRICE_CRON`, plus 23:55).
- **Migrations** run at the end of production builds only (`scripts/migrate-on-vercel-production.sh`),
  through Neon's unpooled connection. Preview deployments never migrate.
- Local development and Docker are unchanged (`COLLECTOR_MODE=worker` is the default).

## Environment variables

API project (Production):

| Name | Value |
|---|---|
| `NODE_ENV` | `production` |
| `DATABASE_URL`, `DATABASE_URL_UNPOOLED` | set by the Neon integration |
| `REDIS_URL` | Upstash Redis `rediss://` URL (set by the integration) |
| `WEB_ORIGIN` | `https://<web>.vercel.app` |
| `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET` | two different random values (`openssl rand -base64 48`) |
| `TRUST_PROXY` | `true` (Vercel sets `X-Forwarded-For`) |
| `COLLECTOR_MODE` | `http` |
| `COLLECT_SECRET` | random value, also stored as a GitHub Actions secret |

Web project (Production):

| Name | Value |
|---|---|
| `NEXT_PUBLIC_API_URL` | `https://<web>.vercel.app` (its own origin: calls go through the rewrite) |
| `API_PROXY_TARGET` | `https://<api>.vercel.app` |
| `INTERNAL_API_URL` | `https://<api>.vercel.app` (server-side rendering calls the API directly) |

GitHub repository: variable `API_URL` = `https://<api>.vercel.app`, secret `COLLECT_SECRET`.

## Deploy

```sh
npx vercel@65.15.0 login
cd api && npx vercel@65.15.0 deploy --prod   # after linking and setting the env vars above
cd ../web && npx vercel@65.15.0 deploy --prod
```

`.vercelignore` in each project keeps local `.env` files and build output out of the upload.

## Known limits

- Cold starts: the first request after the API has been idle takes a few seconds.
- Server-side rendering of the home page calls the API from Vercel's IPs, which share the
  per-IP public rate limit (`THROTTLE_PUBLIC_LIMIT`, 60/min by default).
- GitHub scheduled workflows can start several minutes late, and GitHub disables them after
  60 days without repository activity.
- Preview deployments of the web project cannot log in: `WEB_ORIGIN` only allows the production origin.
- Free tiers of Neon and Upstash have storage and request quotas; check their dashboards.
