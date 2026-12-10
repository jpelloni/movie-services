import path from "node:path";
import { z } from "zod";

const optionalPath = z
  .string()
  .optional()
  .transform((v) => (v && v.trim() !== "" ? v.trim() : undefined));

const ConfigSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().positive().default(3000),
  MOVIES_DB_PATH: z.string().min(1).default("db/movies.db"),
  RATINGS_DB_PATH: z.string().min(1).default("db/ratings.db"),
  /**
   * MovieLens links CSV (movieId,imdbId,tmdbId) from the same release as the ratings data.
   * Ratings are served only when this is set, because ratings.movieId is a MovieLens ID and
   * cannot be joined to movies.movieId (a TMDB ID) directly.
   */
  RATINGS_LINKS_PATH: optionalPath,
  PAGE_SIZE: z.coerce.number().int().positive().max(500).default(50),
  LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace", "silent"]).default("info"),
});

export interface AppConfig {
  env: "development" | "test" | "production";
  port: number;
  moviesDbPath: string;
  ratingsDbPath: string;
  /** Undefined when ratings are disabled. */
  ratingsLinksPath: string | undefined;
  pageSize: number;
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
    ratingsLinksPath: c.RATINGS_LINKS_PATH && path.resolve(c.RATINGS_LINKS_PATH),
    pageSize: c.PAGE_SIZE,
    logLevel: c.LOG_LEVEL,
  };
}
