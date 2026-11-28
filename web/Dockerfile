# syntax=docker/dockerfile:1
# Web image. Built and deployed independently of the api (PLAN.md 4.5).
# NEXT_PUBLIC_API_URL is inlined into the browser bundle at BUILD time:
#   docker build --build-arg NEXT_PUBLIC_API_URL=https://api.example.com -t portfolios-web .
# Runtime configuration (INTERNAL_API_URL, PORT) comes from the web node's environment.
# No secrets are baked into this image.

FROM node:22-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

FROM node:22-alpine AS build
WORKDIR /app
ARG NEXT_PUBLIC_API_URL
ENV NEXT_PUBLIC_API_URL=${NEXT_PUBLIC_API_URL} \
    NEXT_TELEMETRY_DISABLED=1
COPY --from=deps /app/node_modules ./node_modules
COPY . .
# fails when NEXT_PUBLIC_API_URL is missing or invalid (validated by src/env.ts via next.config.ts)
RUN npm run build

FROM node:22-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0
# standalone output (next.config.ts: output 'standalone') plus static assets and public/
COPY --from=build --chown=node:node /app/public ./public
COPY --from=build --chown=node:node /app/.next/standalone ./
COPY --from=build --chown=node:node /app/.next/static ./.next/static
# run as the unprivileged "node" user shipped with the official image
USER node
EXPOSE 3000
CMD ["node", "server.js"]
