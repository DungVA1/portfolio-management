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

GitHub Actions (.github/workflows/collect-prices.yml) ──fetch──> BTMC
              │
              └──POST /api/v1/internal/collect (price payload)──> api
```

- **Same origin for the browser.** Separate `*.vercel.app` projects are different sites, so the
  refresh cookie would never be sent cross-site. The web project proxies `/api/v1/*` to the API,
  and the browser only talks to the web origin.
- **API as a function.** `api/api/index.js` re-exports `dist/serverless.js`, compiled by
  `nest build` (tsc keeps the decorator metadata that Nest DI and ValidationPipe need).
  `api/vercel.json` rewrites every path to that function.
- **Static output.** Vercel's Other preset requires a nonempty `public/` output directory.
  Keep `api/public/robots.txt` committed and included in uploads. Creating an empty directory
  with `mkdir -p public` alone fails with `STATIC_BUILD_EMPTY_OUT_DIR`. NestJS still compiles
  to `dist/`, which is loaded by the function; do not use `dist/` as the static output directory.
- **No BullMQ on serverless.** `COLLECTOR_MODE=http` turns the scheduler off. GitHub Actions
  compiles the existing adapter, fetches BTMC on the runner and submits the price payload with
  `COLLECT_SECRET` (same cadence as `PRICE_CRON`, plus 23:55). The API validates, stores and
  invalidates caches; it does not fetch BTMC for payload submissions. This avoids the observed
  `UND_ERR_CONNECT_TIMEOUT` from Vercel to BTMC. Runner access still needs a successful live run.
- **Migrations** run at the end of production builds only (`scripts/migrate-on-vercel-production.sh`),
  through Neon's unpooled connection. The initial database seed then creates missing plans and
  the initial ADMIN/PRO account. Reruns preserve changed passwords and plan configuration. See
  [initial account details](../api/docs/plan-settings.md#initial-database-seed) and change the
  bootstrap password in Account settings after initialization. Preview deployments never migrate or seed.
- Local development and Docker are unchanged (`COLLECTOR_MODE=worker` is the default).

## Environment variables

API project (Production):

| Name | Value |
|---|---|
| `NODE_ENV` | `production` |
| `NODE_OPTIONS` | `--experimental-require-module` (Node runtime option required for CommonJS dependencies loading NestJS 12 ESM packages) |
| `TIMEZONE` | `Asia/Ho_Chi_Minh` (default; use this app setting instead of Vercel's reserved `TZ`) |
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

## Set up GitHub automatic deployment

1. Push these configuration changes to GitHub, then import this repository into Vercel twice.
   Use production branch `main` and Node.js 22.x for both projects:

   | Project | Root Directory | Framework Preset | Build Command | Output Directory |
   |---|---|---|---|---|
   | API | `api` | Other | `npm run vercel-build` | `public` |
   | Web | `web` | Next.js | Default (`npm run build`) | Default |

   The API build settings are already in `api/vercel.json`. Keep its custom function entry
   point and the current Vitest configuration. Record both stable production domains,
   not deployment-specific URLs. If an initial import fails because configuration is missing,
   complete the following steps and redeploy from Vercel.

2. Provision managed PostgreSQL (for example Neon) and Redis (for example Upstash).
   Set `DATABASE_URL` to the PostgreSQL application connection URL and
   `DATABASE_URL_UNPOOLED` to its direct connection URL for production migrations.
   Set `REDIS_URL` to the Redis-protocol TLS URL (`rediss://...`), not an HTTPS REST endpoint.
   Map integration variables to these exact names if necessary.

3. In **Vercel > API project > Settings > Environment Variables**, add the Production
   variables in the API table above. Generate separate values for `JWT_ACCESS_SECRET`,
   `JWT_REFRESH_SECRET`, and `COLLECT_SECRET` by running this command three times:

   ```sh
   openssl rand -base64 48
   ```

   Use the web project's stable origin for `WEB_ORIGIN`. Set `COLLECTOR_MODE=http`,
   `TRUST_PROXY=true`, and `BILLING_ENABLED=false`. Keep secrets in Vercel, never in Git.

4. In the web project's **Environment Variables**, set these Production variables:

   | Name | Value |
   |---|---|
   | `NEXT_PUBLIC_API_URL` | Web project's own stable origin, e.g. `https://<web>.vercel.app` |
   | `API_PROXY_TARGET` | API project's stable origin, e.g. `https://<api>.vercel.app` |
   | `INTERNAL_API_URL` | Same API origin |

   Do not append `/api/v1` to these origins. The browser calls the web origin, which proxies
   API requests so refresh cookies remain first-party. Environment changes require a new
   deployment; `NEXT_PUBLIC_API_URL` and the proxy rewrite are baked into the web build.

5. In Vercel, redeploy the API first, then the web project after environment setup.
   Check `https://<api>.vercel.app/api/v1/health`. Ensure production deployment protection
   allows public requests to both projects, including calls to the API from the web proxy
   and the price collection workflow.

6. Keep GitHub Actions for scheduled price collection. In **GitHub > Settings > Secrets and
   variables > Actions**, add:

   | Type | Name | Value |
   |---|---|---|
   | Variable | `API_URL` | API project's stable production origin |
   | Secret | `COLLECT_SECRET` | Same value as the API's `COLLECT_SECRET` |

   Run **Actions > Collect gold prices > Run workflow** once to populate the price history.
   The existing workflow then collects prices automatically on its schedule.
   No `VERCEL_TOKEN`, organization ID, or project ID is needed in GitHub; remove any
   `VERCEL_*` deployment secrets added for the previous custom deployment setup if unused elsewhere.

7. Open the web home page and verify prices, registration, login, refresh after reloading,
   and a transaction. Subsequent pushes or merges to `main` automatically deploy through
   Vercel's GitHub integration. Redeploy through Vercel after changing environment variables.

## How deployment works

To copy existing local gold-price history into the hosted database through HTTPS, deploy the API
import endpoint first, then follow [the gold-price transfer guide](../api/docs/transfer-gold-prices.md).
It supports dry runs and Docker, preserves source/timestamps, skips duplicates and transfers no
user or portfolio records. It does not require BTMC access from Vercel or the destination DB URL.

Vercel builds each app from its configured Root Directory with that project's own environment
variables. GitHub Actions retains the existing lint, typecheck, test and Docker-build jobs;
these jobs do not deploy. Vercel deployments and Actions checks run independently by default.
To keep failed changes off `main`, require the applicable CI checks in GitHub branch protection
or a ruleset and merge through pull requests. Path-filtered workflows do not run on every PR,
so scope required-check rules appropriately; an absent required check can block a merge.

The API and web release independently. Keep cross-app API changes backward compatible.
Production API builds apply Prisma migrations before deployment; use additive migrations that
also work with the currently running version. A failed later build/deployment does not undo a
migration. Rolling back a Vercel deployment does not roll back the database.

Preview deployments need their own environment configuration and isolated test database/Redis
if enabled. Do not point previews at production financial data. Preview API builds skip migrations;
prepare the preview database schema separately. The production setup here does not configure
working authenticated previews.

References: [Vercel GitHub integration](https://vercel.com/docs/git/vercel-for-github),
[monorepo projects](https://vercel.com/docs/monorepos).

## Known limits

- **BTMC connection timeouts from Vercel:** deploy the API ingestion change before running the
  updated collection workflow. Otherwise the old endpoint will not accept the new payload.
  The workflow has separate fetch and submit steps so a runner-side source failure is distinct
  from an API ingestion failure. It requires only `API_URL` and `COLLECT_SECRET`, as before.
  If fetching also fails from GitHub, inspect that step's error; do not bypass source protections.
- **NestJS 12 module loading:** if runtime logs show `ERR_REQUIRE_ESM` in
  `@nestjs/throttler` while requiring `@nestjs/common`, set the API project's Vercel
  `NODE_OPTIONS=--experimental-require-module` and redeploy. NestJS 12 is ESM-only;
  some companion packages use CommonJS and need Node's `require(esm)` support, which
  Lambda runtimes disable by default. This is a Node startup option, not an application
  setting: configure it on the platform, not through the app's dotenv loader, which runs
  after Node has started. See the [NestJS migration guide](https://docs.nestjs.com/migration-guide#nodejs-requirements).
- Cold starts: the first request after the API has been idle takes a few seconds.
- Server-side rendering of the home page calls the API from Vercel's IPs, which share the
  per-IP public rate limit (`THROTTLE_PUBLIC_LIMIT`, 60/min by default).
- GitHub scheduled workflows can start several minutes late, and GitHub disables them after
  60 days without repository activity.
- Preview deployments of the web project cannot log in: `WEB_ORIGIN` only allows the production origin.
- Free tiers of Neon and Upstash have storage and request quotas; check their dashboards.
