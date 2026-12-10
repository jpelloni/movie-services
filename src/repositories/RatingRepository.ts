import type { DataSource, Repository } from "typeorm";
import { Rating } from "../entities/Rating.js";

export interface RatingSummary {
  average: number | null;
  count: number;
}

export interface RatingRepository {
  summaryForMovie(movieId: number): Promise<RatingSummary>;
}

export class TypeOrmRatingRepository implements RatingRepository {
  private readonly repo: Repository<Rating>;

  constructor(dataSource: DataSource) {
    this.repo = dataSource.getRepository(Rating);
  }

  async summaryForMovie(movieId: number): Promise<RatingSummary> {
    const raw = await this.repo
      .createQueryBuilder("r")
      .select("AVG(r.rating)", "average")
      .addSelect("COUNT(*)", "count")
      // ratings.movieId is a MovieLens ID; movie_links maps it to the catalog's TMDB movieId.
      .innerJoin("movie_links", "l", "l.movieLensId = r.movieId")
      .where("l.tmdbId = :movieId", { movieId })
      .getRawOne<{ average: number | null; count: number }>();
    return { average: raw?.average ?? null, count: Number(raw?.count ?? 0) };
  }
}

/** Null Object used when ratings cannot be reliably linked to movies. */
export class UnavailableRatingRepository implements RatingRepository {
  async summaryForMovie(): Promise<RatingSummary> {
    return { average: null, count: 0 };
  }
}
