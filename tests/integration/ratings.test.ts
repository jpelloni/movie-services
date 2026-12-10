import { writeFileSync } from "node:fs";
import path from "node:path";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { loadConfig } from "../../src/config/index.js";
import { type Container, createContainer } from "../../src/container.js";
import { createRatingsFixture } from "../helpers/ratingsFixture.js";

// MovieLens 296 is Pulp Fiction (TMDB 680). Catalog movieId 296 is Terminator 3 (TMDB 296).
// MovieLens 318 is Shawshank (TMDB 278); the fixture gives it a wrong IMDb ID on purpose.
const fixture = createRatingsFixture([296, 318]);
const config = (env: Record<string, string>) =>
  loadConfig({ ...process.env, LOG_LEVEL: "silent", RATINGS_DB_PATH: fixture.file, ...env });

let container: Container;
beforeAll(async () => {
  container = await createContainer(config({ RATINGS_LINKS_PATH: "tests/fixtures/links.csv" }));
});
afterAll(async () => {
  await container?.close();
  fixture.cleanup();
});

describe("ratings joined through the MovieLens links file", () => {
  it("attaches MovieLens 296's ratings to Pulp Fiction (TMDB 680)", async () => {
    const res = await request(container.app).get("/movies/680").expect(200);
    expect(res.body).toMatchObject({
      movieId: 680,
      imdbId: "tt0110912",
      title: "Pulp Fiction",
      averageRating: 4.26,
      ratingCount: 324,
    });
  });

  it("does not attach them to catalog movie 296 (Terminator 3)", async () => {
    const res = await request(container.app).get("/movies/296").expect(200);
    expect(res.body).toMatchObject({ title: "Terminator 3: Rise of the Machines", averageRating: null, ratingCount: 0 });
  });

  it("drops links whose IMDb ID disagrees with the catalog", async () => {
    const res = await request(container.app).get("/movies/278").expect(200);
    expect(res.body).toMatchObject({ title: "The Shawshank Redemption", averageRating: null, ratingCount: 0 });
  });

  it("reports ratings as enabled in readiness", async () => {
    await request(container.app).get("/ready").expect(200, { status: "ready", ratings: "enabled" });
  });
});

describe("links file validation at startup", () => {
  it("refuses to start when a rated MovieLens ID has no link (wrong release)", async () => {
    const partial = path.join(fixture.dir, "links-partial.csv");
    writeFileSync(partial, "movieId,imdbId,tmdbId\n296,0110912,680\n");
    await expect(createContainer(config({ RATINGS_LINKS_PATH: partial }))).rejects.toThrow(
      /1 rated MovieLens IDs have no link \(e\.g\. 318\)/,
    );
  });

  it("refuses to start on a malformed links file", async () => {
    const bad = path.join(fixture.dir, "links-bad.csv");
    writeFileSync(bad, "movieId,tmdbId\n296,680\n");
    await expect(createContainer(config({ RATINGS_LINKS_PATH: bad }))).rejects.toThrow(/header/);
  });
});
