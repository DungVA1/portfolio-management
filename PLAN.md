# PLAN: SJC Gold Price Tracker and Portfolio Manager

> This file is the source of truth for Claude Code. Read all of it before writing code. Work through the phases in order; each phase must run end to end and have tests. If anything is unclear or cannot be verified, **ask the user**. Do not guess.

**Language rule:** everything is in English: code, comments, identifiers, commit messages, docs, API messages and error codes, log messages, env var names and validation messages. The UI is internationalised (see section 10).

## 1. Goals and scope

- Collect SJC gold prices in Vietnam and store the history.
- A **public home page (no login)** draws a chart of the gold price over time.
- Logged-in users can create buy/sell gold transactions (price, quantity in chi/cay, time).
- Portfolio summary: average cost, quantity by unit, chart over time of buys/sells, current value, profit/loss, total value across all portfolios.
- Portfolios support **GOLD**, **CRYPTO**, and **BANKING**. See the multi-asset decisions below. Numeric limits apply across all portfolio types.
- **Out of scope for now:** OAuth, automated crypto price collection, mobile app, AI features (leave room, section 13), payments and paid plans (section 16: the app is **completely free** today; only the feature-gating skeleton is built).

## 2. Decisions already made

| Topic | Decision |
|---|---|
| Price source | **BTMC (btmc.vn) HTML, SJC bar row**, confirmed by the user on 2026-11-28 after the phase 0 spike found sjc.com.vn behind a Cloudflare challenge (`api/docs/price-source.md`) |
| Gold type | SJC gold bars |
| Portfolio valuation | Use the **buy price** (dealer buyback price) for holdings value and P&L; market charts show both dealer quotes |
| Cost basis | **Weighted average**, see section 8 |
| Backend | NestJS (TypeScript) |
| Frontend | Next.js (App Router) + TypeScript, responsive web first |
| Database | PostgreSQL (pgvector image, ready for future AI use) |
| Cache / queue / rate-limit store | Redis |
| Auth | JWT (email + password). OAuth later |
| Rate limiting | Required on the public chart/price API and on auth endpoints |
| Passwords | Hashed with argon2id before storing; never store or log a plain password |
| Configuration | **Each app has its own env file and its own validated schema** (section 4). Nothing is shared between api and web at runtime |
| Deployment | **api and web are built and deployed separately on different nodes**, each with its own image and env. The root `docker-compose.yml` and root `.env` are **local development only** |
| Monetisation | Free today. All features go through an **entitlements** layer from day one so paid plans can be enabled later (section 16) |

## 3. Architecture and folder structure

```
<parent folder>/                    # LOCAL DEVELOPMENT helpers only, never deployed
├── docker-compose.yml          # local postgres, redis, adminer (+ optional "app" profile to run the built images)
├── .env.example                # local infrastructure credentials only; copy to .env (never commit)
├── scripts/
│   └── check-local-env.mjs     # CI check: root .env.example and docker-compose.yml agree (section 4.6)
└── portfolios-management/
    ├── PLAN.md                 # this file
    ├── docs/                   # price-source.md etc.
    ├── api/                    # NestJS, deployed on its own node
    │   ├── Dockerfile
    │   ├── .env.example        # the api's env contract; copy to api/.env for local dev
    │   ├── prisma/schema.prisma
    │   └── src/
    │       ├── main.ts
    │       ├── app.module.ts
    │       ├── common/         # filters, interceptors, decimal utils, units, features
    │       ├── config/env.ts   # the ONLY place in api that reads process.env (section 4)
    │       ├── prisma/         # PrismaModule, PrismaService
    │       ├── auth/           # register, login, refresh, guards
    │       ├── users/
    │       ├── prices/         # public chart API, current price service
    │       ├── collector/      # price collection job + adapters/
    │       ├── portfolios/
    │       ├── transactions/
    │       ├── analytics/      # cost basis, P&L, value-over-time series
    │       ├── health/
    │       ├── entitlements/   # feature access by plan (section 16), built in phase 2
    │       ├── billing/        # placeholder only (section 16), built in phase 5
    │       └── ai/             # placeholder only (section 13), not built yet
    └── web/                    # Next.js, deployed on its own node
        ├── Dockerfile
        ├── .env.example        # the web's env contract; copy to web/.env.local for local dev
        ├── public/             # keep this folder (add .gitkeep); the Dockerfile copies it
        └── src/
            ├── env.ts          # the ONLY place in web that reads process.env (section 4)
            └── app/ ...
```

> **Layout decision (2026-11-28, user):** one git repository (monorepo) holds `api/`, `web/`, the
> single local `docker-compose.yml`, the root `.env.example`, `scripts/check-local-env.mjs` and this
> plan. `docker compose up --build` builds and runs the whole stack locally. api and web are still
> built and deployed **independently**: `.github/workflows/api.yml` and `web.yml` run only when their
> own folder changes, each builds its own image with its own env (section 4.5).

Technology details:

- **API:** NestJS, Prisma ORM, `@nestjs/config`, `@nestjs/jwt`, `@nestjs/throttler` with Redis storage, BullMQ (price collection job), `argon2`, `zod` (env and input validation; `class-validator` is acceptable for DTOs), `helmet`, Swagger (`@nestjs/swagger`), `decimal.js` for money math.
- **Web:** Next.js, Ant Design (shared UI components and theme), Tailwind (layout), ECharts, TanStack Query, react-hook-form + zod, `next-intl` (or equivalent) for i18n.
- **Tests:** Jest (api), Vitest or Jest + Testing Library (web), Playwright for a few key end-to-end flows at the end.
- **Conventions:** `npm` (with `package-lock.json`, because the Dockerfiles use `npm ci`). Node 22. **Keep `prisma` in `dependencies`** (not devDependencies) so the production image can run `prisma migrate deploy`. With Prisma 7 or later (needs `prisma.config.ts`), add `COPY prisma.config.ts ./` to the runtime stage of `api/Dockerfile` and verify that the `migrate` service succeeds with `docker compose up --build`.

## 4. Environment configuration (load and validate everything)

### 4.1 Principles

1. **Each app owns its env contract.** Every env var an app uses is declared in that app's schema and validated at startup. Nothing reads `process.env` directly anywhere else.
   - API: `api/src/config/env.ts` and `api/.env.example`. Web: `web/src/env.ts` and `web/.env.example`.
   - The apps never import from each other and never read each other's env files. A variable needed by both is declared separately in each (for example the API URL).
   - Enforce with ESLint `no-process-env` (or `n/no-process-env`), allowing it only in those two files and in framework config files that cannot import them (document each exception).
2. **Fail fast.** On invalid or missing config the process prints one readable error listing **all** problems (variable name + reason) and exits with code 1. It must **never print the value** of a variable whose name contains `SECRET`, `PASSWORD`, `TOKEN`, or `KEY`, and must never print `DATABASE_URL` or `REDIS_URL` in full (they contain passwords).
3. **Typed access.** Parse once, then inject a typed `Env` object (API: a Nest provider or `ConfigService<Env, true>`; web: import from `src/env.ts`). Code never parses strings itself.
4. **No insecure defaults.** Secrets, URLs and passwords have no defaults. Only non-security tuning values (ports, TTLs, limits, cron) have defaults.
5. **Production is stricter than development** (refinements in 4.3).
6. **Parse carefully:**
   - Booleans: **never** use `z.coerce.boolean()` (the string `"false"` becomes `true`). Accept exactly `"true"` or `"false"`.
   - Numbers: `z.coerce.number().int()` plus explicit min/max. Reject `NaN` and empty strings.
   - Empty string is treated as missing.
   - Unknown variables in the environment are ignored (the container has `PATH`, etc.).

### 4.2 Env files and variable reference

api and web are deployed separately, so **each has its own env file and no variable file is shared**. The repo root `.env` exists only to run local infrastructure.

| File | Used by | Where it is used | Committed template |
|---|---|---|---|
| `api/.env` | api | Local development only. In production the api node gets the same variables from its own secret manager or platform environment | `api/.env.example` |
| `web/.env.local` | web | Local development only. In production the web node / build pipeline provides them | `web/.env.example` |
| `.env` (repo root) | docker compose | **Local development only**: local PostgreSQL, Redis and adminer. Never deployed, never read by api or web | `.env.example` |

