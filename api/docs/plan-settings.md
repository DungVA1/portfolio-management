# Account plans and limits

`User.type` is `USER` or `ADMIN` (default `USER`). It is separate from `User.planCode`, which
references a database `Plan` row. There is no admin site or public role/plan editing endpoint yet.
Registration and profile updates cannot set these fields. No payment integration is added.

The profile and avatar show the effective database plan name. The profile’s Your plan section also displays the current plan’s portfolio and per-portfolio transaction limits, using the same catalogue and presentation as the comparison cards (null limits display Unlimited). The profile's Upgrade plan button
opens a comparison of active plans from authenticated `GET /plans`, including portfolio and
per-portfolio transaction limits. Current-plan selection and all plan-change buttons are disabled;
the comparison page states that upgrades are not available yet. Adding an active plan row also adds it to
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

## Initial database seed

After applying migrations, run from `api/`:

```sh
npm run db:seed
```

The seed creates missing FREE and PRO plans with the defaults above, then creates this initial
account if its email does not exist:

- Email: `admin@pflm.com`
- Initial password: `Admin@123456`
- User type: `ADMIN`
- Plan: `PRO`

The account includes a default Gold portfolio and an Argon2id password hash. Sign in and change
the initial password in Account settings after initialization. Changing it is a manual step;
there is no forced password-change screen yet.

Docker's `migrate` service and Vercel **production** builds run the seed automatically after
migrations; previews do not. For a built Docker image, the seed can also be run from the repo root:

```sh
docker compose exec api npx prisma db seed
```

Seeding needs only the validated `DATABASE_URL` from `api/.env` or the environment. It preserves
existing passwords, names, roles, plan assignments, portfolios, and plan configuration on reruns.
Concurrent runs are serialized. If the initial email belongs to a non-admin account, the seed
fails without promoting it. An inactive existing PRO plan must be activated before a new
initial administrator can be created.

## Additional administrator accounts

To create another administrator on the PRO plan, run from `api/`:

```sh
npm run admin:create -- --email admin@example.com --name "Administrator"
```

Enter and confirm the password at the hidden prompt (10–128 characters). The script uses the
API's validated environment, including `DATABASE_URL` from `api/.env` or the environment; check
the target database before running it. Apply migrations first so an active `PRO` plan exists.
It creates the account and its default Gold portfolio atomically, hashes the password with
the same Argon2id settings as registration, and prints only the new account's public identifiers.
Existing emails are rejected without changing credentials, roles or plans. PRO limits come
from the existing database configuration; the script does not change them.

For local Docker, the compiled CLI is available in the API container:

```sh
docker compose exec api node dist/users/cli/create-admin.js --email admin@example.com --name "Administrator"
```

For automation, add `--password-stdin` and pipe one password line from your secret manager.
Do not put passwords in command arguments, source files, shell history or logs. Use `--help`
for usage without connecting to the database.

Changing an existing account is a separate, privileged database operation:

```sql
UPDATE "User" SET "planCode" = 'PRO' WHERE "email" = 'account@example.com';
UPDATE "User" SET "type" = 'ADMIN' WHERE "email" = 'administrator@example.com';
```

Inactive assigned plans fall back to `FREE`. Keep the default `FREE` plan available. The migration
defaults existing accounts to `USER`/`FREE` without deleting or modifying portfolios/transactions.
Applying these SQL changes to production requires operator review; no production assignments or
configuration changes were performed as part of implementation.
