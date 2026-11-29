# Account plans and limits

`User.type` is `USER` or `ADMIN` (default `USER`). It is separate from `User.planCode`, which
references a database `Plan` row. There is no admin site or public role/plan editing endpoint yet.
Registration and profile updates cannot set these fields. No payment integration is added.

The profile and avatar show the effective database plan name. The profile's Upgrade plan button
opens a comparison of active plans from authenticated `GET /plans`, including portfolio and
per-portfolio transaction limits. Current-plan selection and all plan-change buttons are disabled;
the dialog states that upgrades are not available yet. Adding an active plan row also adds it to
this comparison automatically.

The migration seeds:

| Plan code | Portfolios per account | Transactions per portfolio |
|---|---|---|
| `FREE` | 3 | 15 |
| `PRO` | unlimited | unlimited |

The default Gold portfolio counts toward the portfolio limit. BUY and SELL transactions both
count. Existing over-limit records are retained; transactions remain editable/deletable and only
additional creates are blocked with `403 LIMIT_REACHED`. Concurrent creates are serialized before checking counts.
`ADMIN` does not automatically mean a paid plan.

Numeric limits apply even with `BILLING_ENABLED=false`; that switch only unlocks boolean features.
Plan limits are authoritative in PostgreSQL and DB edits apply on subsequent API checks, including
when entitlements are cached. Refresh the web page to reload its displayed entitlements. Existing
boolean feature gating retains its current catalogue; this table configures numeric limits.

Database operators can change a plan's limits:

```sql
UPDATE "Plan"
SET "maxPortfolios" = 3, "maxTransactionsPerPortfolio" = 15, "updatedAt" = NOW()
WHERE "code" = 'FREE';
```

`NULL` means unlimited; finite limits must be positive. Adding another plan requires no enum or
schema change:

```sql
INSERT INTO "Plan" ("code", "name", "maxPortfolios", "maxTransactionsPerPortfolio")
VALUES ('PREMIUM', 'Premium', NULL, NULL);
```

Account assignment is a separate, privileged database operation:

```sql
UPDATE "User" SET "planCode" = 'PRO' WHERE "email" = 'account@example.com';
UPDATE "User" SET "type" = 'ADMIN' WHERE "email" = 'administrator@example.com';
```

Inactive assigned plans fall back to `FREE`. Keep the default `FREE` plan available. The migration
defaults existing accounts to `USER`/`FREE` without deleting or modifying portfolios/transactions.
Applying these SQL changes to production requires operator review; no production assignments or
configuration changes were performed as part of implementation.
