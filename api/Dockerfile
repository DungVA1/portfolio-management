# syntax=docker/dockerfile:1
# API image. Built and deployed on its own node; configuration comes only from the environment.

FROM node:22-alpine AS deps
WORKDIR /app
ENV SCARF_ANALYTICS=false
COPY package.json package-lock.json ./
RUN npm ci

FROM deps AS build
COPY . .
# prisma.config.ts requires DATABASE_URL to be set; generation does not connect, so a dummy is fine.
RUN DATABASE_URL=postgresql://build:build@localhost:5432/build npm run build

FROM node:22-alpine AS runtime
ENV NODE_ENV=production SCARF_ANALYTICS=false
WORKDIR /app
COPY package.json package-lock.json ./
# prisma stays in dependencies so this image can run `prisma migrate deploy`
RUN npm ci --omit=dev && npm cache clean --force
COPY --from=build /app/dist ./dist
COPY prisma ./prisma
COPY prisma.config.ts ./
USER node
EXPOSE 3001
CMD ["node", "dist/main.js"]
