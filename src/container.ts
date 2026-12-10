import "reflect-metadata";
import { pino, type Logger } from "pino";
import type { DataSource } from "typeorm";
import type { Express } from "express";
import type { AppConfig } from "./config/index.js";
import { createMoviesDataSource, createRatingsDataSource } from "./db/dataSources.js";
import { createApp } from "./http/app.js";
import { TypeOrmMovieRepository } from "./repositories/MovieRepository.js";
import {
  type RatingRepository,
  TypeOrmRatingRepository,
  UnavailableRatingRepository,
} from "./repositories/RatingRepository.js";
import { MovieService } from "./services/MovieService.js";

export interface Container {
  app: Express;
  logger: Logger;
  /** Closes all DB handles. Safe to call more than once. */
  close(): Promise<void>;
}

async function destroyAll(dataSources: DataSource[]): Promise<void> {
  await Promise.all(dataSources.filter((ds) => ds.isInitialized).map((ds) => ds.destroy()));
}

/** Composition root: the single place where concrete implementations are wired together. */
export async function createContainer(config: AppConfig): Promise<Container> {
  const logger = pino({ level: config.logLevel });
  const moviesDb = createMoviesDataSource({ path: config.moviesDbPath, cacheKb: config.sqliteCacheKb });
  const ratingsDb = config.ratingsEnabled
    ? createRatingsDataSource({ path: config.ratingsDbPath, cacheKb: config.sqliteCacheKb })
    : null;
  const dataSources = [moviesDb, ...(ratingsDb ? [ratingsDb] : [])];

  // If any DataSource fails to open, close the ones that did before propagating the error.
  const results = await Promise.allSettled(dataSources.map((ds) => ds.initialize()));
  const failure = results.find((r): r is PromiseRejectedResult => r.status === "rejected");
  if (failure) {
    await destroyAll(dataSources);
    throw failure.reason;
  }

  const ratings: RatingRepository = ratingsDb
    ? new TypeOrmRatingRepository(ratingsDb)
    : new UnavailableRatingRepository();
  if (!ratingsDb) logger.warn("Ratings disabled (RATINGS_ENABLED=false): averageRating will be null");

  const movieService = new MovieService(new TypeOrmMovieRepository(moviesDb), ratings, config.pageSize);

  return {
    app: createApp({ movieService, logger }),
    logger,
    close: () => destroyAll(dataSources),
  };
}
