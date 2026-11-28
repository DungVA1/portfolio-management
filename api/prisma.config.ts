// Prisma CLI configuration (Prisma 7+). Used by `prisma generate` and `prisma migrate`.
// dotenv loads api/.env for local development only; in containers DATABASE_URL comes from the
// platform environment. `env()` reads the variable without touching process.env in our code.
import 'dotenv/config';
import { defineConfig, env } from 'prisma/config';

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations' },
  datasource: { url: env('DATABASE_URL') },
});
