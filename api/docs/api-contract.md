# API contract (v1)

Base URL: `<API_URL>/api/v1`. JSON in and out. Swagger UI at `/api/docs` (not in production).

Conventions:

- Responses use explicit field allowlists for the current UI. Database ownership, audit metadata,
  repeated request context and unused analytics are not serialized. Internal collection/transfer and
  health endpoints retain their operational contracts. Deploy API and web changes together.
- **Money and quantities are decimal strings** (for example `"136000000"`, `"2.5000"`), never floats.
  Clients may convert to `Number` for charts only.
- Gold prices from the source are **VND per luong** (`buyPrice`, `sellPrice`). Fields ending in
  `PerChi` are VND per chi (`per luong / 10`).
- Units: `CHI`, `CAY` (= luong = 10 chi), `GRAM` (1 chi = 3.75 g).
- Times are ISO 8601 UTC strings. Display them in `Asia/Ho_Chi_Minh`.
- Authenticated endpoints need `Authorization: Bearer <accessToken>`.
- The refresh token is an `httpOnly` cookie named `refresh_token`, path `/api/v1/auth`. Browser calls
  to `/auth/*` must use `credentials: 'include'`. The web app sends cookie-authenticated
  operations through its same-origin `/api/v1/auth/*` proxy to `INTERNAL_API_URL`, so the
  refresh cookie survives reloads even when the API is on another site. Bearer-only API
  calls can still use the API's public origin.

## Errors

```json
{ "statusCode": 422, "code": "INSUFFICIENT_QUANTITY", "message": "Human readable message", "details": {} }
```

| code | status | notes |
|---|---|---|
| `VALIDATION_ERROR` | 400 / 422 | `details: [{ "path": "quantity", "message": "..." }]`; 422 for rejected imported market data |
| `UNAUTHORIZED` | 401 | missing/invalid/expired access token |
| `INVALID_CREDENTIALS` | 401 | login failed |
| `INVALID_REFRESH_TOKEN` | 401 | refresh cookie missing, expired, revoked or reused |
| `INVALID_CURRENT_PASSWORD` | 400 | change-password with a wrong `currentPassword` |
| `FORBIDDEN` | 403 | for example a bad `Origin` on cookie endpoints |
| `FEATURE_LOCKED` | 403 | extra fields: `feature`, `requiredPlan` |
| `LIMIT_REACHED` | 403 | extra fields: `feature`, `limit` |
| `NOT_FOUND` | 404 | also used for resources owned by another user |
| `EMAIL_TAKEN` | 409 | register with an existing email |
| `INSUFFICIENT_QUANTITY` | 422 | the change would make the held quantity negative at some point in time. `details: { "transactionId": "...", "occurredAt": "...", "shortByChi": "1.0000" }` |
| `RATE_LIMITED` | 429 | `Retry-After` header (seconds) |
| `PRICE_NOT_AVAILABLE` | 503 | no price was ever collected |
| `INTERNAL_ERROR` | 500 | no stack traces |

## Public (rate limited)

### `GET /health`
`200 { "status": "ok", "checks": { "database": "ok", "redis": "ok" } }`, or `503` with `"status": "error"` and the failing check set to `"error"`.

### `GET /prices/latest?product=SJC_1L`
`product` is optional (default `SJC_1L`). `Cache-Control: public, max-age=60`.

```json
{
  "source": "btmc",
  "buyPrice": "129500000",
  "sellPrice": "136000000",
  "buyPricePerChi": "12950000",
  "sellPricePerChi": "13600000",
  "spread": "6500000",
  "sourceUpdatedAt": "2026-11-27T09:37:00.000Z",
  "lastCheckedAt": "2026-11-28T03:30:00.000Z",
  "stale": false
}
```

`lastCheckedAt` is the last successful collector run (may be `null`). `stale` is `true` when there was
no successful run in the last 12 hours.

