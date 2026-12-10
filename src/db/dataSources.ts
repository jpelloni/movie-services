import type Database from "better-sqlite3";
import { DataSource } from "typeorm";
import { Movie } from "../entities/Movie.js";
import { Rating } from "../entities/Rating.js";
import { loadInto } from "./inMemoryCopy.js";

/**
 * Each source file is copied into an in-memory SQLite database at startup and indexed there.
 * The provided files have no indexes and are never modified; without indexes every filter is a
 * synchronous full scan on the event loop. The copies are sealed with `query_only` once loaded
 * (see sealReadOnly).
 */
function inMemoryCopyOf(sourcePath: string, entities: Function[], label: string, setupSql: string[]): DataSource {
  return new DataSource({
    type: "better-sqlite3",
    database: ":memory:",
    synchronize: false,
    migrationsRun: false,
    entities,
    prepareDatabase: (db: Database.Database) => loadInto(db, { sourcePath, entities, label, setupSql }),
  });
}

export const createMoviesDataSource = (path: string) =>
  inMemoryCopyOf(path, [Movie], `movies database (${path})`, [
    "CREATE INDEX movies_release_date ON movies (releaseDate, movieId)",
    // Normalised genre table so genre filters are index lookups instead of per-row JSON parsing.
    `CREATE TABLE movie_genres (
       genre TEXT NOT NULL COLLATE NOCASE,
       movieId INTEGER NOT NULL,
       PRIMARY KEY (genre, movieId)
     ) WITHOUT ROWID`,
    `INSERT OR IGNORE INTO movie_genres (genre, movieId)
       SELECT json_extract(g.value, '$.name'), m.movieId
       FROM movies m, json_each(m.genres) g
       WHERE json_valid(m.genres) AND json_extract(g.value, '$.name') IS NOT NULL`,
  ]);

export const createRatingsDataSource = (path: string) =>
  inMemoryCopyOf(path, [Rating], `ratings database (${path})`, [
    "CREATE INDEX ratings_movie ON ratings (movieId, rating)",
    // Filled at startup from a verified MovieLens links file (see src/ratings/links.ts). Keyed on
    // movieLensId so one MovieLens ID can never attach its ratings to more than one film.
    `CREATE TABLE movie_links (
       movieLensId INTEGER PRIMARY KEY,
       tmdbId INTEGER NOT NULL
     )`,
    "CREATE INDEX movie_links_tmdb ON movie_links (tmdbId, movieLensId)",
  ]);

/** Makes the connection reject writes from here on. */
export async function sealReadOnly(ds: DataSource): Promise<void> {
  await ds.query("PRAGMA query_only = ON");
}
