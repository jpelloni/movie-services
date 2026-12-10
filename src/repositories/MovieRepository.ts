import type { DataSource, Repository, SelectQueryBuilder } from "typeorm";
import { Movie } from "../entities/Movie.js";
import type { PageRequest, PagedRows, SortOrder } from "./types.js";

export interface MovieRepository {
  findAll(page: PageRequest): Promise<PagedRows<Movie>>;
  findById(movieId: number): Promise<Movie | null>;
  findByYear(year: number, order: SortOrder, page: PageRequest): Promise<PagedRows<Movie>>;
  findByGenre(genre: string, page: PageRequest): Promise<PagedRows<Movie>>;
}

export class TypeOrmMovieRepository implements MovieRepository {
  private readonly repo: Repository<Movie>;

  constructor(dataSource: DataSource) {
    this.repo = dataSource.getRepository(Movie);
  }

  findAll(page: PageRequest): Promise<PagedRows<Movie>> {
    const qb = this.repo.createQueryBuilder("movie").orderBy("movie.movieId", "ASC");
    return this.paginate(qb, page);
  }

  findById(movieId: number): Promise<Movie | null> {
    return this.repo.findOneBy({ movieId });
  }

  findByYear(year: number, order: SortOrder, page: PageRequest): Promise<PagedRows<Movie>> {
    // releaseDate is ISO text (YYYY-MM-DD), so an inclusive string range is exact and uses the
    // (releaseDate, movieId) index for both filtering and ordering.
    const y = String(year).padStart(4, "0");
    const direction = order === "desc" ? "DESC" : "ASC";
    const qb = this.repo
      .createQueryBuilder("movie")
      .where("movie.releaseDate BETWEEN :from AND :to", { from: `${y}-01-01`, to: `${y}-12-31` })
      .orderBy("movie.releaseDate", direction)
      .addOrderBy("movie.movieId", direction);
    return this.paginate(qb, page);
  }

  findByGenre(genre: string, page: PageRequest): Promise<PagedRows<Movie>> {
    // movie_genres is a case-insensitive (genre, movieId) index built at startup from movies.genres.
    const qb = this.repo
      .createQueryBuilder("movie")
      .where("movie.movieId IN (SELECT g.movieId FROM movie_genres g WHERE g.genre = :genre)", { genre })
      .orderBy("movie.movieId", "ASC");
    return this.paginate(qb, page);
  }

  private async paginate(qb: SelectQueryBuilder<Movie>, page: PageRequest): Promise<PagedRows<Movie>> {
    const [rows, total] = await qb.offset(page.offset).limit(page.limit).getManyAndCount();
    return { rows, total };
  }
}
