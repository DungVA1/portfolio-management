# portfolios-api

NestJS API for the SJC gold price tracker and portfolio manager. Built and deployed on its own node,
separately from the web app. See `docs/api-contract.md` for the endpoints and `docs/price-source.md`
for the price source decision.

## Stack

NestJS 12 (ESM), Prisma 7 (driver adapter `@prisma/adapter-pg`), PostgreSQL, Redis (cache, rate-limit
counters, BullMQ), class-validator + class-transformer DTOs (global ValidationPipe), zod (env only), argon2id, decimal.js. Tests: Vitest (unit + e2e) and Supertest.

## Local development

```bash
cp .env.example .env            # then fill in secrets; DB/Redis passwords must match ../.env
docker compose -f ../docker-compose.yml up -d postgres redis
npm install
npx prisma migrate dev          # apply migrations to the local database
npm run db:seed                 # initial plans and ADMIN/PRO account; preserves existing records
npm run start:dev               # http://localhost:3001/api/v1, Swagger at /api/docs
```

Generate the JWT secrets with `openssl rand -base64 48` (two different values).

| Script | What it does |
|---|---|
| `npm run start:dev` | API with hot reload (collector runs in-process) |
| `npm run build` | `prisma generate` + compile to `dist/` |
| `npm run db:seed` | build and seed missing plans plus the initial `admin@pflm.com` ADMIN/PRO account; see [initialization details](docs/plan-settings.md#initial-database-seed) |
| `npm run lint` / `npm run typecheck` | ESLint (incl. `n/no-process-env`) / tsc |
| `npm test` | unit tests (no database needed) |
| `npm run test:e2e` | e2e tests against `<db>_test` and Redis db 15 derived from `.env` (needs local postgres + redis) |
| `npm run price:fetch` | fetch the current SJC bar price once from the source and print it (no DB) |
| `npm run price:transfer -- --dry-run` | validate local gold prices for transfer; use `--target https://<api> --apply` with the destination collection secret on stdin to upload. See [the transfer guide](docs/transfer-gold-prices.md) for Docker commands and retry behavior |
| `npm run price:backfill -- --days 30` | import daily history (`--from/--to yyyy-mm-dd`, `--year-to-date`, `--dry-run`; `npm run price:backfill:ytd` = from 1 January, `npm run price:backfill:1y` = last 365 days); in Docker: `docker compose exec api node dist/collector/cli/backfill.js --days 30` |

## Configuration

`src/config/env.ts` is the only file that reads `process.env`. Every variable is declared there and in
`.env.example`; invalid or missing values stop the process with a list of problems (never values).
A test keeps `.env.example` and the schema in sync. In production, set the variables through the
node's secret manager; no env file ships in the image.

## Notes

- Money and quantities are `Decimal` end to end and are returned as strings.
- Every portfolio/transaction query filters by the authenticated user's id; e2e tests prove isolation.
- Transaction writes lock the portfolio row and replay the whole history (weighted average cost);
  a change that would sell more than held returns `422 INSUFFICIENT_QUANTITY`.
- Feature access goes through `EntitlementsService` (`BILLING_ENABLED=false` unlocks everything).
- The ESLint exceptions to `n/no-process-env` are listed in `eslint.config.mjs`.
