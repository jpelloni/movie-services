import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { loadConfig } from "../../src/config/index.js";
import { type Container, createContainer } from "../../src/container.js";

// Runs against the real (read-only) SQLite databases in db/.
let container: Container;
const api = () => request(container.app);
const testConfig = (env: Record<string, string> = {}) =>
  loadConfig({ ...process.env, LOG_LEVEL: "silent", RATINGS_LINKS_PATH: "", ...env });

beforeAll(async () => {
  container = await createContainer(testConfig());
});
afterAll(async () => {
  await container?.close();
});

const LIST_KEYS = ["budget", "genres", "imdbId", "movieId", "releaseDate", "title"];

describe("GET /health", () => {
  it("reports ok", async () => {
    await api().get("/health").expect(200, { status: "ok" });
  });
});

describe("GET /movies", () => {
  it("returns 50 movies per page with list columns", async () => {
    const res = await api().get("/movies").expect(200);
    expect(res.body.data).toHaveLength(50);
    expect(Object.keys(res.body.data[0]).sort()).toEqual(LIST_KEYS);
    expect(res.body.pagination).toMatchObject({ page: 1, pageSize: 50, totalItems: 45430, totalPages: 909 });
  });

  it("supports the page query param", async () => {
    const [p1, p2] = await Promise.all([api().get("/movies?page=1"), api().get("/movies?page=2")]);
    expect(p2.body.pagination.page).toBe(2);
    expect(p2.body.data[0].imdbId).not.toBe(p1.body.data[0].imdbId);
  });

  it("accepts the maximum page", async () => {
    const res = await api().get("/movies?page=100000").expect(200);
    expect(res.body.data).toEqual([]);
  });

  it("returns an empty page past the end", async () => {
    const res = await api().get("/movies?page=10000").expect(200);
    expect(res.body.data).toEqual([]);
  });

  it.each(["0", "-1", "abc", "1.5", "1e3", "0x2", "", "%201", "100001", "9007199254740993"])("rejects page=%s", async (page) => {
    const res = await api().get(`/movies?page=${page}`).expect(400);
    expect(res.body.error.code).toBe("VALIDATION_ERROR");
  });
});

describe("GET /movies/:movieId", () => {
  it("returns all detail fields", async () => {
    const res = await api().get("/movies/296").expect(200);
    expect(res.body).toMatchObject({
      movieId: 296,
      imdbId: "tt0181852",
      title: expect.any(String),
      genres: expect.any(Array),
      productionCompanies: expect.any(Array),
    });
    for (const key of ["description", "runtime", "releaseDate", "originalLanguage", "averageRating", "ratingCount"]) {
      expect(res.body).toHaveProperty(key);
    }
  });

  it("links every list item to its details", async () => {
    const list = await api().get("/movies").expect(200);
    for (const item of list.body.data.slice(0, 5)) {
      const details = await api().get(`/movies/${item.movieId}`).expect(200);
      expect(details.body).toMatchObject(item);
    }
  });

  it("returns null for blank IMDb IDs", async () => {
    const res = await api().get("/movies/genre/drama?page=1").expect(200);
    expect(res.body.data.every((m: { imdbId: unknown }) => m.imdbId === null || /^tt\d+$/.test(m.imdbId as string))).toBe(true);
  });

  it("returns null ratings when no links file is configured", async () => {
    const res = await api().get("/movies/296").expect(200);
    expect(res.body).toMatchObject({ averageRating: null, ratingCount: 0 });
  });

  it("cleans malformed production company names", async () => {
    const res = await api().get("/movies/27906").expect(200);
    expect(res.body.productionCompanies).toContain("Check Entertainment");
  });

  it("represents budget in dollars", async () => {
    const res = await api().get("/movies/5").expect(200);
    expect(res.body.budget).toEqual({ amount: 4000000, currency: "USD" });
  });

  it("returns 404 for unknown movies", async () => {
    const res = await api().get("/movies/999999999").expect(404);
    expect(res.body.error.code).toBe("NOT_FOUND");
  });

  it.each(["abc", "0x10", "1e2", "05", "%20", "0", "9007199254740992", "9007199254740993", "99999999999999999"])(
    "returns 400 for movieId=%s", async (id) => {
    const res = await api().get(`/movies/${id}`).expect(400);
    expect(res.body.error.code).toBe("VALIDATION_ERROR");
  });
});

describe("GET /movies/year/:year", () => {
  it("lists movies from that year in chronological order", async () => {
    const res = await api().get("/movies/year/1995").expect(200);
    const dates: string[] = res.body.data.map((m: { releaseDate: string }) => m.releaseDate);
    expect(res.body.data).toHaveLength(50);
    expect(dates.every((d) => d.startsWith("1995-"))).toBe(true);
    expect(dates).toEqual([...dates].sort());
    expect(Object.keys(res.body.data[0]).sort()).toEqual(LIST_KEYS);
  });

  it("supports descending order", async () => {
    const res = await api().get("/movies/year/1995?order=desc").expect(200);
    const dates: string[] = res.body.data.map((m: { releaseDate: string }) => m.releaseDate);
    expect(dates).toEqual([...dates].sort().reverse());
  });

  it("paginates", async () => {
    const res = await api().get("/movies/year/1995?page=2").expect(200);
    expect(res.body.pagination.page).toBe(2);
  });

  it.each(["95", "abcd", "19955"])("rejects year=%s", async (year) => {
    await api().get(`/movies/year/${year}`).expect(400);
  });

  it("handles years before 1000 without error", async () => {
    const res = await api().get("/movies/year/0999").expect(200);
    expect(res.body.data).toEqual([]);
  });

  it("rejects an invalid order", async () => {
    await api().get("/movies/year/1995?order=sideways").expect(400);
  });
});

describe("GET /movies/genre/:genre", () => {
  it("lists only movies in the genre (case-insensitive)", async () => {
    const res = await api().get("/movies/genre/comedy").expect(200);
    expect(res.body.data).toHaveLength(50);
    for (const m of res.body.data) expect(m.genres).toContain("Comedy");
    expect(Object.keys(res.body.data[0]).sort()).toEqual(LIST_KEYS);
  });

  it("handles multi-word genres and pagination", async () => {
    const res = await api().get("/movies/genre/Science%20Fiction?page=2").expect(200);
    expect(res.body.pagination.page).toBe(2);
    for (const m of res.body.data) expect(m.genres).toContain("Science Fiction");
  });

  it("returns an empty list for an unknown genre", async () => {
    const res = await api().get("/movies/genre/NotAGenre").expect(200);
    expect(res.body).toMatchObject({ data: [], pagination: { totalItems: 0 } });
  });
});

describe("malformed requests", () => {
  it("returns 400 (not 500) for an undecodable path parameter", async () => {
    const res = await api().get("/movies/genre/%E0%A4%A").expect(400);
    expect(res.body.error.code).toBe("BAD_REQUEST");
  });
});

describe("unknown routes", () => {
  it("returns a JSON 404", async () => {
    const res = await api().get("/nope").expect(404);
    expect(res.body.error.code).toBe("NOT_FOUND");
  });
});
