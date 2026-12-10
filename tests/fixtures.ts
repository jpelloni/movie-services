import { Movie } from "../src/entities/Movie.js";

export function makeMovie(overrides: Partial<Movie> = {}): Movie {
  return Object.assign(new Movie(), {
    movieId: 5,
    imdbId: "tt0113101",
    title: "Four Rooms",
    overview: "It's Ted the Bellhop's first night on the job...",
    productionCompanies: [
      { id: 14, name: "Miramax Films" },
      { id: 59, name: "A Band Apart" },
    ],
    releaseDate: "1995-12-09",
    budget: 4_000_000,
    revenue: 4_300_000,
    runtime: 98,
    language: null,
    genres: [
      { id: 80, name: "Crime" },
      { id: 35, name: "Comedy" },
    ],
    status: "Released",
    ...overrides,
  });
}
