import request from "supertest";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DataSource } from "typeorm";
import { loadConfig } from "../../src/config/index.js";
import { createContainer } from "../../src/container.js";
import { createMoviesDataSource, sealReadOnly } from "../../src/db/dataSources.js";

const config = (env: Record<string, string> = {}) =>
  loadConfig({ ...process.env, LOG_LEVEL: "silent", RATINGS_LINKS_PATH: "", ...env });

afterEach(() => vi.restoreAllMocks());

describe("createContainer", () => {
  it("closes already-opened databases if another one fails to open", async () => {
    const destroy = vi.spyOn(DataSource.prototype, "destroy");
    await expect(
      createContainer(config({ RATINGS_LINKS_PATH: "tests/fixtures/links.csv", RATINGS_DB_PATH: "db/does-not-exist.db" })),
    ).rejects.toThrow();
    expect(destroy).toHaveBeenCalledTimes(1);
  });

  it("refuses to start when the movies DB has the wrong schema", async () => {
    await expect(createContainer(config({ MOVIES_DB_PATH: "db/ratings.db" }))).rejects.toThrow(
      /movies database .*table "movies" not found/,
    );
  });

  it("seals the in-memory copies against writes", async () => {
    const ds = createMoviesDataSource("db/movies.db");
    await ds.initialize();
    try {
      await sealReadOnly(ds);
      await expect(ds.query("DELETE FROM movies")).rejects.toThrow(/readonly|query_only|attempt to write/i);
      expect(await ds.query("SELECT COUNT(*) AS n FROM movies")).toEqual([{ n: 45430 }]);
    } finally {
      await ds.destroy();
    }
  });

  it("reports not ready once the databases are closed", async () => {
    const container = await createContainer(config());
    await container.close();
    await request(container.app).get("/ready").expect(503, { status: "unavailable" });
    await request(container.app).get("/health").expect(200);
  });

  it("close() is idempotent", async () => {
    const container = await createContainer(config());
    await container.close();
    await expect(container.close()).resolves.toBeUndefined();
  });
});
