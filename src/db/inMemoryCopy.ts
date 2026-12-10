import Database from "better-sqlite3";
import { getMetadataArgsStorage } from "typeorm";

type Db = Database.Database;

/**
 * Checks that the source database has every table/column the given entities map, so a wrong
 * file (e.g. ratings.db passed as the movies DB) fails at startup instead of on first request.
 */
export function verifySchema(db: Db, entities: Function[], label: string): void {
  const storage = getMetadataArgsStorage();
  for (const entity of entities) {
    const table = storage.tables.find((t) => t.target === entity)?.name ?? entity.name;
    const expected = storage.columns.filter((c) => c.target === entity).map((c) => c.options.name ?? c.propertyName);
    const actual = new Set(
      (db.prepare("SELECT name FROM pragma_table_info(?)").all(table) as { name: string }[]).map((c) => c.name),
    );
    if (actual.size === 0) throw new Error(`${label}: table "${table}" not found`);
    const missing = expected.filter((c) => !actual.has(c));
    if (missing.length) throw new Error(`${label}: table "${table}" is missing columns: ${missing.join(", ")}`);
  }
}

/**
 * Copies every table of the (read-only) source file into `target`, typically an in-memory DB.
 * The source files have no indexes and must not be modified, so we index the copy instead.
 */
export function copyTables(target: Db, sourcePath: string): void {
  const src = new Database(sourcePath, { readonly: true, fileMustExist: true });
  try {
    const tables = src
      .prepare("SELECT name, sql FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'")
      .all() as { name: string; sql: string }[];
    for (const { name, sql } of tables) {
      target.exec(sql);
      const columnCount = src.prepare(`SELECT * FROM "${name}" LIMIT 0`).columns().length;
      const insert = target.prepare(`INSERT INTO "${name}" VALUES (${Array(columnCount).fill("?").join(", ")})`);
      const rows = src.prepare(`SELECT * FROM "${name}"`).raw().iterate() as IterableIterator<unknown[]>;
      target.transaction(() => {
        for (const row of rows) insert.run(row);
      })();
    }
  } finally {
    src.close();
  }
}

/** Loads a read-only source DB into `target`: verify schema, copy rows, then build indexes. */
export function loadInto(target: Db, opts: { sourcePath: string; entities: Function[]; label: string; setupSql: string[] }) {
  const src = new Database(opts.sourcePath, { readonly: true, fileMustExist: true });
  try {
    verifySchema(src, opts.entities, opts.label);
  } finally {
    src.close();
  }
  copyTables(target, opts.sourcePath);
  for (const sql of opts.setupSql) target.exec(sql);
  target.exec("ANALYZE");
}