**api (`api/.env.example`)**

| Variable | Required | Rule | Default |
|---|---|---|---|
| `NODE_ENV` | no | `development` \| `test` \| `production` | `development` |
| `PORT` | no | integer 1-65535 | `3001` |
| `TIMEZONE` | no | valid IANA time zone | `Asia/Ho_Chi_Minh` |
| `DATABASE_URL` | **yes** | `postgres://` or `postgresql://` URL | none |
| `REDIS_URL` | **yes** | `redis://` or `rediss://` URL | none |
| `WEB_ORIGIN` | **yes** | URL of the web app (CORS); `https` in production | none |
| `JWT_ACCESS_SECRET` | **yes** | at least 32 characters | none |
| `JWT_REFRESH_SECRET` | **yes** | at least 32 characters, **different** from the access secret | none |
| `JWT_ACCESS_TTL` | no | duration like `15m`, `1h`, `30d` | `15m` |
| `JWT_REFRESH_TTL` | no | duration like `15m`, `1h`, `30d` | `30d` |
| `THROTTLE_PUBLIC_LIMIT` | no | integer >= 1 | `60` |
| `THROTTLE_PUBLIC_TTL_SECONDS` | no | integer >= 1 | `60` |
| `THROTTLE_AUTH_LIMIT` | no | integer >= 1 | `10` |
| `THROTTLE_AUTH_TTL_SECONDS` | no | integer >= 1 | `60` |
| `TRUST_PROXY` | no | `true` \| `false` | `false` |
| `BILLING_ENABLED` | no | `true` \| `false` | `false` |
| `PRICE_SOURCE` | no | `btmc` (only sources with an adapter; sjc.com.vn blocks automated access, see `api/docs/price-source.md`) | `btmc` |
| `PRICE_CRON` | no | valid 5-field cron expression | `*/30 8-18 * * *` |

**web (`web/.env.example`)**

| Variable | Required | Rule | Default |
|---|---|---|---|
| `NODE_ENV` | no | `development` \| `test` \| `production` | `development` |
| `PORT` | no | integer 1-65535 | `3000` |
| `NEXT_PUBLIC_API_URL` | **yes** | URL of the API as seen by the **browser**. Inlined at build time (also a Docker build arg) | none |
| `INTERNAL_API_URL` | **yes** | URL the Next.js **server** uses to reach the API from the web node (may equal the public URL) | none |

**repo root (`.env.example`, local infrastructure only)**

| Variable | Required | Rule | Default |
|---|---|---|---|
| `POSTGRES_USER` | no | non-empty | `portfolios` |
| `POSTGRES_PASSWORD` | **yes** | alphanumeric only (embedded in URLs) | none |
| `POSTGRES_DB` | no | non-empty | `portfolios` |
| `POSTGRES_PORT` | no | integer 1-65535 | `5432` |
| `REDIS_PASSWORD` | **yes** | alphanumeric only (embedded in URLs) | none |
| `REDIS_PORT` | no | integer 1-65535 | `6379` |
| `ADMINER_PORT` | no | integer 1-65535 | `8080` |

### 4.3 Reference schema for the API (adapt to the installed zod version)

```ts
// api/src/config/env.ts
import { z } from 'zod';

const bool = z.enum(['true', 'false']).transform((v) => v === 'true');
const port = z.coerce.number().int().min(1).max(65535);
const positiveInt = z.coerce.number().int().min(1);
const duration = z.string().regex(/^\d+(ms|s|m|h|d)$/, 'must look like 15m, 1h or 30d');
const secret = z.string().min(32, 'must be at least 32 characters');
const PLACEHOLDERS = /(change.?me|secret|password|example|test|default)/i;

export const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: port.default(3001),
    TIMEZONE: z.string().refine(isValidTimeZone, 'must be a valid IANA time zone').default('Asia/Ho_Chi_Minh'),

    DATABASE_URL: z.string().url().refine((u) => /^postgres(ql)?:\/\//.test(u), 'must be a postgres:// URL'),
    REDIS_URL: z.string().url().refine((u) => /^rediss?:\/\//.test(u), 'must be a redis:// URL'),
    WEB_ORIGIN: z.string().url(),

    JWT_ACCESS_SECRET: secret,
    JWT_REFRESH_SECRET: secret,
    JWT_ACCESS_TTL: duration.default('15m'),
    JWT_REFRESH_TTL: duration.default('30d'),

    THROTTLE_PUBLIC_LIMIT: positiveInt.default(60),
    THROTTLE_PUBLIC_TTL_SECONDS: positiveInt.default(60),
    THROTTLE_AUTH_LIMIT: positiveInt.default(10),
    THROTTLE_AUTH_TTL_SECONDS: positiveInt.default(60),

    TRUST_PROXY: bool.default('false'),
    BILLING_ENABLED: bool.default('false'),

    PRICE_SOURCE: z.enum(['sjc', 'pnj', 'btmc']).default('sjc'),
    PRICE_CRON: z.string().refine(isValidCron, 'must be a valid 5-field cron expression').default('*/30 8-18 * * *'),
  })
  .superRefine((env, ctx) => {
    if (env.JWT_ACCESS_SECRET === env.JWT_REFRESH_SECRET) {
      ctx.addIssue({ code: 'custom', path: ['JWT_REFRESH_SECRET'], message: 'must differ from JWT_ACCESS_SECRET' });
    }
    if (env.NODE_ENV === 'production') {
      for (const k of ['JWT_ACCESS_SECRET', 'JWT_REFRESH_SECRET'] as const) {
        if (PLACEHOLDERS.test(env[k])) {
          ctx.addIssue({ code: 'custom', path: [k], message: 'looks like a placeholder, generate a random value' });
        }
      }
      if (!env.WEB_ORIGIN.startsWith('https://')) {
        ctx.addIssue({ code: 'custom', path: ['WEB_ORIGIN'], message: 'must use https in production' });
      }
    }
  });

export type Env = z.infer<typeof envSchema>;

export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  // treat empty strings as missing
  const cleaned = Object.fromEntries(Object.entries(source).filter(([, v]) => v !== undefined && v !== ''));
  const result = envSchema.safeParse(cleaned);
  if (!result.success) {
    // print variable names and reasons only, never values
    const lines = result.error.issues.map((i) => `  - ${i.path.join('.')}: ${i.message}`);
    console.error(`Invalid environment configuration:\n${lines.join('\n')}`);
    process.exit(1);
  }
  return result.data;
}
```

Wire-up: call `loadEnv()` first in `main.ts` (before `NestFactory.create`) and also pass it as the `validate` option of `ConfigModule.forRoot({ isGlobal: true, validate: loadEnv })` so Nest injection uses the same typed object. Use `app.set('trust proxy', env.TRUST_PROXY)` and the throttler/JWT/CORS settings from the typed `Env` only.

### 4.4 Web

- `web/src/env.ts` has two zod schemas: **server** (`INTERNAL_API_URL`, `NODE_ENV`) and **client** (`NEXT_PUBLIC_API_URL`).
- Validate at **build time** by importing `src/env.ts` from `next.config.ts` (a bad `NEXT_PUBLIC_API_URL` must fail `next build`) and at **server start** (`instrumentation.ts` `register()`).
- `NEXT_PUBLIC_*` values are inlined at build time, so each must be referenced as a literal `process.env.NEXT_PUBLIC_API_URL` in `env.ts` (not via a dynamic key), and the Docker build must pass it as a build arg (the Dockerfile and compose already do).
- Never import the server schema into client components.

### 4.5 Separate deployment of api and web

