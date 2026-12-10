import type { Movie } from "../entities/Movie.js";
import type { RatingSummary } from "../repositories/RatingRepository.js";

export interface Money {
  amount: number;
  currency: "USD";
}

export interface MovieSummaryDto {
  /** Identifier for GET /movies/{movieId}. */
  movieId: number;
  imdbId: string | null;
  title: string;
  genres: string[];
  releaseDate: string | null;
  budget: Money | null;
}

export interface MovieDetailsDto extends MovieSummaryDto {
  description: string | null;
  runtime: number | null;
  averageRating: number | null;
  ratingCount: number;
  originalLanguage: string | null;
  productionCompanies: string[];
}

/** Budgets are stored as whole dollars; 0 means "unknown" in the source data. */
export function toMoney(dollars: number | null): Money | null {
  return dollars && dollars > 0 ? { amount: dollars, currency: "USD" } : null;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

export function toMovieSummary(movie: Movie): MovieSummaryDto {
  return {
    movieId: movie.movieId,
    imdbId: movie.imdbId,
    title: movie.title,
    genres: movie.genres.map((g) => g.name),
    releaseDate: movie.releaseDate,
    budget: toMoney(movie.budget),
  };
}

export function toMovieDetails(movie: Movie, ratings: RatingSummary): MovieDetailsDto {
  return {
    ...toMovieSummary(movie),
    description: movie.overview,
    runtime: movie.runtime,
    averageRating: ratings.average === null ? null : round2(ratings.average),
    ratingCount: ratings.count,
    originalLanguage: movie.language,
    productionCompanies: movie.productionCompanies.map((c) => c.name),
  };
}
