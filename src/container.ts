import "reflect-metadata";
import { readFile } from "node:fs/promises";
import { pino, type Logger } from "pino";
import type { DataSource } from "typeorm";
import type { Express } from "express";
import type { AppConfig } from "./config/index.js";
import { createMoviesDataSource, createRatingsDataSource, sealReadOnly } from "./db/dataSources.js";
import { createApp } from "./http/app.js";
import { TypeOrmMovieRepository } from "./repositories/MovieRepository.js";
import {
  type RatingRepository,
  TypeOrmRatingRepository,
  UnavailableRatingRepository,
} from "./repositories/RatingRepository.js";
import { parseLinksCsv, type RatingsCoverage, verifyLinks } from "./ratings/links.js";
import { MovieService } from "./services/MovieService.js";

export interface Container {
  app: Express;
  logger: Logger;
  /** Closes all DB handles. Safe to call more than once. */
  close(): Promise<void>;
}

export interface ContainerOptions {
  /** Overrides the logger built from config (used by tests to capture log output). */
  logger?: Logger;
}

async function destroyAll(dataSources: DataSource[]): Promise<void> {
  await Promise.all(dataSources.filter((ds) => ds.isInitialized).map((ds) => ds.destroy()));
}

/**
 * Loads the MovieLens links file, checks it matches both databases, and fills movie_links.
 * Fails startup if any rated MovieLens ID has no link (the file is from a different release), or
 * if verification leaves no rated movie linked (ratings would be "enabled" but always empty).
 */
async function linkRatings(
  moviesDb: DataSource,
  ratingsDb: DataSource,
  linksPath: string,
  logger: Logger,
): Promise<RatingsCoverage> {
  const links = parseLinksCsv(await readFile(linksPath, "utf8"));
  const catalog = (await moviesDb.query("SELECT movieId, imdbId FROM movies")) as { movieId: number; imdbId: string }[];
  const rated = (await ratingsDb.query("SELECT DISTINCT movieId FROM ratings")) as { movieId: number }[];

  const { verified, unlinkedRatedIds, rejected, coverage } = verifyLinks(
    links,
    new Map(catalog.map((m) => [m.movieId, m.imdbId || null])),
    rated.map((r) => r.movieId),
  );
  if (unlinkedRatedIds.length > 0) {
    throw new Error(
      `Links file ${linksPath} does not match the ratings data: ${unlinkedRatedIds.length} rated MovieLens ` +
        `IDs have no link (e.g. ${unlinkedRatedIds.slice(0, 5).join(", ")}). Use the links file from the same release.`,
    );
  }
  if (coverage.linked === 0) {
    throw new Error(
      `Links file ${linksPath} links none of the ${coverage.ratedMovies} rated movies to the catalog: ` +
        `${coverage.rejected} rated links have a TMDB ID that is missing from the catalog or has a different IMDb ID.`,
    );
  }
  await ratingsDb.transaction(async (tx) => {
    for (const l of verified) {
      // Plain INSERT: the movieLensId primary key rejects a second target for the same MovieLens ID.
      await tx.query("INSERT INTO movie_links (movieLensId, tmdbId) VALUES (?, ?)", [l.movieLensId, l.tmdbId]);
    }
  });
  const log = coverage.rejected > 0 ? logger.warn.bind(logger) : logger.info.bind(logger);
  log(
    { coverage, linksVerified: verified.length, linksRejected: rejected.length },
    "Ratings linked to movies (rejected links have a TMDB ID that is missing from the catalog or has a different IMDb ID)",
  );
  return coverage;
}

/** Composition root: the single place where concrete implementations are wired together. */
export async function createContainer(config: AppConfig, options: ContainerOptions = {}): Promise<Container> {
  const logger = options.logger ?? pino({ level: config.logLevel });
  const moviesDb = createMoviesDataSource(config.moviesDbPath);
  const ratingsDb = config.ratingsLinksPath ? createRatingsDataSource(config.ratingsDbPath) : null;
  const dataSources = [moviesDb, ...(ratingsDb ? [ratingsDb] : [])];
  let ratingsCoverage: RatingsCoverage | undefined;

  try {
    // Each initialize() verifies the source schema, copies it into memory and builds indexes.
    // If any step fails, close whatever did open before propagating the error.
    const results = await Promise.allSettled(dataSources.map((ds) => ds.initialize()));
    const failure = results.find((r): r is PromiseRejectedResult => r.status === "rejected");
    if (failure) throw failure.reason;
    if (ratingsDb && config.ratingsLinksPath) {
      ratingsCoverage = await linkRatings(moviesDb, ratingsDb, config.ratingsLinksPath, logger);
    }
    await Promise.all(dataSources.map(sealReadOnly));
  } catch (err) {
    await destroyAll(dataSources);
    throw err;
  }

  const ratings: RatingRepository = ratingsDb
    ? new TypeOrmRatingRepository(ratingsDb)
    : new UnavailableRatingRepository();
  if (!ratingsDb) logger.warn("Ratings disabled (RATINGS_LINKS_PATH not set): averageRating will be null");

  const movieService = new MovieService(new TypeOrmMovieRepository(moviesDb), ratings, config.pageSize);

  return {
    app: createApp({
      movieService,
      logger,
      readiness: async () => {
        // Cheap round-trip on every DB; fails once handles are closed during shutdown.
        await Promise.all(dataSources.map((ds) => ds.query("SELECT 1")));
        return ratingsCoverage ? { ratings: "enabled", ratingsCoverage } : { ratings: "disabled" };
      },
    }),
    logger,
    close: () => destroyAll(dataSources),
  };
}