- api and web have separate images, CI jobs, env sources and release cycles. Neither reads the other's files at runtime or build time.
- **Production env comes from each node's own secret manager or platform environment**, not from files in the repo. PostgreSQL and Redis are managed services; the api gets their URLs through `DATABASE_URL` and `REDIS_URL`. The root `docker-compose.yml` and root `.env` are not used in production.
- Values that must agree across the two deployments are documented in both `.env.example` files, not shared through a file:
  - api `WEB_ORIGIN` must equal the web app's public origin.
  - web `NEXT_PUBLIC_API_URL` must equal the api's public URL. It is baked into the web bundle, so changing it requires **rebuilding the web image** (CI passes `--build-arg NEXT_PUBLIC_API_URL=...` per environment).
  - web `INTERNAL_API_URL` is whatever address the web node can use to reach the api.
- Local development: copy `api/.env.example` to `api/.env` and `web/.env.example` to `web/.env.local` and run each app with npm. The credentials inside `DATABASE_URL` / `REDIS_URL` in `api/.env` must match the root `.env` used by the local compose infrastructure.
- Optional local smoke test of the real images: `docker compose --profile app up --build`. The compose services use each app's own env file (`env_file`) and override only host-specific values (database and Redis hosts, ports, internal API URL).

### 4.6 Tests and CI checks

Each app is self-validating and does not depend on the other app or on root files:

- **api tests:** valid config; each required variable missing; malformed URL; non-numeric port; `"false"` parses to `false`; short secret; equal JWT secrets; production rejects placeholder secrets and an `http` origin; error output never contains secret values.
- **api `.env.example` test:** every key in `api/.env.example` exists in the schema and every schema key is in the file; secret values in the example are empty or obviously fake; the example documents the same defaults as the schema.
- **web tests and `web/.env.example` test:** the same checks for the web schemas.
- **Root `scripts/check-local-env.mjs`** (only relevant for local development) fails when: a variable in the root `.env.example` is not used by `docker-compose.yml` or the other way round; a compose default differs from the documented default; or a variable overridden under the `api`/`web` services is unknown to that app's schema.

## 5. Data model (Prisma, sketch)

Money and quantities use `Decimal`, **never float**. Timestamps are `timestamptz` (UTC); display in `Asia/Ho_Chi_Minh`.

```prisma
enum Unit { CHI  CAY  GRAM }          // CAY = LUONG = 10 chi; 1 chi = 3.75 g
enum TxType { BUY  SELL }
enum AssetType { GOLD }               // add COIN etc. later

model User {
  id           String   @id @default(uuid())
  email        String   @unique
  passwordHash String
  createdAt    DateTime @default(now())
  portfolios   Portfolio[]
  refreshTokens RefreshToken[]
}

model RefreshToken {
  id        String   @id @default(uuid())
  userId    String
  tokenHash String   @unique        // store a hash, never the raw token
  expiresAt DateTime
  revokedAt DateTime?
  createdAt DateTime @default(now())
  user      User     @relation(fields: [userId], references: [id], onDelete: Cascade)
}

model Portfolio {
  id        String    @id @default(uuid())
  userId    String
  name      String
  assetType AssetType @default(GOLD)
  createdAt DateTime  @default(now())
  user      User      @relation(fields: [userId], references: [id], onDelete: Cascade)
  transactions Transaction[]
  @@index([userId])
}

model Transaction {
  id            String   @id @default(uuid())
  portfolioId   String
  type          TxType
  productCode   String   @default("SJC_1L")    // SJC gold type
  quantityChi   Decimal  @db.Decimal(18, 4)    // normalised to chi, used for calculations
  inputQuantity Decimal  @db.Decimal(18, 4)    // number the user typed
  inputUnit     Unit                           // unit the user typed
  pricePerChi   Decimal  @db.Decimal(20, 4)    // VND per chi, normalised
  occurredAt    DateTime                       // when the buy/sell happened
  note          String?
  createdAt     DateTime @default(now())
  portfolio     Portfolio @relation(fields: [portfolioId], references: [id], onDelete: Cascade)
  @@index([portfolioId, occurredAt])
}

model GoldPrice {
  id              String   @id @default(uuid())
  source          String                      // "sjc", "pnj", ...
  productCode     String                      // "SJC_1L"
  buyPrice        Decimal  @db.Decimal(20, 2) // price the shop buys at, VND per luong (as published)
  sellPrice       Decimal  @db.Decimal(20, 2) // price the shop sells at, VND per luong
  sourceUpdatedAt DateTime                    // time the source published the price
  fetchedAt       DateTime @default(now())
  @@unique([source, productCode, sourceUpdatedAt])  // prevents duplicate rows
  @@index([productCode, sourceUpdatedAt(sort: Desc)])
}
```

Notes:
- Source prices are stored in **VND per luong** exactly as SJC publishes them. Calculations convert to VND per chi (`price / 10`).
- Unit conversion constants live in one place (`common/units.ts`) and have unit tests.
- Every query on `Portfolio`/`Transaction` **must filter by the authenticated user's id** (prevents IDOR). Add tests proving user A cannot read or change user B's data.

## 6. API (REST, prefix `/api/v1`)

Public (rate limited):
- `GET /prices/latest?product=SJC_1L`: current buy and sell price and update time.
- `GET /prices/history?product=SJC_1L&range=7d|30d|90d|1y|all`: points for the chart. `1y` and `all` are downsampled per day. Redis cache plus a `Cache-Control` header.
- `GET /health`

Auth:
- `POST /auth/register`, `POST /auth/login`, `POST /auth/refresh`, `POST /auth/logout`, `GET /auth/me` (includes `entitlements`, section 16)

Authenticated:
- `GET /portfolios`, `POST /portfolios` (the default "Gold" portfolio is created at registration)
- `GET /portfolios/:id/transactions`, `POST ...`, `PATCH /transactions/:id`, `DELETE /transactions/:id`
- `GET /portfolios/:id/summary`: quantity (chi/cay/gram), average cost, cost basis, value and P&L at the buyback price
- `GET /portfolios/:id/timeline`: market prices plus buy/sell markers used to derive chart overlays
- `GET /summary`: compact overview cards for all portfolio types in one response

Document with Swagger at `/api/docs` (disabled or protected in production). Error responses use stable machine-readable codes (for example `VALIDATION_ERROR`, `INSUFFICIENT_QUANTITY`, `FEATURE_LOCKED`, `RATE_LIMITED`).

## 7. SJC price collection

**This is the biggest risk in the project.** When this plan was written, the SJC site blocked automated access (bot detection), so **the data endpoint has not been verified**. Do not guess it.

Phase 0 (spike) must:
1. Open https://sjc.com.vn/bieu-do-gia-vang in a browser, then DevTools > Network > filter XHR/Fetch, and find the request that returns the chart/price data. (Unverified hint: SJC has used an endpoint of the form `/GoldPrice/Services/PriceService.ashx`; treat it only as a clue.) Record URL, method, parameters, response format, price unit and time zone.
2. Try calling it from a server at a low rate with an honest User-Agent. Read SJC's terms of use and robots rules.
3. **If SJC blocks bots, do not try to bypass the bot protection.** Use a fallback source or ask the user. Options: PNJ and Bao Tin Minh Chau also list SJC bars; a third-party aggregator API that needs a key; or contact SJC for access.
4. Write the result to `portfolios-management/docs/price-source.md` and ask the user to confirm the source before phase 1.

Required design:
- `PriceSourceAdapter { fetchLatest(): Promise<PricePoint[]>; fetchHistory?(from, to): Promise<PricePoint[]> }`, one class per source in `collector/adapters/`. Switching source must not affect the rest of the app.
- A BullMQ job runs on `PRICE_CRON` (default: every 30 minutes during trading hours, plus an end-of-day snapshot). Idempotent thanks to the unique `(source, productCode, sourceUpdatedAt)`.
- Retry with backoff; **log a clear alert after consecutive failures** (later wire to Sentry). Keep serving the last known price; never return an empty price to users.
- Validate source data before writing (price > 0, sell >= buy, no absurd jump). Reject and log bad data.
- Provide a one-off backfill command if the source supports history.

Vercel deployment: do not run live price collection in CI/GitHub Actions; BTMC requests fail
from the hosted runners as well as Vercel. Collect on the local/Docker worker, then use the
Gold price-transfer CLI to sync prices to the authenticated `/api/v1/internal/prices/import`
endpoint (see `api/docs/transfer-gold-prices.md`). The `/internal/collect` ingestion endpoint
remains available for callers that can reach BTMC. CI runs validation/builds only.