### `GET /prices/history?product=SJC_1L&range=30d`
`range`: `7d | 30d | 90d | 1y | all` (default `30d`). `1y` and `all` are downsampled to the last point
of each day (Vietnam time). `Cache-Control: public, max-age=300`.

```json
{
  "points": [{ "t": "2026-11-27T09:37:00.000Z", "buyPrice": "129500000", "sellPrice": "136000000" }]
}
```
Points are sorted by `t` ascending; range and downsampling follow the request.
The response also includes `previousPoint` (same shape as a point, or `null`): the last actual quote before the requested window. Charts use it to draw the entering line clipped at the boundary; it is excluded from the in-range `points` and high/low statistics. For `all`, it is `null`. Portfolio timelines forward it as `previousPrice`.

## Scheduled price ingestion

### `POST /internal/collect`

Requires `COLLECTOR_MODE=http` and `Authorization: Bearer <COLLECT_SECRET>` (not a user JWT).
A local caller that can reach BTMC may submit one SJC price to this endpoint so Vercel
does not need to connect to BTMC. Live collection is not run in CI: hosted runners also time out.
For syncing local price history, use the [Gold price-transfer guide](transfer-gold-prices.md).

```json
{
  "points": [{
    "productCode": "SJC_1L",
    "buyPrice": "129500000",
    "sellPrice": "136000000",
    "sourceUpdatedAt": "2026-11-27T09:37:00.000Z"
  }]
}
```

Prices are VND per luong. Exactly one point is accepted; unsupported products, unknown fields,
invalid decimals and invalid/future timestamps return `400 VALIDATION_ERROR`. The server fixes
the source to its configured adapter (`btmc`) and enforces price bounds, sell >= buy and the
existing maximum jump against stored prices; rejected market data returns `422 VALIDATION_ERROR`.
Missing/incorrect collection secrets return `401 UNAUTHORIZED` without storage or collection.

Success: `200 { "fetched": 1, "inserted": 1, "rejected": 0 }`. Resubmitting the same source timestamp
is safe (`inserted: 0`). New inserts invalidate the price caches. A body with no `points` retains
the legacy behavior: the API fetches BTMC itself. Worker mode is unchanged.

### `POST /internal/prices/import`

Available in `COLLECTOR_MODE=http`. Requires `Authorization: Bearer <COLLECT_SECRET>`;
user JWTs do not authorize imports. This is a gold-price-only transfer endpoint.

```json
{
  "points": [{
    "source": "btmc-daily",
    "productCode": "SJC_1L",
    "buyPrice": "129500000.25",
    "sellPrice": "136000000.50",
    "sourceUpdatedAt": "2026-11-27T10:00:00.000Z",
    "fetchedAt": "2026-11-28T03:30:00.000Z"
  }]
}
```

One to 100 rows. Accepted sources: `btmc`, `btmc-daily`; product: `SJC_1L`. Unknown fields,
invalid decimals and invalid/future timestamps return `400 VALIDATION_ERROR`. Sane price bounds
and sell >= buy are checked for the entire batch before writing; violations return
`422 VALIDATION_ERROR`. Historical rows are not compared against today's quote for jump detection.

`200 { "received": 1, "inserted": 1, "skipped": 0 }`, with `Cache-Control: no-store`.
Duplicates on `(source, productCode, sourceUpdatedAt)` are skipped, preserving the existing row.
Original source and timestamps are retained; IDs are generated. Price caches are invalidated,
but the live collection freshness marker is not updated. No user/portfolio/transaction data is
accepted. See [the transfer guide](transfer-gold-prices.md).

## Plan comparison

`GET /plans` requires a user access token and the `account.plans` feature (enabled on both initial
plans). Returns active database plans ordered by code, with `Cache-Control: private, no-store`:

```json
[
  { "code": "FREE", "name": "Free", "maxPortfolios": 3, "maxTransactionsPerPortfolio": 15 },
  { "code": "PRO", "name": "Pro", "maxPortfolios": null, "maxTransactionsPerPortfolio": null }
]
```

