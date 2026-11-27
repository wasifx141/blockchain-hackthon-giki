/**
 * Prisma CLI config (Prisma 7+).
 * db push / migrate use the direct (unpooled) Neon URL when set.
 */

import { config as loadEnv } from "dotenv";
import { defineConfig } from "prisma/config";

loadEnv({ path: ".env.local" });
loadEnv({ path: ".env" });

const databaseUrl =
  process.env.DATABASE_URL_UNPOOLED?.trim() ||
  process.env.DATABASE_URL?.trim() ||
  "";

if (!databaseUrl) {
  console.warn(
    "[prisma.config] DATABASE_URL is empty. Set it in .env.local before npm run db:push.",
  );
}

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
  },
  datasource: {
    url: databaseUrl,
  },
});
