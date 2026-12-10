import { MAX_PAGE } from "./validation/schemas.js";

/**
 * OpenAPI 3.1 description of the Movie API.
 * Kept in sync with the implementation by tests/integration/openapi.test.ts, which validates
 * the document and checks real responses against these schemas.
 */
const ref = (name: string) => ({ $ref: `#/components/schemas/${name}` });
const nullable = (schema: object) => ({ oneOf: [schema, { type: "null" }] });
const json = (schema: object) => ({ "application/json": { schema } });

const errorResponse = (description: string) => ({ description, content: json(ref("Error")) });
const listResponses = {
  "200": { description: "A page of movies", content: json(ref("MovieList")) },
  "400": errorResponse("Invalid parameters"),
  "500": errorResponse("Unexpected server error"),
};

const pageParam = {
  name: "page",
  in: "query",
  description: "1-based page number. Pages hold `PAGE_SIZE` movies (50 by default).",
  schema: { type: "integer", minimum: 1, maximum: MAX_PAGE, default: 1 },
};

export const openApiDocument = {
  openapi: "3.1.0",
  info: {
    title: "Movie API",
    version: "1.0.0",
    description:
      "Read-only API over the movies and ratings SQLite databases.\n\n" +
      "**Ratings:** the ratings data is keyed by MovieLens IDs, so it is joined to movies through a " +
      "MovieLens links file (`RATINGS_LINKS_PATH`). Without one, `averageRating` is `null` and " +
      "`ratingCount` is 0.",
  },
  servers: [{ url: "/" }],
  tags: [{ name: "Movies" }, { name: "Operations" }],
  paths: {
    "/movies": {
      get: {
        tags: ["Movies"],
        operationId: "listMovies",
        summary: "List all movies",
        description: "Ordered by movieId.",
        parameters: [pageParam],
        responses: listResponses,
      },
    },
    "/movies/{movieId}": {
      get: {
        tags: ["Movies"],
        operationId: "getMovie",
        summary: "Get movie details",
        parameters: [
          {
            name: "movieId",
            in: "path",
            required: true,
            description: "The `movieId` from a list response.",
            schema: { type: "integer", minimum: 1, maximum: Number.MAX_SAFE_INTEGER },
            example: 680,
          },
        ],
        responses: {
          "200": { description: "Movie details", content: json(ref("MovieDetails")) },
          "400": errorResponse("movieId is not a positive integer"),
          "404": errorResponse("No movie with that ID"),
          "500": errorResponse("Unexpected server error"),
        },
      },
    },
    "/movies/year/{year}": {
      get: {
        tags: ["Movies"],
        operationId: "listMoviesByYear",
        summary: "List movies released in a year",
        description: "Sorted by release date (ties broken by movieId), ascending by default.",
        parameters: [
          {
            name: "year",
            in: "path",
            required: true,
            schema: { type: "string", pattern: "^\\d{4}$" },
            example: "1995",
          },
          pageParam,
          { name: "order", in: "query", schema: { type: "string", enum: ["asc", "desc"], default: "asc" } },
        ],
        responses: listResponses,
      },
    },
    "/movies/genre/{genre}": {
      get: {
        tags: ["Movies"],
        operationId: "listMoviesByGenre",
        summary: "List movies in a genre",
        description: "Genre names match case-insensitively. Unknown genres return an empty list.",
        parameters: [
          {
            name: "genre",
            in: "path",
            required: true,
            schema: { type: "string", minLength: 1, maxLength: 100 },
            example: "Science Fiction",
          },
          pageParam,
        ],
        responses: listResponses,
      },
    },
    "/health": {
      get: {
        tags: ["Operations"],
        operationId: "health",
        summary: "Liveness check",
        description: "Reports that the process is running. Does not touch the databases.",
        responses: { "200": { description: "Service is up", content: json(ref("Health")) } },
      },
    },
    "/ready": {
      get: {
        tags: ["Operations"],
        operationId: "ready",
        summary: "Readiness check",
        description: "Reports whether the databases can serve queries. Use this to gate traffic.",
        responses: {
          "200": { description: "Ready to serve traffic", content: json(ref("Ready")) },
          "503": { description: "Not ready", content: json(ref("NotReady")) },
        },
      },
    },
  },
  components: {
    schemas: {
      Money: {
        type: "object",
        description: "Amount in whole US dollars.",
        required: ["amount", "currency"],
        additionalProperties: false,
        properties: {
          amount: { type: "integer", minimum: 1, example: 4000000 },
          currency: { type: "string", const: "USD" },
        },
      },
      MovieSummary: {
        type: "object",
        required: ["movieId", "imdbId", "title", "genres", "releaseDate", "budget"],
        additionalProperties: false,
        properties: {
          movieId: { type: "integer", description: "Use with GET /movies/{movieId}.", example: 5 },
          imdbId: { ...nullable({ type: "string", example: "tt0113101" }), description: "`null` when blank in the source." },
          title: { type: "string", example: "Four Rooms" },
          genres: { type: "array", items: { type: "string" }, example: ["Crime", "Comedy"] },
          releaseDate: nullable({ type: "string", format: "date", example: "1995-12-09" }),
          budget: { ...nullable(ref("Money")), description: "`null` when the budget is unknown." },
        },
      },
      MovieDetails: {
        type: "object",
        required: [
          "movieId",
          "imdbId",
          "title",
          "genres",
          "releaseDate",
          "budget",
          "description",
          "runtime",
          "averageRating",
          "ratingCount",
          "originalLanguage",
          "productionCompanies",
        ],
        additionalProperties: false,
        properties: {
          movieId: { type: "integer", example: 5 },
          imdbId: nullable({ type: "string" }),
          title: { type: "string" },
          genres: { type: "array", items: { type: "string" } },
          releaseDate: nullable({ type: "string", format: "date" }),
          budget: nullable(ref("Money")),
          description: nullable({ type: "string" }),
          runtime: { ...nullable({ type: "number" }), description: "Minutes." },
          averageRating: {
            ...nullable({ type: "number", minimum: 0, maximum: 5 }),
            description: "Mean rating rounded to 2 decimals; `null` when unrated or ratings are not linked.",
          },
          ratingCount: { type: "integer", minimum: 0 },
          originalLanguage: {
            ...nullable({ type: "string" }),
            description: "Always `null`: the source column is empty.",
          },
          productionCompanies: { type: "array", items: { type: "string" } },
        },
      },
      Pagination: {
        type: "object",
        required: ["page", "pageSize", "totalItems", "totalPages"],
        additionalProperties: false,
        properties: {
          page: { type: "integer", minimum: 1 },
          pageSize: { type: "integer", minimum: 1, example: 50 },
          totalItems: { type: "integer", minimum: 0 },
          totalPages: { type: "integer", minimum: 0 },
        },
      },
      MovieList: {
        type: "object",
        required: ["data", "pagination"],
        additionalProperties: false,
        properties: {
          data: { type: "array", items: ref("MovieSummary") },
          pagination: ref("Pagination"),
        },
      },
      Error: {
        type: "object",
        required: ["error"],
        additionalProperties: false,
        properties: {
          error: {
            type: "object",
            required: ["code", "message"],
            additionalProperties: false,
            properties: {
              code: { type: "string", enum: ["VALIDATION_ERROR", "NOT_FOUND", "BAD_REQUEST", "INTERNAL_ERROR"] },
              message: { type: "string" },
              details: {
                description: "Present for VALIDATION_ERROR.",
                type: "array",
                items: {
                  type: "object",
                  required: ["path", "message"],
                  properties: { path: { type: "string" }, message: { type: "string" } },
                },
              },
            },
          },
        },
      },
      Ready: {
        type: "object",
        required: ["status", "ratings"],
        properties: {
          status: { type: "string", const: "ready" },
          ratings: { type: "string", enum: ["enabled", "disabled"] },
          ratingsCoverage: {
            type: "object",
            description:
              "Present when ratings are enabled. Counts distinct rated MovieLens IDs and how many of them were linked to a catalog movie or had their link rejected.",
            required: ["ratedMovies", "linked", "rejected"],
            additionalProperties: false,
            properties: {
              ratedMovies: { type: "integer", minimum: 0, example: 9066 },
              linked: { type: "integer", minimum: 1, example: 9025 },
              rejected: { type: "integer", minimum: 0, example: 41 },
            },
          },
        },
      },
      NotReady: {
        type: "object",
        required: ["status"],
        properties: { status: { type: "string", const: "unavailable" } },
      },
      Health: {
        type: "object",
        required: ["status"],
        properties: { status: { type: "string", const: "ok" } },
      },
    },
  },
};
