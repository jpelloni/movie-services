import path from "node:path";
import { z } from "zod";

const ConfigSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().positive().default(3000),
  MOVIES_DB_PATH: z.string().min(1).default("db/movies.db"),
  RATINGS_DB_PATH: z.string().min(1).default("db/ratings.db"),
  /** SQLite page cache per connection, in KiB. Large enough to hold the DBs in memory after first read. */
  SQLITE_CACHE_KB: z.coerce.number().int().nonnegative().default(65536),
  /**
   * ratings.movieId appears to use MovieLens ids while movies.movieId uses TMDB ids, so joining
   * them attaches ratings to the wrong films. Off by default until an id mapping is available.
   */
  RATINGS_ENABLED: z.stringbool().default(false),
  PAGE_SIZE: z.coerce.number().int().positive().max(500).default(50),
  LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"]).default("info"),
});

export interface AppConfig {
  env: "development" | "test" | "production";
  port: number;
  moviesDbPath: string;
  ratingsDbPath: string;
  pageSize: number;
  sqliteCacheKb: number;
  ratingsEnabled: boolean;
  logLevel: string;
}

/** Builds config strictly from environment variables (12-factor III). */
export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const parsed = ConfigSchema.safeParse(env);
  if (!parsed.success) {
    throw new Error(`Invalid configuration: ${z.prettifyError(parsed.error)}`);
  }
  const c = parsed.data;
  return {
    env: c.NODE_ENV,
    port: c.PORT,
    moviesDbPath: path.resolve(c.MOVIES_DB_PATH),
    ratingsDbPath: path.resolve(c.RATINGS_DB_PATH),
    pageSize: c.PAGE_SIZE,
    sqliteCacheKb: c.SQLITE_CACHE_KB,
    ratingsEnabled: c.RATINGS_ENABLED,
    logLevel: c.LOG_LEVEL,
  };
}
