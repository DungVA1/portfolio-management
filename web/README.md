# portfolios-web

Next.js (App Router) front end for the SJC gold price tracker and portfolio manager.
Built and deployed independently of the api (see `PLAN.md` section 4.5 in the workspace).

## Local development

```bash
cp .env.example .env.local   # then adjust if your api is not on http://localhost:3001
npm ci
npm run dev                  # http://localhost:3000
```

The api must be running (see the api repository) and its `WEB_ORIGIN` must equal this app's origin
(`http://localhost:3000` locally) so CORS and the refresh cookie work.

## Environment

All variables are declared and validated in `src/env.ts`, the only file that reads `process.env`
(enforced by ESLint `n/no-process-env`; the one documented exception is the framework runtime flag in
`src/instrumentation.ts`).

| Variable | Required | Notes |
|---|---|---|
| `NODE_ENV` | no | `development` \| `test` \| `production`, default `development` |
| `PORT` | no | default `3000` |
| `NEXT_PUBLIC_API_URL` | yes | api URL as seen by the **browser**. Inlined at **build time**: validated by `next build`, and changing it needs a rebuild (`--build-arg NEXT_PUBLIC_API_URL=...`) |
| `INTERNAL_API_URL` | yes | api URL used by the Next.js **server** (SSR). Validated when the server starts |

Invalid or missing values stop the build/server with a list of `NAME: reason` lines (values are never printed).

## Scripts

| Script | What it does |
|---|---|
| `npm run dev` | dev server with hot reload |
| `npm run build` / `npm start` | production build / start |
| `npm run lint` | ESLint |
| `npm run typecheck` | `tsc --noEmit` |
| `npm test` | Vitest unit and component tests |

## Notes

- i18n: English (`en`, default) and Vietnamese (`vi`) via next-intl, no locale in the URL; the choice is
  stored in the `NEXT_LOCALE` cookie. Messages live in `messages/*.json`.
- All times are shown in `Asia/Ho_Chi_Minh`. Currency: `1,234,567 VND` (en), `1.234.567 đ` (vi).
- Auth: the access token is kept in memory only; the httpOnly refresh cookie is sent only to `/api/v1/auth/*`.
- Entitlements: `useEntitlements()` and `<Feature>`; with billing disabled on the api everything is unlocked.

## Docker

```bash
docker build --build-arg NEXT_PUBLIC_API_URL=http://localhost:3001 -t portfolios-web .
docker run --rm -p 3000:3000 -e INTERNAL_API_URL=http://host.docker.internal:3001 portfolios-web
```
