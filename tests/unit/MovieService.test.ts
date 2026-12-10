import { describe, expect, it, vi } from "vitest";
import type { MovieRepository } from "../../src/repositories/MovieRepository.js";
import type { RatingRepository } from "../../src/repositories/RatingRepository.js";
import { MovieService } from "../../src/services/MovieService.js";
import { makeMovie } from "../fixtures.js";

function setup() {
  const movies: MovieRepository = {
    findAll: vi.fn(async () => ({ rows: [makeMovie()], total: 101 })),
    findById: vi.fn(async (id: number) => (id === 5 ? makeMovie() : null)),
    findByYear: vi.fn(async () => ({ rows: [], total: 0 })),
    findByGenre: vi.fn(async () => ({ rows: [makeMovie()], total: 1 })),
  };
  const ratings: RatingRepository = {
    summaryForMovie: vi.fn(async () => ({ average: 4, count: 2 })),
  };
  return { movies, ratings, service: new MovieService(movies, ratings, 50) };
}

describe("MovieService", () => {
  it("translates page numbers into offsets and returns pagination metadata", async () => {
    const { movies, service } = setup();
    const result = await service.listMovies(3);
    expect(movies.findAll).toHaveBeenCalledWith({ offset: 100, limit: 50 });
    expect(result.pagination).toEqual({ page: 3, pageSize: 50, totalItems: 101, totalPages: 3 });
    expect(result.data[0]).toHaveProperty("imdbId", "tt0113101");
  });

  it("passes year and sort order through", async () => {
    const { movies, service } = setup();
    await service.listMoviesByYear(1995, "desc", 1);
    expect(movies.findByYear).toHaveBeenCalledWith(1995, "desc", { offset: 0, limit: 50 });
  });

  it("passes genre through", async () => {
    const { movies, service } = setup();
    await service.listMoviesByGenre("Comedy", 2);
    expect(movies.findByGenre).toHaveBeenCalledWith("Comedy", { offset: 50, limit: 50 });
  });

  it("combines movie and ratings for details", async () => {
    const { ratings, service } = setup();
    const details = await service.getMovieDetails(5);
    expect(ratings.summaryForMovie).toHaveBeenCalledWith(5);
    expect(details).toMatchObject({ movieId: 5, averageRating: 4, ratingCount: 2 });
  });

  it("returns null for unknown movies without querying ratings", async () => {
    const { ratings, service } = setup();
    expect(await service.getMovieDetails(999)).toBeNull();
    expect(ratings.summaryForMovie).not.toHaveBeenCalled();
  });
});
