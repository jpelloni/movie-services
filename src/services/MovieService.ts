import { type MovieDetailsDto, type MovieSummaryDto, toMovieDetails, toMovieSummary } from "../mappers/movieMapper.js";
import type { MovieRepository } from "../repositories/MovieRepository.js";
import type { RatingRepository } from "../repositories/RatingRepository.js";
import type { PagedRows, SortOrder } from "../repositories/types.js";
import type { Movie } from "../entities/Movie.js";
import { type Paginated, paginated, toPageRequest } from "./pagination.js";

export class MovieService {
  constructor(
    private readonly movies: MovieRepository,
    private readonly ratings: RatingRepository,
    private readonly pageSize: number,
  ) {}

  async listMovies(page: number): Promise<Paginated<MovieSummaryDto>> {
    return this.toPage(await this.movies.findAll(toPageRequest(page, this.pageSize)), page);
  }

  async listMoviesByYear(year: number, order: SortOrder, page: number): Promise<Paginated<MovieSummaryDto>> {
    return this.toPage(await this.movies.findByYear(year, order, toPageRequest(page, this.pageSize)), page);
  }

  async listMoviesByGenre(genre: string, page: number): Promise<Paginated<MovieSummaryDto>> {
    return this.toPage(await this.movies.findByGenre(genre, toPageRequest(page, this.pageSize)), page);
  }

  /** Returns null when the movie does not exist. */
  async getMovieDetails(movieId: number): Promise<MovieDetailsDto | null> {
    const movie = await this.movies.findById(movieId);
    if (!movie) return null;
    const ratings = await this.ratings.summaryForMovie(movieId);
    return toMovieDetails(movie, ratings);
  }

  private toPage({ rows, total }: PagedRows<Movie>, page: number): Paginated<MovieSummaryDto> {
    return paginated(rows.map(toMovieSummary), page, this.pageSize, total);
  }
}
