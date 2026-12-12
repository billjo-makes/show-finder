import path from "node:path";
import { PrismaClient } from "@prisma/client";
import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";
import { env } from "./env";

// Relative SQLite paths resolve against server/prisma/ (Prisma 5 behaviour),
// whether running from src/ (tsx) or dist/ (node).
const PRISMA_DIR = path.resolve(__dirname, "..", "prisma");

function resolveSqliteUrl(url: string): string {
  if (!url.startsWith("file:")) return url;
  const file = url.slice("file:".length);
  if (path.isAbsolute(file)) return url;
  return `file:${path.resolve(PRISMA_DIR, file)}`;
}

const adapter = new PrismaBetterSqlite3({ url: resolveSqliteUrl(env.DATABASE_URL) });

export const prisma = new PrismaClient({ adapter });
