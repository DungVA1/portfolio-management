# Transfer local gold-price history to a deployed API

This copies only `GoldPrice` rows from the source `DATABASE_URL` through the destination API.
It does not fetch BTMC, and it does not read or transfer users, refresh tokens, portfolios or
transactions. The destination database connection string is not needed.

The target API must first be deployed with `POST /api/v1/internal/prices/import`,
`COLLECTOR_MODE=http` and a configured `COLLECT_SECRET`. That secret authorizes price imports;
enter it locally and do not paste it into chat, command arguments or committed files.

## Behavior

- Supports `SJC_1L` from `btmc` and `btmc-daily`. Unexpected products/sources fail validation.
- Preserves exact decimal values, `sourceUpdatedAt`, and `fetchedAt`. Destination IDs are generated.
- Source reads are paginated. All selected rows are validated before the first upload.
- Defaults to a dry run: no outbound request or destination credential is needed.
- `--apply` sends at most 100 rows per request; `--batch-size N` can reduce this.
- Network failures, HTTP 429 and selected 5xx responses are retried up to three times per batch.
- Batches are spaced to respect the default API rate limit. HTTP 429 honors numeric `Retry-After`.
- Duplicate `(source, productCode, sourceUpdatedAt)` keys are skipped. Existing target rows win;
  no rows are overwritten or deleted. Re-running after an interruption is safe.
- Each batch is validated before its single insert. Earlier successful batches remain if a later
  batch fails. Insert/skip counts describe acknowledged attempts; a lost response followed by a
  retry may report already-imported rows as skipped.
- Prices must pass the existing positive/sane-bounds, spread and timestamp checks. Historical
  rows are not compared against today's price for the live collector's 20% jump rule.
- Price caches are invalidated. Imports do not update the live collector's success timestamp,
  so historical data may correctly remain marked stale until real collection succeeds.

The source is the database in the local API environment. The script excludes rows fetched after
it started, so normal collection can continue. Pause imports/edits/deletes of existing source rows
while transferring to keep the two read passes consistent.

## Run from the host

From `api/`, with `api/.env` pointing to your local database:

```sh
npm run price:transfer -- --dry-run
```

After reviewing the row/source counts, enter the **destination** API's current collection secret.
These commands use zsh (the macOS default):

```sh
read -rs 'PRICE_TRANSFER_SECRET?Destination collection secret: '
printf '%s' "$PRICE_TRANSFER_SECRET" | npm run price:transfer -- \
  --target https://api-ten-azure-62.vercel.app --apply
unset PRICE_TRANSFER_SECRET
```

For bash, use `read -rsp 'Destination collection secret: ' PRICE_TRANSFER_SECRET` instead.
Targets must be HTTPS origins without a path or credentials. Local HTTP is accepted only for
`localhost`, `127.0.0.1` and `::1`. Redirects are refused to keep the bearer secret on the chosen
origin. No new environment variables are needed.

## Run from Docker

Rebuild the local API image after pulling these changes. From the repository root:

```sh
docker compose up -d --build api
docker compose exec -T api node dist/collector/cli/transfer-prices.js --dry-run
```

Then provide the **destination** secret on stdin (it can differ from the local container's secret):

```sh
read -rs 'PRICE_TRANSFER_SECRET?Destination collection secret: '
printf '%s' "$PRICE_TRANSFER_SECRET" | docker compose exec -T api \
  node dist/collector/cli/transfer-prices.js \
  --target https://api-ten-azure-62.vercel.app --apply
unset PRICE_TRANSFER_SECRET
```

Local worker mode may continue running; the transfer reads prices and sends them independently.
Afterward, verify the destination's `/api/v1/prices/latest` and
`/api/v1/prices/history?range=all`. A `401` indicates a missing/mismatched destination secret;
`404` indicates the import route has not been deployed or HTTP collector mode is not enabled.
Price history can be cached by the CDN for up to five minutes after an import.
