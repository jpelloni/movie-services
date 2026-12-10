import type { Request, Response } from "express";
import type { MovieService } from "../../services/MovieService.js";
import { NotFoundError } from "../errors/HttpError.js";
import { genreParams, movieIdParams, pageQuery, validate, yearListQuery, yearParams } from "../validation/schemas.js";

export class MovieController {
  constructor(private readonly service: MovieService) {}

  list = async (req: Request, res: Response) => {
    const { page } = validate(pageQuery, req.query);
    res.json(await this.service.listMovies(page));
  };

  details = async (req: Request, res: Response) => {
    const { movieId } = validate(movieIdParams, req.params);
    const movie = await this.service.getMovieDetails(movieId);
    if (!movie) throw new NotFoundError(`Movie ${movieId} not found`);
    res.json(movie);
  };

  byYear = async (req: Request, res: Response) => {
    const { year } = validate(yearParams, req.params);
    const { page, order } = validate(yearListQuery, req.query);
    res.json(await this.service.listMoviesByYear(year, order, page));
  };

  byGenre = async (req: Request, res: Response) => {
    const { genre } = validate(genreParams, req.params);
    const { page } = validate(pageQuery, req.query);
    res.json(await this.service.listMoviesByGenre(genre, page));
  };
}
