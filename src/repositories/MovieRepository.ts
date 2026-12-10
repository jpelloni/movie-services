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
    // releaseDate is ISO text (YYYY-MM-DD); match on the zero-padded year prefix.
    const direction = order === "desc" ? "DESC" : "ASC";
    const qb = this.repo
      .createQueryBuilder("movie")
      .where("substr(movie.releaseDate, 1, 5) = :prefix", { prefix: `${String(year).padStart(4, "0")}-` })
      .orderBy("movie.releaseDate", direction)
      .addOrderBy("movie.movieId", direction);
    return this.paginate(qb, page);
  }

  findByGenre(genre: string, page: PageRequest): Promise<PagedRows<Movie>> {
    // genres is a JSON array of {id, name}; SQLite's JSON1 json_each lets us filter on it in SQL.
    const qb = this.repo
      .createQueryBuilder("movie")
      .where(
        "json_valid(movie.genres) AND EXISTS (SELECT 1 FROM json_each(movie.genres) g " +
          "WHERE json_extract(g.value, '$.name') = :genre COLLATE NOCASE)",
        { genre },
      )
      .orderBy("movie.movieId", "ASC");
    return this.paginate(qb, page);
  }

  private async paginate(qb: SelectQueryBuilder<Movie>, page: PageRequest): Promise<PagedRows<Movie>> {
    const [rows, total] = await qb.offset(page.offset).limit(page.limit).getManyAndCount();
    return { rows, total };
  }
}