`null` means unlimited. Authentication/profile responses include `user.plan.code` and
`user.plan.name` from the effective database plan. The profile page displays these names and
offers a read-only comparison; selecting/upgrading/downgrading a plan is not implemented.

## Auth

Login, register and refresh have a stricter rate limit (default 10 per minute per IP; login also per email).

| Method and path | Body | Success |
|---|---|---|
| `POST /auth/register` | `{ "email", "password" }` (password 10 to 128 characters) | `201 AuthResponse` + refresh cookie. Creates the default "Gold" portfolio |
| `POST /auth/login` | `{ "email", "password" }` | `200 AuthResponse` + refresh cookie |
| `POST /auth/refresh` | none (cookie) | `200 AuthResponse` + rotated refresh cookie |
| `POST /auth/logout` | none (cookie) | `204`, cookie cleared, token revoked |
| `GET /auth/me` | Bearer | `200 Me` |
| `PATCH /auth/me` | Bearer. `{ "name": string \| null }` (max 60, trimmed; `null` or `""` removes it). The email cannot be changed | `200 User` |
| `POST /auth/change-password` | Bearer + cookie. `{ "currentPassword", "newPassword" }` (new: 10 to 128, different from the current) | `200 AuthResponse` + new refresh cookie. Revokes every other refresh token of the user. Shares the auth rate limit and the per-email login limit |
| `GET /entitlements` | Bearer | `200 Entitlements` |

```ts
type User = { email: string; name: string | null; plan: { code: string; name: string }; createdAt: string };
type AuthResponse = { accessToken: string; user: User };
type Entitlements = {
  billingEnabled: boolean;   // false enables boolean features; database plan limits still apply
  features: Record<FeatureKey, { enabled: boolean; limit: number | null }>; // null = unlimited
};
type Me = User & { entitlements: Entitlements };
type FeatureKey =
  | 'portfolio.crypto' | 'portfolio.banking'
  | 'portfolio.max_count' | 'portfolio.max_transactions';
```

Only capability grants currently consumed by the UI are returned. The API keeps its full
policy matrix internally for authorization, including capabilities omitted from these responses.

The web app fetches `/auth/me` once after login or session restoration and shares the cached result
across screens. It explicitly refreshes after profile/password changes (and future plan changes),
syncs header/profile data and clears authenticated caches on logout. Navigation, idle time,
window focus and network reconnect do not trigger additional profile requests.

## Portfolios and transactions (Bearer)

```ts
type Portfolio = { id: string; name: string; assetType: 'GOLD' | 'CRYPTO' | 'BANKING'; transactionCount: number };
type Transaction = {
  id: string; type: 'BUY' | 'SELL';
  quantityChi: string;     // normalised
  inputQuantity: string;   // as typed
  inputUnit: 'CHI' | 'CAY' | 'GRAM';
  pricePerChi: string;     // VND per chi
  totalAmount: string;     // quantityChi * pricePerChi, VND
  occurredAt: string; note: string | null;
};
type TransactionInput = {
  type: 'BUY' | 'SELL';
  quantity: string | number;            // > 0
  unit: 'CHI' | 'CAY' | 'GRAM';
  price: string | number;               // > 0, VND per priceUnit
  priceUnit: 'CHI' | 'CAY' | 'GRAM';
  occurredAt: string;                   // ISO; not in the future
  note?: string | null;                 // max 500 characters
};
```

| Method and path | Body | Success |
|---|---|---|
| `GET /portfolios` | | `200 Portfolio[]` |
| `POST /portfolios` | `{ "name", "assetType"?: "GOLD" }` | `201 Portfolio` (`LIMIT_REACHED` when over `portfolio.max_count`) |
| `GET /portfolios/:id` | | `200 Portfolio` |
| `GET /portfolios/:id/transactions` | | `200 Transaction[]`, newest `occurredAt` first |
| `POST /portfolios/:id/transactions` | `TransactionInput` | `201 Transaction` |
| `PATCH /transactions/:id` | `Partial<TransactionInput>` (`unit` and `quantity` together; `price` and `priceUnit` together) | `200 Transaction` |
| `DELETE /transactions/:id` | | `204` |

