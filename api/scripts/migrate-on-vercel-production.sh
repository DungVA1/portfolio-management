#!/bin/sh
# Runs at the end of the Vercel build (npm run vercel-build). Applies pending Prisma migrations to
# the production database only, then seeds initial records: previews never touch it. Uses Neon's
# direct (unpooled) connection for migrations when available; seeding uses the normal connection.
set -eu
if [ "${VERCEL_ENV:-}" = "production" ]; then
  echo "Applying database migrations (production)"
  DATABASE_URL="${DATABASE_URL_UNPOOLED:-$DATABASE_URL}" npx prisma migrate deploy
  echo "Seeding initial database records (production)"
  npx prisma db seed
else
  echo "Skipping database migrations (VERCEL_ENV=${VERCEL_ENV:-unset})"
fi
