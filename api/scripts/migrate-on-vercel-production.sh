#!/bin/sh
# Runs at the end of the Vercel build (npm run vercel-build). Applies pending Prisma migrations to
# the production database only: preview deployments never touch it. Uses Neon's direct (unpooled)
# connection when available, because migrations should not go through the connection pooler.
set -eu
if [ "${VERCEL_ENV:-}" = "production" ]; then
  echo "Applying database migrations (production)"
  DATABASE_URL="${DATABASE_URL_UNPOOLED:-$DATABASE_URL}" npx prisma migrate deploy
else
  echo "Skipping database migrations (VERCEL_ENV=${VERCEL_ENV:-unset})"
fi