Every change replays the whole history; if the held quantity would go negative at any point the
request fails with `422 INSUFFICIENT_QUANTITY` and nothing is saved.

### `GET /portfolios/:id/summary`

```ts
type PortfolioSummary = {
  name: string;
  transactionCount: number;
  quantity: { chi: string; cay: string; gram: string };
  averageCostPerChi: string;
  costBasis: string;
  price: { buyPricePerChi: string; sourceUpdatedAt: string; stale: boolean } | null;
  valueAtBuyPrice: string | null; // held gold valued at the current dealer buyback price
  unrealisedPnlAtBuyPrice: string | null;
  unrealisedPnlPctAtBuyPrice: string | null; // null when cost basis is zero
};
```
Money is rounded to 0 decimals (VND), average cost to 2 decimals, quantities to 4 decimals, percents to 2 decimals (half up).

### `GET /portfolios/:id/timeline?range=30d`

```ts
type Timeline = {
  markers: {
    transactionId: string; t: string; type: 'BUY' | 'SELL'; quantityChi: string; pricePerChi: string;
    avgCostPerChi: string; // weighted average at that time: after a BUY, before a SELL
    holdingChi: string;    // quantity held right after this transaction
  }[];
  prices: { t: string; buyPrice: string; sellPrice: string }[]; // per luong, for both charts
  previousPrice: { t: string; buyPrice: string; sellPrice: string } | null;
};
```
The UI derives holdings and cost overlays from transaction markers and prices; there is no duplicate value-points array. All earlier transactions are replayed to compute accurate in-range markers.

### `GET /summary`

```ts
type OverviewBase = { id: string; name: string; transactionCount: number };
type PortfolioOverview = OverviewBase & (
  | { assetType: 'GOLD'; quantity: { chi: string }; valueAtBuyPrice: string | null; price: { stale: boolean } | null }
  | { assetType: 'CRYPTO'; coinsHeld: number; totalValue: string | null }
  | { assetType: 'BANKING'; totals: { currency: string; principal: string; maturityAmount: string }[] }
);
type TotalSummary = { portfolios: PortfolioOverview[] };
```

## Multi-asset portfolios

`Portfolio.assetType` is `GOLD | CRYPTO | BANKING`; `transactionCount` counts gold
transactions, crypto trades or deposits. `POST /portfolios` accepts all three types.
`PATCH /portfolios/:id` accepts `{ "name": "New name" }`. Asset type is immutable.
`DELETE /portfolios/:id` returns 204 and cascades all records. All operations are
restricted to the authenticated owner. Shared portfolio/record limits come from Plan.

Gold detail summary/timeline/transaction routes apply only to GOLD. `/summary` returns all
portfolio cards in creation order. It replaces separate list, Crypto detail and deposit requests
on the overview screen. No trades, quotes, deposits or chart histories are included. Crypto totals
use the latest non-future quote per held coin and are null if any positive holding has no quote;
empty/closed holdings total zero. Banking totals stay separate per currency, summing the same
per-deposit rounded maturity projections as the detail screen (an empty portfolio shows VND zero).

### Banking (`portfolio.banking` feature)

- `GET /banks`: active DB catalogue `{code,name}[]`, including OTHER.
- `GET /portfolios/:id/deposits`: `BankDeposit[]` with projected fields.
- `POST /portfolios/:id/deposits`: create.
- `PUT /portfolios/:id/deposits/:recordId`: replace all input fields.
- `DELETE /portfolios/:id/deposits/:recordId`: 204.

