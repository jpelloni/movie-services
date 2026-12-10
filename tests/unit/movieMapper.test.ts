import { describe, expect, it } from "vitest";
import { toMoney, toMovieDetails, toMovieSummary } from "../../src/mappers/movieMapper.js";
import { makeMovie } from "../fixtures.js";

describe("toMoney", () => {
  it("represents budget in US dollars", () => {
    expect(toMoney(4_000_000)).toEqual({ amount: 4_000_000, currency: "USD" });
  });
  it.each([0, null])("treats %j as unknown", (v) => {
    expect(toMoney(v)).toBeNull();
  });
});

describe("toMovieSummary", () => {
  it("includes only list columns", () => {
    expect(toMovieSummary(makeMovie())).toEqual({
      movieId: 5,
      imdbId: "tt0113101",
      title: "Four Rooms",
      genres: ["Crime", "Comedy"],
      releaseDate: "1995-12-09",
      budget: { amount: 4_000_000, currency: "USD" },
    });
  });
});

describe("toMovieDetails", () => {
  it("includes details and rounds the average rating", () => {
    const dto = toMovieDetails(makeMovie(), { average: 3.456, count: 3 });
    expect(dto).toMatchObject({
      movieId: 5,
      description: expect.stringContaining("Bellhop"),
      runtime: 98,
      averageRating: 3.46,
      ratingCount: 3,
      originalLanguage: null,
      productionCompanies: ["Miramax Films", "A Band Apart"],
    });
  });
  it("returns null average when unrated", () => {
    expect(toMovieDetails(makeMovie(), { average: null, count: 0 }).averageRating).toBeNull();
  });
});
