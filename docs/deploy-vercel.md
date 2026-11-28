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

## Set up automatic deployment

1. Create two Vercel projects from this GitHub repository, with production branch `main`:

   | Project | Root Directory | Framework Preset | Build Command | Output Directory |
   |---|---|---|---|---|
   | API | `api` | Other | `npm run vercel-build` | `public` |
   | Web | `web` | Next.js | Default (`npm run build`) | Default |

   Use Node.js 22.x for both projects. The API build settings are already in `api/vercel.json`.
   Keep the custom function entry point and the current Vitest configuration.
   The first import may fail before environment variables are configured; finish setup below
   and deploy through Actions. Record both stable production domains, not deployment-specific URLs.

2. Provision managed PostgreSQL (for example Neon) and Redis with a Redis-protocol TLS URL
   (for example Upstash). Copy the actual connection URLs into the API project's Production
   environment variables. `REDIS_URL` must be `rediss://...`, not an HTTPS REST endpoint.
   If an integration uses different variable names, map them to the names in the table above.
   Set `DATABASE_URL_UNPOOLED` to the direct database URL for production migrations.

3. Set all the Production environment variables listed above in each Vercel project.
   Generate three separate random secrets for access JWT, refresh JWT and collection:

   ```sh
   openssl rand -base64 48
   ```

   Run this command separately for each secret. Use the web project's stable origin for
   `WEB_ORIGIN` and `NEXT_PUBLIC_API_URL`. Use the API project's stable origin for
   `API_PROXY_TARGET` and `INTERNAL_API_URL`. Do not append `/api/v1` to these origins.
   Keep `BILLING_ENABLED=false` and set `COLLECTOR_MODE=http`.

4. Create a [Vercel access token](https://vercel.com/account/tokens) scoped to the account/team
   containing both projects. In GitHub, open **Settings > Secrets and variables > Actions**
   and add these repository secrets:

   | Secret | Value |
   |---|---|
   | `VERCEL_TOKEN` | Vercel access token |
   | `VERCEL_ORG_ID` | Vercel team/account ID owning both projects |
   | `VERCEL_API_PROJECT_ID` | API project ID (`prj_...`) |
   | `VERCEL_WEB_PROJECT_ID` | Web project ID (`prj_...`) |
   | `COLLECT_SECRET` | Same collection secret configured on the API project |

   Project IDs are in each project's settings. The team/account ID is in the corresponding
   account/team settings. Alternatively, `vercel link` writes `orgId` and `projectId` to
   `.vercel/project.json`; do not commit that file or a token.

5. In the same GitHub settings, add the repository **variable** `API_URL` with the API's
   stable production origin. This is used by `.github/workflows/collect-prices.yml`.
   Ensure production deployment protection permits public requests to both projects;
   the browser proxy and scheduled collection must be able to reach the API.

6. Push the workflow/configuration changes to `main`. Each app's workflow now runs its existing
   checks and Docker build, then deploys production only if those jobs pass:

   - `.github/workflows/api.yml`: lint, typecheck, unit tests, PostgreSQL/Redis end-to-end tests,
     Docker build, then API deployment.
   - `.github/workflows/web.yml`: lint, typecheck, unit tests, Next.js build, Docker build,
     then web deployment.

   Only changes affecting the app, its workflow, or the root `.vercelignore` trigger that app's
   workflow. Pull requests run checks without deploying or receiving deployment credentials.
   Both workflows also support **Actions > api/web > Run workflow > main**. Use this for
   the initial rollout (API first, then web) or to apply Vercel environment-variable changes
   without a source change. Manual runs on other branches never deploy production.

7. After the API deploys, run **Actions > Collect gold prices > Run workflow** once to populate
   prices. Open the web home page, then verify registration, login, refresh after reloading,
   and a transaction. Check `https://<api>.vercel.app/api/v1/health` and confirm the scheduled
   collection workflow succeeds.

## How deployment works

The deploy jobs use pinned Vercel CLI `65.15.0` and run `vercel deploy --prod --yes` from the
repository root, with the corresponding `VERCEL_PROJECT_ID`. Vercel applies that project's
Root Directory (`api` or `web`), builds the uploaded source remotely with its own Production
environment variables, and promotes the successful deployment. Application secrets stay in
Vercel; Actions only needs Vercel credentials (and the collection secret for the scheduler).
The CI builds use test configuration; Vercel rebuilds using the production configuration.

Both app-level `vercel.json` files set `git.deploymentEnabled=false` so Vercel's Git integration
does not create a second deployment before CI finishes. CLI deployment remains enabled.
The root `.vercelignore` excludes local env files and generated output for repository-root
uploads; the app-level ignore files also remain available for app-directory uploads.

Deployments of each app are serialized, and an active deployment is not cancelled by a new push.
The API and web still release independently, so keep cross-app API changes backward compatible.
Production API builds apply Prisma migrations before deployment; use additive migrations that
also work with the currently running version. A failed later build/deployment does not undo a
migration. Rolling back a Vercel deployment does not roll back the database.

References: [Vercel CLI deploy](https://vercel.com/docs/cli/deploy),
[Git deployment configuration](https://vercel.com/docs/project-configuration/git-configuration).

## Known limits

- Cold starts: the first request after the API has been idle takes a few seconds.
- Server-side rendering of the home page calls the API from Vercel's IPs, which share the
  per-IP public rate limit (`THROTTLE_PUBLIC_LIMIT`, 60/min by default).
- GitHub scheduled workflows can start several minutes late, and GitHub disables them after
  60 days without repository activity.
- Preview deployments of the web project cannot log in: `WEB_ORIGIN` only allows the production origin.
- Free tiers of Neon and Upstash have storage and request quotas; check their dashboards.