Input: `{label, bankCode, bankName?, currency?, principal, annualRate, depositDate,
termValue, termUnit, maturityDate?}`. Decimal amounts are strings, max 4 fractional
places and 14 integer digits. `annualRate` is required, 0–100 inclusive. Currency
defaults to VND; custom codes are 3–10 uppercase letters (send the actual code, not
OTHER). OTHER bank requires bankName; other names are snapshotted from the catalogue.
Dates are real YYYY-MM-DD calendar dates (1990–2200). Positive integer termValue,
MONTHS (max1200) or DAYS (max36500). Default maturity adds calendar months (clamped)
or days; override allowed, strictly after deposit date. No holiday adjustment.

Output returns the resolved input fields plus id, projectedInterest and maturityAmount.
`bankName` and `maturityDate` are always resolved. Ownership IDs, creation timestamps
and the intermediate day count are not returned. Simple gross projection = principal × annualRate / 100 × actual
elapsed days / 365; maturityAmount = principal + interest. Values are rounded once
to the currency's display precision (2 decimals for custom currencies). No FX,
compounding, tax, fees or early-withdrawal rules. Formula reference:
[Vietcombank interest calculator](https://www.vietcombank.com.vn/vi-VN/KHCN/Cong-cu-Tien-ich/KHCN---Lai-suat).
Treat it as a projection; the bank contract controls the actual payout.

### Crypto (`portfolio.crypto` feature)

- `GET /portfolios/:id/crypto`: `{trades, quotes, coins, series, totalValue}`.

  Each coin's `series.points` contains `{t, averageCost, marketPrice, value}`.
  Decimal amounts are strings; `averageCost` is null when nothing is held. `marketPrice` is null before the first saved quote. `value` is the quantity held at `t`
  multiplied by the latest market quote recorded at or before `t`, or null without a quote;
  zero holdings have value `"0"`. Snapshots include both trade and quote events, plus now.
  Weighted average buy cost includes buy fees; partial sales keep the remaining average cost.
  Market quotes are entered manually. Execution prices are separate and never fill missing quotes.
- `POST /portfolios/:id/crypto/trades`: create.
- `PUT /portfolios/:id/crypto/trades/:recordId`: replace all input fields.
- `DELETE /portfolios/:id/crypto/trades/:recordId`: 204; rejects invalid remaining ledger.
- `POST /portfolios/:id/crypto/quotes`: create/update a snapshot at the same coin/time.
- `DELETE /portfolios/:id/crypto/quotes/:recordId`: 204.

Trade input: `{coinKey,symbol,type,quantity,price,fee?,occurredAt}`. coinKey is a stable
lowercase identifier (max100, letters/digits plus `:._/-`), symbol uppercase max15;
use network/contract identity for ambiguous symbols. Same coinKey must use a
consistent symbol. BUY/SELL, quantity positive max12 fractional places, VND price
per coin positive max8 places, total VND fee nonnegative max4 places (default0).
Amounts max14 integer digits. occurredAt is required RFC3339, 1990 through now.
Quotes: `{coinKey,price,observedAt}` with same price precision and timestamp range.
Record a trade before a quote. There is no automatic market price source.

Each coin returns coinKey, symbol, quantity, costBasis, averageCost, latest quote
(`{price}` or null), value and unrealisedPnl. Trades return only
`{id,coinKey,symbol,type,quantity,price,fee,occurredAt}`; quotes return only
`{id,coinKey,price,observedAt}`. Ownership IDs and creation timestamps are not returned. Weighted average includes VND buy fees in costs and
subtracts sell fees from proceeds. Backdated changes replay under a portfolio lock;
no overselling. Decimal strings throughout. Current value requires a manual quote
unless holding is zero. totalValue is null if any positive holding lacks a quote.
Series contain snapshots per coin with the fields described above; values use only quotes known at
that time, carrying forward between updates, null before the first quote. Quote
snapshots do not consume plan transaction slots. Latest manual prices can be old;
their timestamps are available in the quote history. Portfolio creation checks type entitlements.