## 8. Calculation logic (the easiest part to get wrong; test heavily)

All math uses `Decimal`, normalised to **chi**.

**Weighted-average cost:** iterate transactions by `occurredAt` ascending.
- BUY `q` chi at price `p`: `avg = (qty*avg + q*p) / (qty + q)`; `qty += q`.
- SELL `q` chi at price `p`: `avg` unchanged; `realisedPnl += q * (p - avg)`; `qty -= q`.
- If `qty` reaches 0, reset `avg` to 0.
- Back-dated, edited or deleted transactions: **replay the whole history** in time order. If `qty < 0` at any point, reject with HTTP 422 and a clear message.

**Valuation:**
- `value at sell price = qty * currentSellPricePerChi` (primary value shown for the portfolio).
- `value at buy price = qty * currentBuyPricePerChi` (what you would receive by selling back).
- Show the difference between the two values (the spread) clearly.
- Unrealised P&L: by sell price (primary) and by buy price (comparison); `= value - qty * avg`.
- Total across portfolios: sum of portfolios (only Gold for now).

**Timeline:** for each time point, portfolio value = `qty at that time * sell price at that time`. Mark buy/sell points on the price chart.

Required tests: several buys at different prices, partial sell, sell everything then buy again, back-dated entry, selling more than held (must fail), chi/cay/gram conversion, rounding.

## 9. Security

- Passwords: `argon2id`, minimum length policy. Never log passwords, tokens or the Authorization header.
- JWT: **short-lived access token (15 minutes)** plus **refresh token** (30 days) in an `httpOnly; Secure; SameSite=Lax` cookie. Refresh tokens are stored **hashed**, rotated on every use and revoked on logout. The frontend keeps the access token in memory, not in localStorage.
- **Session restoration and deployment:** access tokens stay in memory; reload restores the session from the API's rotated HttpOnly refresh cookie. Browser auth operations (login/register/refresh/logout/password changes and profile GET/PATCH) always call the web origin at `/api/v1/auth/*`; the Next.js auth proxy forwards only the scoped refresh cookie for cookie-based POST operations and needed request headers to `INTERNAL_API_URL`, and returns Set-Cookie unchanged with no-store caching. Keep Secure/SameSite=Lax/path scope; never use localStorage or weaken cookie settings to support separate API/web sites. Public and Bearer-only requests still use `NEXT_PUBLIC_API_URL`; optional `API_PROXY_TARGET` can proxy those too. Preserve API origin checks.
- JWT secrets come from env (validated in section 4), two different secrets for access and refresh. The app **refuses to start** if a secret is missing or weak.
- Rate limits (`@nestjs/throttler`, stored in Redis so multiple instances share counters):
  - Public price/chart API: default 60 requests/minute/IP (`THROTTLE_PUBLIC_*`).
  - `POST /auth/login`, `/auth/register`, `/auth/refresh`: stricter (default 10/minute/IP, plus per-email for login) (`THROTTLE_AUTH_*`).
  - Return `429` with `Retry-After`. Behind a reverse proxy, enable `TRUST_PROXY` so the real client IP is used.
- `helmet`, CORS restricted to `WEB_ORIGIN`, validate all input (whitelist, forbid unknown fields), no stack traces in production responses.
- Prevent IDOR: every user-data query filters by the `userId` from the token.
- Containers run as a non-root user; no secrets baked into images.
- Personal financial data is sensitive: HTTPS in production, encrypted DB backups, and a privacy policy page before public launch.
- If you notice a vulnerability or unsafe setup (even outside the current task), **report it to the user**.

## 10. Frontend (responsive, mobile-first)

Pages:
- `/` Public home: current sell/buy price, spread, price chart with filters 7 days / 30 days / 90 days / 1 year / all.
- `/login`, `/register`
- `/portfolio` Overview: total value, P&L, Gold portfolio (quantity in chi/cay, average cost, value at sell price vs buy price).
- `/portfolio/[id]` Detail: price chart with buy/sell markers, portfolio value chart over time, transactions table, add/edit/delete transaction form (buy or sell, price, quantity + unit, time).

Requirements: i18n-ready with **English as the source language** (default locale `en`) and Vietnamese as a second locale (`vi`); currency formatted per locale (VND, for example `1,234,567 VND` in `en` and `1.234.567 d` in `vi`); Vietnam time zone for all displayed times; clear loading, error and empty states; show "updated at ..." and warn when the price is stale; usable at 360px width.

### 10.1 Site UI standard: Ant Design (user decision, 2026-11-29)

**Ant Design is the design system for the entire website**, including Home, authentication,
account settings, plan comparison and all portfolio types. This supersedes the earlier custom
Gold UI as a visual standard; all assets now share the Ant Design implementation.

