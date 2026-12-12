import path from "node:path";
import "dotenv/config";
import { defineConfig } from "prisma/config";
import { resolveSqliteUrl } from "./prisma/sqlite-url";

// Prisma 7 no longer reads the database URL from schema.prisma.
// Relative SQLite paths (file:./dev.db) keep resolving against server/prisma/,
// as they did in Prisma 5, so the existing local database is used.
export default defineConfig({
  schema: path.join("prisma", "schema.prisma"),
  migrations: { path: path.join("prisma", "migrations") },
  datasource: {
    // Default lets `prisma generate` run without a .env (e.g. in CI).
    url: resolveSqliteUrl(process.env.DATABASE_URL ?? "file:./dev.db"),
  },
});
