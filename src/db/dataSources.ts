import { DataSource } from "typeorm";
import { Movie } from "../entities/Movie.js";
import { Rating } from "../entities/Rating.js";

export interface SqliteOptions {
  path: string;
  /** SQLite page cache size in KiB (0 keeps the SQLite default). */
  cacheKb?: number;
}

function readOnlySqlite({ path, cacheKb = 0 }: SqliteOptions, entities: Function[]): DataSource {
  return new DataSource({
    type: "better-sqlite3",
    database: path,
    readonly: true,
    fileMustExist: true,
    synchronize: false,
    migrationsRun: false,
    entities,
    // The source DBs have no indexes, so filters are table scans; a large page cache keeps
    // them in memory after the first read instead of hitting disk on every request.
    prepareDatabase: (db: { pragma(sql: string): unknown }) => {
      if (cacheKb > 0) db.pragma(`cache_size = -${Math.floor(cacheKb)}`);
    },
  });
}

/** The movies and ratings live in separate SQLite files, so each gets its own DataSource. */
export const createMoviesDataSource = (opts: SqliteOptions) => readOnlySqlite(opts, [Movie]);
export const createRatingsDataSource = (opts: SqliteOptions) => readOnlySqlite(opts, [Rating]);