- **Theme and SSR:** use `DesignProvider` (Ant `ConfigProvider` + `App`) and the root `AntdRegistry`. Theme tokens, component density and English/Vietnamese locale are configured once. Keep one shared `@ant-design/cssinjs` version across Ant and the registry (`npm ls @ant-design/cssinjs`). Use `StyleProvider layer` with CSS layer order `theme, base, antd, components, utilities` so Tailwind layout utilities do not compete with unlayered Ant resets. Keep the gold primary accent. Follow the [official Next.js integration](https://ant.design/docs/react/use-with-next/). Do not create another CSS button/input/dialog design.
- **Layout:** keep Home and all portfolio pages in the shared `.page-shell` (`max-w-5xl`, common padding and stable scrollbar gutter). There is no universal required dashboard width. Reduce table density/group related fields before widening the site; never widen just one page. Wide tables scroll internally so the rest of the page still reflows.
- **Components:** use Ant `Button`, `Input`, `Input.Password`, `Select`, `Radio.Group`, `Checkbox`, `DatePicker`, `Card`, `Table`, `Modal`, `Menu`, `Segmented`, `Tag`, `Alert`, `Empty` and `Spin`. Reuse the project's shared adapters (`ui.tsx`, `Select`, `DateTimePicker`) to preserve native form semantics, react-hook-form and decimal-string input. Tailwind is for layout, not reimplementing Ant control styling.
- **Tables:** `PortfolioRecordsTable` uses Ant `Table size="small"` on desktop and Ant Cards on mobile. Vertically center cells, left-align text, right-align financial amounts with tabular digits and no broken amounts/currency strings, and center actions. Group Banking fields into six columns: deposit/bank, principal, rate/term, deposit→maturity dates, projected maturity total/interest, actions. Preserve every field; reduce columns, not information. Truncate only long identifying labels with the full text available on hover and in mobile details.
- **Actions:** transaction/deposit row Edit/Delete controls are small Ant text/icon buttons with accessible labels and tooltips. Portfolio overview cards use a compact edit icon immediately after the asset-type tag, with a localized Rename tooltip and accessible label; keep the Delete icon alongside the summary figures at the right; omit the separate footer row. The card/name itself opens portfolio details; do not add an Open portfolio button. Delete always opens the shared Ant confirmation Modal. Keep focus handling, explicit destructive confirmation, Cancel, and pending-state protection. Detail headers show Back, name and asset type, with inline renaming for every asset type. Use the same default gray Ant Tag for asset types in every detail header and overview card.
- **Switchers:** language and chart ranges use the same normal-size Ant Segmented styling and selected-state tokens. Keep flat, rectangular SVG Vietnam/UK flag icons beside the VI/EN language labels (do not use waving emoji flags) with full accessible names and comfortably sized controls (user preference).
- **Home price summary:** Sell and Buy are the two primary figures, quoted per luong only. Color their numeric values with the shared chart palette: amber for Sell and blue for Buy. Keep explanatory copy behind accessible info-icon tooltips (hover, keyboard focus and tap); do not append explanations to the labels or repeat per-chi amounts. Use the same default Ant Popover surface, typography, padding, arrow and shadow as the Create portfolio limit popup for all three info popups; keep explanations behind the existing accessible info icons. Show spread only as a small secondary detail. Keep Spread on the left and Updated on the right in one summary footer row. Show only the Updated timestamp inline; put Last checked and Data source behind a matching info icon. Let the metadata popup fit its content up to the viewport width so timestamps stay on one line when space allows. Omit the informational-prices disclaimer. Preserve stale warnings.
- **Portfolio overview:** use the shared compact overview card for every asset, with name/type and a rename icon, record count and key totals, with the Delete icon on the right of the summary figures in the same row. Omit a separate action footer to keep cards compact. Make the whole card, including its name, a keyboard-accessible navigation link; keep Rename, Delete and retry controls independently interactive and suspend card navigation while renaming. Gold shows only quantity held and Total value at buy price (the dealer buyback valuation); Crypto shows coin count and total manually priced value; Banking shows principal and projected maturity totals, separately per currency, without the currency-conversion explanatory sentence on the overview card. Keep cost basis, profit/loss, individual assets and extra details on detail pages. Do not add a separate detailed Gold totals box above the overview list.
- **Portfolio creation and upgrades:** place Create portfolio on the right of the My portfolios header; do not allocate a separate card/row to the button. Open creation in an Ant Modal. At the plan portfolio cap, disable the action and provide a focusable hover/tap Popover explaining the limit with an Upgrade plan link to `/plans`. Account settings show the current plan name and its portfolio/transaction limits, using the same database-driven `PlanDetails` component and `usePlans` catalogue query as the comparison cards. Display Unlimited only for null limits, support loading/error/retry states, and preserve the Upgrade link to comparison. Use the same database-driven comparison page from account settings; purchasing remains disabled until billing is implemented. Do not show a portfolio usage-count subtitle above the list; keep plan-cap enforcement and the disabled-action explanation.
- **Gold portfolio valuation:** the overview shows Total value at buy price. The detail summary has Quantity, Total value and Cost basis in its first row; average cost per chi is secondary text below Cost basis. In the main Quantity value, render chi at half the number font size with normal weight, inheriting the number color at full opacity; supplementary unit conversions keep the normal text size. Below average cost in the Cost basis column, show current-holdings P&L as a smaller inline line: P&L: amount (percentage). Do not allocate a separate P&L row. Do not show Realised P&L in the Gold detail summary. Show the buy price per chi below Total value, with an info icon beside that text whose popup contains only the quote publication date/time. Do not put an info icon in the Total value label or beside P&L. Do not show sell-price holding valuation or holding spread; market-price charts and Home still show both published buy/sell quotes.
- **Crypto detail presentation:** the allocation card starts with a Gold-style Total value figure, without a buy-price subtitle or the allocation instructions paragraph. Keep missing-quote warnings. The holdings table/mobile cards show Coin, Quantity, Cost basis with average buy price below, Total value with current price below, and P&L; omit the standalone price and realised P&L columns. Crypto buy/sell rows and manual quote-history tables have only one price column, labelled Price (including the mobile trade label); reserve longer price labels for contexts that distinguish multiple price types. Pie popups contain only coin identity, quantity, total value, current price and chart percentage. Remove the market/average-cost and historical holdings-value instructions paragraphs. Both linked line-chart popups have one selected datetime at the top, then each coin’s historical total value, current quote and average buy price; do not repeat quote timestamps. Trade markers put their actual execution datetime first and retain execution price and the missing-market-price notice. These display changes never change saved quotes, historical as-of valuation, trade markers, chart ranges or hover synchronization.
- **Portfolio renaming:** reuse `PortfolioName` for overview cards and all portfolio detail headings. The rename icon after the gray asset-type tag edits the name in place. Use a 200px input with compact 28px rounded Save (primary check icon) and Cancel (neutral close icon) buttons beside it. The complete form is 268px wide and shrinks to the available width on small screens. Keep the input/control height at 28px without moving the row or totals. Hide the overview record count while editing to give the responsive field the full header width. Truncate long display names with the full name in the native title; horizontally scroll the input to keep the caret visible, initially at the end. Enter saves, Escape cancels; keep the draft and a localized error on failure. Do not put a detached rename form in the card footer.
- **Gold transaction units:** both quantity-unit and price-per-unit dropdowns use the same fixed 144px width, independent of the selected label. Keep inputs flexible and stack the pairs on very narrow screens. Place the market-price fill shortcut below the price input so it stays usable beside the wider selector.
- **Money typography (site-wide):** currency units match the amount font size by default, including portfolio lists, supplementary information, P&L, tables/mobile rows, estimated totals, info popups and chart tooltips. Only the main Home Sell/Buy prices, Gold detail Total value/Cost basis, and Crypto/Banking detail’s main Total value use half-size units, explicitly opted in through `renderMoney(text, { smallUnit: true })` or `MoneyText smallUnit`. All units inherit the amount color at full opacity. Reuse `MoneyText`/`MoneyAmount`/`renderMoney` and the matching HTML/ECharts rich-text adapters. Preserve signs, locale formatting, currency precision and unbroken number/unit pairs; string formatters remain plain text for calculations and translation data.
- **Decimal edit values:** remove storage-only trailing fractional zeros when pre-filling or resetting number inputs, preserving significant fractional digits and the original decimal-string value. Keep decimal separators and zeros while the user is typing; never use floating-point conversion to tidy input text.
- **Checkboxes:** use the normal compact Ant Checkbox with a clickable text label. No bordered box, large row background or textbox-like decoration.
- **Dates and selections:** use the shared Ant date/time picker in Vietnam wall-clock time. Gold/Crypto trades cannot be future-dated; Banking explicitly permits future contract dates. Computed maturity stays disabled until the contract-date checkbox is checked. Fallback options (Other, Custom, Add another coin) are last in their lists. Do not mix in native selects, datalists or custom calendars.
- **Back:** one compact, borderless `BackLink` in the shared detail header; portfolio details return to `/portfolio`, with a small arrow and translated Back label. Every asset detail header has no card/border and uses the same single editable heading below Back, and does not repeat the name inside the summary card. The plans comparison returns to its source (account settings or portfolios), retained in a validated `from` query parameter across reloads; direct visits default to portfolios. No duplicate Back controls or large action styling.
- **Charts:** retain ECharts with the shared theme, top legend, visible points, range Segmented control, zoom and non-snapping as-of tooltips. High/low markers and summaries belong **only to market-price charts**. Crypto lines show held quantity × recorded manual price per coin, with missing quotes as gaps. Pie charts retain per-asset details and percentages. Never combine currencies without exchange rates.
- **Chart interaction:** leaving a plot or chart clears both guide lines and tooltips on all linked charts. Hovering a Gold/Crypto transaction row (or focusing its controls) positions the guide lines at that transaction's exact timestamp; leaving the row clears its focus. If an older transaction is outside the selected period, switch to All; reveal transactions hidden by zoom. Preserve time-based synchronization and never snap to a nearby transaction.
- **Allocation interaction:** hovering a Crypto holding/trade row or Banking deposit row enlarges its matching pie slice and shows the same details as direct chart hover. Keep the floating popup near the cursor, protecting only the visible pie circle (including its emphasis expansion), not the full rectangular canvas. Allow close side/diagonal placement and overlap with canvas whitespace or other sections; avoid the pie itself. Reposition on movement/scroll/resize and keep it out of document layout. Match by stable coin/deposit IDs after filtering zero or missing values; never use a table row index as a slice index. Clear external emphasis/details on row leave or blur, and let direct chart hover take ownership. Keep Banking currencies separate and preserve Crypto transaction-to-timeline focus.
- **Allocation row focus (all assets):** anchor external row-hover/focus details beside the enlarged pie slice and keep the popup inside the chart's vertical area; do not follow the cursor over the list. Hide external details when the chart is offscreen. Direct pie hover keeps the existing nearby cursor-following popup.
- **Banking allocation layout:** omit the allocation/hover instructions, currency-conversion explanation, simple-interest formula and projection disclaimer from the detail page and deposit form. Use human-readable bank/deposit names for pie legends and popup titles; never append internal deposit IDs. Keep stable IDs internally for hover/focus mapping. Arrange separate currency pies in a two-column grid on wider screens and a single column on mobile. Keep a single currency chart full width. Preserve separate totals and currency-specific deposit focus; never combine currencies without exchange rates.
- **Allocation contrast:** keep an emphasized slice fully opaque; use 50% opacity for unselected slices during focus. Explicitly set normal opacity to 1 and use the same smooth state transition back to normal on leave. Keep each slice's base color in normal, blur and emphasis states. Use one uniform 240ms linear state transition so hover does not introduce a second hue change.
- **Popup motion:** stabilize the chosen placement to avoid side-to-side jitter, retain subpixel positioning, and ease cursor tracking over 100ms. Animate only when the movement path clears the pie; reposition immediately on scroll/resize or when an animated crossing would cover it.
- **Point hover:** Crypto's axis guide must not automatically enlarge a neighboring/nearest point. Only the actual dot under the mouse receives emphasis, and its exact timestamp drives the tooltip. Gold tooltips show the directly hovered trade, or the latest trade in the current market-quote interval, once per transaction ID; do not accumulate repeated buy/sell rows from earlier trades.
- **Crypto charts:** match Gold's two linked time charts: (1) saved manual market-price lines per coin and dashed weighted-average buy-cost lines (including buy fees), with BUY/SELL triangles at actual execution prices; (2) each coin's historical quantity × the latest market quote at or before that timestamp. Recompute after edits/deletes and at both trade and quote events. Both buys and sells remain visible without quotes using hollow execution-price markers and an explicit missing-market-price tooltip. Never substitute execution price or zero for an unknown market valuation; a fully closed position is legitimately zero. Row focus enlarges the exact trade marker by ID and any matching priced value point. Historical API snapshots include quantity, cost, average cost, market price and the actual quote timestamp. Keep full range, linked zoom/time guides, original quote timestamps and separate colors per coin. This replaces the earlier separate non-monetary transaction lane.
- **Market-price boundaries:** fetch the last real quote before a fixed range as separate context; retain offscreen samples when zooming and clip connecting lines to the plot. Continue the last known quote through the visible end without adding a publication or symbol. Tooltips retain the real quote timestamp; high/low calculations exclude context and drawing endpoints. Apply this to Home and Gold portfolio price charts.
- **Line-chart time ranges:** 7D/30D/90D/1Y always show the complete selected window (7/30/90/365 days through now), even for sparse or newly created portfolios; never shrink the x-axis to the available points. All spans the first available record through now. Use shared range selection/bounds helpers for Home, Gold and Crypto; linked charts use identical bounds. Carry forward known portfolio state only after it exists, preserve gaps for missing quotes, and never invent earlier holdings or market price publications.
- Maintain English/Vietnamese copy and retain validation, ownership checks, plan limits, decimal precision and delete confirmations while replacing UI controls. The user currently requests no new unit tests; run applicable existing checks and browser smoke checks.
- **Validation copy:** never append raw API validation messages, field identifiers or regular expressions to UI errors. Translate field-specific guidance in the current locale. Shared asset amount fields show localized inline errors and block invalid submission; keep the API's precision limits, permit zero fees and interest rates, and enforce annual interest rates from 0 to 100.

Config: `next.config` must set `output: 'standalone'` (the Dockerfile depends on it). Env handling is in section 4.4.

## 11. Phases

Each phase: create a branch, make small commits, include tests, and run with `docker compose up`.

**Phase 0 - Price source spike (1-2 days)**
- [ ] Find and verify the SJC data endpoint (section 7) and write `docs/price-source.md`.
- [ ] Agree the primary and fallback source with the user.
- Done when: a script fetches SJC buy and sell prices with confirmed unit and time zone.

**Phase 1 - Foundation and gold prices (1-2 weeks)**
- [ ] Scaffold NestJS (`api/`) and Next.js (`web/`), lint, format, CI (GitHub Actions: lint, test, build image) with separate pipelines for api and web.
- [ ] **Env loading and validation, separately in api and web (section 4)** with their tests, each app's `.env.example` test, the ESLint `no-process-env` rule, and `scripts/check-local-env.mjs` for the local compose files.
- [ ] Prisma `GoldPrice` schema and migration; `/health`.
- [ ] SJC adapter plus collector job, retry and validation; backfill if available.
- [ ] `GET /prices/latest`, `/prices/history` with Redis cache and rate limiting.
- [ ] Home page with chart and filters.
- Done when: `docker compose up` runs the whole stack, the home page draws a chart from real data, exceeding the rate limit returns 429, and starting with a missing or invalid env var fails with a clear message.

**Phase 2 - Login and transactions (1-2 weeks)**
- [ ] User, RefreshToken, register/login/refresh/logout, JWT guard, argon2id.
- [ ] Create the default "Gold" portfolio at registration.
- [ ] Transaction CRUD with unit conversion and validation (positive numbers, cannot sell more than held).
- [ ] Login/register UI and transaction form.
- [ ] Entitlements skeleton (sections 16.3, 16.4): `FEATURES`, `EntitlementsService`, `@RequireFeature`, `GET /auth/me` returns entitlements, `BILLING_ENABLED=false` unlocks boolean features while database Plan limits still apply. Plan configuration exists; payment tables remain future work.
- Done when: data isolation tests between two users pass; auth rate limits work; guard tests pass in both `BILLING_ENABLED` modes.

**Phase 3 - Portfolio summary (1-2 weeks)**
- [ ] `analytics` module following section 8, with a full unit test suite.
- [ ] `summary`, `timeline`, totals across portfolios.
- [ ] Overview and detail pages, price chart with buy/sell markers.
- Done when: numbers match a hand-built spreadsheet for at least 3 sample scenarios.

**Phase 4 - Polish (1 week)**
- [ ] Mobile responsiveness, error/empty states, CSV export of transactions.
- [ ] Playwright e2e for: view chart, register, add a transaction, view summary.
- [ ] Sentry or equivalent, DB backups, deployment guide, security review (section 9).

**Phase 5 - Paid plans (future, only when the user asks)**
- Follow sections 16.5 to 16.8. Do not start before the decisions in 16.9 are made.

## 12. Docker and local development

The root `docker-compose.yml` and `.env` are for **local development only**. api and web each have their own Dockerfile and are built and deployed independently (section 4.5).

```bash
# one-time setup (run from the folder containing docker-compose.yml)
cp .env.example .env                                              # local infra credentials
cp portfolios-management/api/.env.example portfolios-management/api/.env
cp portfolios-management/web/.env.example portfolios-management/web/.env.local
# fill in the secrets; use the same DB/Redis credentials in api/.env as in the root .env

docker compose up -d                                # local postgres + redis
(cd portfolios-management/api && npm run start:dev) # api with hot reload
(cd portfolios-management/web && npm run dev)       # web with hot reload

docker compose --profile tools up -d adminer        # inspect the DB when needed
docker compose --profile app up --build             # optional: run the built api/web images locally
```

For the host-run api, apply migrations with `npx prisma migrate dev` inside `api/`. In the `app` profile the `migrate` service runs `prisma migrate deploy`. The same env validation applies in every mode.

Production deployment of each app is out of scope here; each app only needs its image plus its own env values (section 4.5).

## 13. Room for AI (not built yet)

A future assistant may suggest buy/sell plans and investment strategy. To avoid rework:
- Keep `analytics` and `prices` as pure services returning structured data (summary, timeline, price history) so a future `ai/` module can call them as tools for an LLM.
- Postgres uses the **pgvector** image so embeddings (news, notes) can be stored if needed.
- Redis and BullMQ can run asynchronous analysis jobs.
- Wrap the LLM behind a `LlmProvider` interface so providers can be swapped; never call an LLM directly from a controller.
- Send the LLM only minimal data (no emails, passwords or tokens). Show a clear notice: informational only, not financial advice.
- Out of scope now: create no code for `ai/` beyond an empty folder or README.

## 14. Open questions for the user

1. Final price source if SJC blocks automated access (section 7).
2. Which SJC products to track beyond the 1-luong bar (for example SJC rings, 1-5 chi items)? Default: `SJC_1L` only.
3. Real collection frequency (default: every 30 minutes during trading hours).
4. Production hosting (VPS or PaaS) to prepare HTTPS and backups.
5. Default UI language: this plan uses English (`en`) as default with Vietnamese (`vi`) as a second locale. Confirm.

## 15. Working rules for Claude Code

- Do exactly one phase at a time and report briefly what was done and what is uncertain.
- Do not add large libraries or change decisions in section 2 without asking.
- Never commit `.env` or secrets. Never put real user data in tests.
- All money and quantity logic needs tests before it is wired into the API.
- Write everything in English (section header rule).
- Never read `process.env` outside the two env modules (section 4). Any new env var must be added in the same change to that app's own schema, that app's own `.env.example`, the table in 4.2 and the tests. Touch the root `docker-compose.yml` or root `.env.example` only for local infrastructure. Never add a variable file shared by api and web.
- When outside information (endpoint, terms, prices) cannot be verified, say it is unverified and ask.
- Every new feature for logged-in users needs a feature key and must go through `EntitlementsService` (section 16), even while it is free. Do not scatter plan-name checks through the code.

## 16. Paid plans and feature unlocking (designed now, app is FREE today)

### 16.1 Principles

- **There is no charging and no payment today.** Every user gets every feature. This section only makes sure today's code does not have to be rewritten when paid plans are enabled.
- **Check access by feature, not by plan name.** Code asks "does this user have `alerts.price`?", never "is this user PRO?". Plans can then change, new plans can be added, and single features can be granted without touching business code.
- **The server decides.** The frontend uses entitlements only to show or lock UI; every paid API endpoint is checked again on the backend.
- **A new feature means a new feature key**, even while it is free.
- Master switch `BILLING_ENABLED` (default `false`): when `false`, all boolean features are enabled, while numeric limits still come from the user's database Plan. Subscription/payment integration remains future work.

**Current account configuration (user decision, 2026-11-29):** `User.type` is USER or ADMIN;
`User.planCode` references a generic database `Plan`. FREE defaults to 3 portfolios and 15
transactions per portfolio (including the default Gold portfolio); PRO has NULL/unlimited limits.
Additional plans can be inserted without schema/code changes for their numeric limits. No admin
site or payment processing is added yet. Existing data is preserved when accounts exceed a cap.
See `api/docs/plan-settings.md` for configuration details.

**Initial database seed (user decision, 2026-11-29):** after migrations, seed missing FREE/PRO
plans and the initial `admin@pflm.com` ADMIN/PRO account. The administrator changes the bootstrap
password in Account settings after initialization. Reruns preserve existing credentials, role,
plan assignment, portfolios and configured plan limits; never reset passwords on deployment.
Docker initialization and Vercel production builds run the seed after migrations. See the plan
settings guide for the seed command and bootstrap credentials.

### 16.2 Feature catalogue (feature keys, suggestions only)

Define them as typed constants in `common/features.ts`, never as scattered strings.

| Key | Type | Example Free plan | Example paid plan |
|---|---|---|---|
| `account.plans` | on/off | plan comparison | plan comparison |
| `portfolio.max_count` | numeric limit | 3 Gold portfolios | unlimited |
| `portfolio.max_transactions` | numeric limit | 15 per portfolio | unlimited |
| `portfolio.export_csv` | on/off | off or on | on |
| `analytics.advanced` | on/off | off | on (advanced metrics, period comparison) |
| `prices.history_full` | on/off | 1 year | full history |
| `alerts.price` | on/off | off | price alerts by email/push |
| `ai.advisor` | on/off | off | AI assistant (section 13) |

These exist to design the structure. **Which features are paid is a business decision**, see 16.9.

### 16.3 How entitlements are computed

`EntitlementsService.forUser(userId)` returns:

```ts
type Entitlements = {
  plan: string;                                  // "FREE", "PRO", ...
  features: Record<FeatureKey, { enabled: boolean; limit?: number | null }>;
  // limit = null means unlimited
};
```

Resolution order:
1. Resolve the account's database Plan (default FREE). Numeric limits always come from that row; NULL means unlimited. If `BILLING_ENABLED=false`, all boolean features are enabled.
2. Otherwise take the plan from the active subscription (`ACTIVE`/`TRIALING` and within the period), or `FREE` if none.
3. Apply `UserEntitlementOverride` rows (trials, beta testers, support grants) that have not expired; they override the plan.

Cache the result in Redis with a short TTL (1-5 minutes) and **invalidate it immediately** when the user's subscription or overrides change.

### 16.4 Usage in backend and frontend

Backend:
- Decorator `@RequireFeature(Feature.AlertsPrice)` plus `FeatureGuard`, running after `JwtAuthGuard`.
- When locked, return **HTTP 403** with a stable body: `{ "code": "FEATURE_LOCKED", "feature": "alerts.price", "requiredPlan": "PRO" }`.
- Numeric limits: `entitlements.assertWithinLimit(userId, Feature.PortfolioMaxCount, currentCount)`; when exceeded, 403 with `{ "code": "LIMIT_REACHED", "feature": "...", "limit": 1 }`.
- `GET /auth/me` returns `entitlements` for the frontend. Add `GET /entitlements` if a refresh is needed.
- **Never** write `if (user.plan === 'PRO')` in business code. All checks go through `EntitlementsService`.

Frontend:
- Hook `useEntitlements()` and component `<Feature name="alerts.price" fallback={<UpgradePrompt />}>`.
- Locked features should show as **preview plus upgrade button** instead of being hidden. When `BILLING_ENABLED=false`, upgrade prompts never appear.
- Handle the `FEATURE_LOCKED` / `LIMIT_REACHED` error codes from the API by opening an upgrade dialog, not a raw error.

### 16.5 Future billing data model

The current `Plan` table stores names and numeric limits and is already linked to `User.planCode`.
The sketch below describes future billing capabilities; extend the existing Plan when that phase
is requested. The profile currently provides a read-only plan comparison with upgrades disabled.

```prisma
enum SubscriptionStatus { TRIALING ACTIVE PAST_DUE CANCELED EXPIRED }
enum PaymentStatus { PENDING SUCCEEDED FAILED REFUNDED }

model Plan {
  id           String  @id @default(uuid())
  code         String  @unique            // "FREE", "PRO"
  name         String
  priceMonthly Decimal? @db.Decimal(20, 2)
  priceYearly  Decimal? @db.Decimal(20, 2)
  currency     String  @default("VND")
  isActive     Boolean @default(true)
  features     PlanFeature[]
}

model PlanFeature {
  planId     String
  featureKey String
  enabled    Boolean @default(true)
  limit      Int?                          // null = unlimited
  plan       Plan    @relation(fields: [planId], references: [id], onDelete: Cascade)
  @@id([planId, featureKey])
}

model Subscription {
  id                     String   @id @default(uuid())
  userId                 String
  planId                 String
  status                 SubscriptionStatus
  currentPeriodStart     DateTime
  currentPeriodEnd       DateTime
  cancelAtPeriodEnd      Boolean  @default(false)
  provider               String                 // "stripe", "payos", ...
  providerSubscriptionId String?
  createdAt              DateTime @default(now())
  @@index([userId, status])
}

model Payment {
  id                String   @id @default(uuid())
  userId            String
  subscriptionId    String?
  provider          String
  providerPaymentId String
  amount            Decimal  @db.Decimal(20, 2)
  currency          String
  status            PaymentStatus
  paidAt            DateTime?
  createdAt         DateTime @default(now())
  @@unique([provider, providerPaymentId])
}

model WebhookEvent {                         // prevents duplicate processing
  id          String   @id @default(uuid())
  provider    String
  eventId     String
  receivedAt  DateTime @default(now())
  processedAt DateTime?
  @@unique([provider, eventId])
}

model UserEntitlementOverride {
  id         String    @id @default(uuid())
  userId     String
  featureKey String
  enabled    Boolean
  limit      Int?
  expiresAt  DateTime?
  reason     String                         // for example "beta tester", "30-day trial grant"
  createdAt  DateTime  @default(now())
  @@index([userId])
}
```

`Plan` and `PlanFeature` are configuration data (seeded by migration or script), so changing plans does not require a code deploy.

### 16.6 Payments (phase 5)

- Wrap the provider behind `PaymentProvider { createCheckout(user, plan, period); parseWebhook(rawBody, headers); cancel(subscription) }` so providers can be swapped or combined.
- Use the provider's **hosted checkout page**: our system **never receives or stores card numbers**, avoiding PCI scope.
- Webhooks: verify the signature on the raw body, insert a `WebhookEvent` (unique) before processing to be **idempotent**, process asynchronously via BullMQ, and always return 2xx quickly.
- The source of truth for subscription state is the provider webhook, **never the browser redirect** after payment.
- Lifecycle: created, then `ACTIVE`; if not renewed at period end, `PAST_DUE` (a few grace days), then `EXPIRED` and back to FREE. A daily job sweeps expired subscriptions.
- Cancel: `cancelAtPeriodEnd=true`; access continues until the paid period ends.
- Downgrade: user data is **never deleted**. Anything above the Free limits (for example extra portfolios) becomes read-only.
- The specific provider (an international card gateway, or a domestic one that supports bank QR/e-wallets) is **not chosen and not verified** (fees, onboarding requirements, recurring billing support). Research it and ask the user before coding.

### 16.7 Security and legal

- All billing endpoints require login and only touch the caller's own subscription/payments (prevents IDOR). The webhook endpoint is public but must verify signatures and has its own rate limit.
- Do not log full payment payloads, signatures or secrets. Provider secrets come from env (added to the schema in section 4), never committed.
- The endpoint that grants or overrides entitlements (`UserEntitlementOverride`) is admin-only and writes an audit log (who, when, why).
- Before charging money prepare: terms of service, refund policy, privacy policy, invoicing and tax. Ask an accountant or lawyer about tax and e-invoicing; do not guess.
- Paid investment/AI features still carry the notice "informational only, not financial advice".

### 16.8 Do now in phase 2 (cheap, avoids rework)

- [ ] `common/features.ts` with the feature keys.
- [ ] `EntitlementsService`, `@RequireFeature`, `FeatureGuard`, `assertWithinLimit`; with `BILLING_ENABLED=false` all boolean features are enabled and database numeric limits remain enforced.
- [ ] `GET /auth/me` includes `entitlements`.
- [ ] Frontend `useEntitlements()` and `<Feature>`; no upgrade screen yet.
- [ ] Tests: the guard locks correctly for a FREE user when `BILLING_ENABLED=true` and unlocks when `false`; overrides before and after expiry; cache invalidation when access changes.
- **Not yet:** Subscription/Payment tables, payment integration, pricing page. Plan configuration and a read-only profile comparison already exist.

### 16.9 Decisions the user must make before phase 5

1. Which plans exist (Free plus one paid plan, or several tiers), their prices and billing periods.
2. Which features stay free forever and which are paid (the table in 16.2 is only a suggestion).
3. Whether there is a free trial and how long.
4. Whether users who sign up during the free period keep their benefits (grandfathering). Decide **before** enabling charges because it affects user trust.
5. The payment provider and the target customers (domestic, international).
6. Who owns invoicing, tax and the refund policy.


## Multi-asset portfolios (user decisions, 2026-11-29)

- Create a portfolio as GOLD, CRYPTO or BANKING; rename and delete it from the overview or detail page. Asset type is fixed at creation to protect existing records. Deletion requires confirmation and cascades all records.
- Crypto supports multiple coins per portfolio, identified by a stable ID (network/contract for tokens) plus symbol. Buy/sell timestamps are required, editable and can be backdated. Replay each coin independently using weighted-average costs; reject overselling after any edit/deletion. Fees are VND amounts.
- Crypto prices are manual VND snapshots with timestamps; there is no crypto collector yet. Do not silently value from the trade price or fabricate past prices. A pie slice is one coin's current held quantity times its latest manual price. Missing valuations are explicitly excluded, and the total is unavailable until all positive holdings have prices. Each coin also has a separate value line using only previously recorded quotes. Quote values carry forward until the next quote; the chart follows Gold with straight lines between recorded points and an as-of tooltip.
- Banking supports multiple deposits across multiple banks, a DB bank catalogue plus OTHER, required user-provided annual rate (including 0%), principal currency default VND, common currency choices and a custom currency code. Keep currencies separate until FX is implemented.
- Required editable deposit date defaults to today. Terms offer 1/3/6/12/18/24 months and custom months/days. Calendar months clamp to the last day; allow a contract maturity-date override.
- Banking only projects simple interest paid at maturity, using actual elapsed calendar days / 365. Show interest and principal + interest as projected withdrawal, never as current liquid value. No compounding, early withdrawal, auto-renewal, fee/tax calculation or holiday-calendar adjustment.
- Banking pie slices represent individual deposits' projected maturity amounts, labelled with deposit and bank. Use a separate chart per currency. Hover/tap tooltips on both pie charts show all underlying properties and percentage. The same information is visible in text for touch/keyboard users.
- The overview labels its existing aggregate as Gold totals; other asset types are listed separately. No mixed-asset or mixed-currency total is implied.
- Plan limits count all portfolios, and gold transactions / crypto trades / deposits as records within their corresponding portfolio. Manual quote snapshots do not consume transaction slots. Editing/deletion remains available at the cap.
- Per the user's latest budget preference, do not add unit tests for this iteration; validate with lint, type checks, builds and local smoke checks. This overrides earlier test-authoring requirements for this iteration only.


## API response standard (2026-12-01)

- Return explicit DTO allowlists containing fields consumed by the UI, including edit forms, chart interactions, loading/error decisions and plan limits. Do not spread database records into responses. Keep ownership IDs, creation/audit metadata and intermediate calculations internal unless a consumer needs them.
- The portfolio list fetches only `/summary`, which includes names, types, record counts and compact Gold/Crypto/Banking totals. Fetch trades, quotes, deposits and chart histories only when their detail page opens; load the bank catalogue only when a deposit form opens. Keep compact portfolio-list summaries separate from detail summaries. Gold timelines return prices and transaction markers; the UI derives chart series without duplicate value points. Request context such as product/range does not need repeating in the response.
- Update API DTOs, frontend types and `api/docs/api-contract.md` together when UI needs change. Preserve decimal precision, authorization, deterministic ledger ordering and operational contracts for collection, diagnostics, health and price transfer.

- Fetch `/auth/me` once per authenticated session, share that query across screens and keep it cached through navigation, focus/reconnect and idle time. Explicitly invalidate after profile, password or future plan updates; sync the header user from the refreshed result and clear caches on logout.

- Banking detail shows each Total value label and amount inline, directly under its currency heading (USD, VND, etc.), above that currency’s pie chart. Sum the API-projected maturity amounts (principal plus simple interest) exactly per currency using the already-loaded deposits; never combine currencies or fetch extra detail/summary data for this headline. Empty portfolios show zero VND.

## UI/UX Pro Max redesign (2026-12-01)

- Follow `design-system/portfolio-management/MASTER.md` and shared `web/src/lib/design-tokens.ts`: a light financial dashboard with navy controls, soft neutral canvas, white rounded cards and restrained gold accents. Preserve market series colors, compact content, the shared 1024px width and all existing chart/record interactions.
- Home quote panels, asset icons on compact portfolio cards, responsive two-row navigation, profile/plan surfaces and form controls follow the same system. Keep language flags and all EN/VI copy. Banking totals stay inline under each currency heading.
- Existing financial rounding, API request/caching behavior, plan limits, confirmation modals and inline renaming remain unchanged. Respect reduced motion and include a localized keyboard skip link.

## Loading behavior (2026-12-01)

- Use shape-matched Ant skeletons for initial route/session/data loads, reserving space for summaries, charts, records and forms. Home price/history stream independently; Gold summary, timeline and transactions also load independently.
- For partial updates, keep existing components/data mounted and show small circular feedback only on the affected card, chart, table or save button. Keep prior chart data while changing ranges. No whole-page spinner/replacement after content has loaded.
- Scope query invalidation to the resource changed by a mutation; renaming does not reload chart or asset history. Keep the one-fetch-per-session `/auth/me` policy and existing API request consolidation.
