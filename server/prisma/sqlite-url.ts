import path from "node:path";

const PRISMA_DIR = path.resolve(__dirname);

/**
 * Prisma 5 resolved a relative SQLite URL (file:./dev.db) against the folder
 * holding schema.prisma. Prisma 7 driver adapters resolve it against the
 * process's working directory instead, so make it absolute here.
 */
export function resolveSqliteUrl(url: string): string {
  if (!url.startsWith("file:")) return url;
  const file = url.slice("file:".length);
  if (path.isAbsolute(file)) return url;
  return `file:${path.resolve(PRISMA_DIR, file)}`;
}
