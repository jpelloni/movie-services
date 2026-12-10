import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import Database from "better-sqlite3";

/**
 * Builds a small ratings DB containing only the real ratings for the given MovieLens IDs,
 * so a links fixture can cover every rated ID.
 */
export function createRatingsFixture(movieLensIds: number[]) {
  const dir = mkdtempSync(path.join(tmpdir(), "ratings-fixture-"));
  const file = path.join(dir, "ratings.db");
  const db = new Database(file);
  db.prepare("ATTACH DATABASE ? AS src").run(path.resolve("db/ratings.db"));
  db.exec((db.prepare("SELECT sql FROM src.sqlite_master WHERE name = 'ratings'").get() as { sql: string }).sql);
  db.prepare(`INSERT INTO ratings SELECT * FROM src.ratings WHERE movieId IN (${movieLensIds.map(() => "?").join(",")})`).run(
    ...movieLensIds,
  );
  db.exec("DETACH DATABASE src");
  db.close();
  return { file, dir, cleanup: () => rmSync(dir, { recursive: true, force: true }) };
}
