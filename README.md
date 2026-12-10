# Movie API Code Test

## Pre-requisites

* An IDE or text editor of your choice
* [Sqlite3](http://www.sqlitetutorial.net/)


## Task
Your task is to create an API on top of a couple different databases.  It should conform to the user stories provided below.  You are free to use whatever language you prefer, however our tech stack features NodeJS, Java and Ruby. If you're comfortable with any of these, try to favor them.  Google and the interwebs are at your disposal.

**The Databases**
The databases are provided as a SQLite3 database in `db/`.  It does not require any credentials to login.  You can run SQL queries directly against the database using:

```
sqlite <path to db file>
```

`.tables` will return a list of available tables and `.schema <table>` will provide the schema.

## Considerations
When developing your solution, please consider the following:

* Structure of your endpoints - Can you easily extend the API to support new endpoints as feature requests come in?
* Quality of your code - Does your code demonstrate the use of design patterns?
* Testability - Is your code testable?
* Can your solution be easily configured and deployed?  Consider guidelines from [12 Factor App](http://12factor.net/)


## User Stories

#### List All Movies
AC:

* An endpoint exists that lists all movies
* List is paginated: 50 movies per page, the page can be altered with the `page` query params
* Columns should include: imdb id, title, genres, release date, budget
* Budget is displayed in dollars

#### Movie Details
AC:

* An endpoint exists that lists the movie details for a particular movie
* Details should include: imdb id, title, description, release date, budget, runtime, average rating, genres, original language, production companies
* Budget should be displayed in dollars
* Ratings are pulled from the rating database

#### Movies By Year
AC:

* An endpoint exists that will list all movies from a particular year 
* List is paginated: 50 movies per page, the page can be altered with the `page` query params
* List is sorted by date in chronological order
* Sort order can be descending
* Columns include: imdb id, title, genres, release date, budget

#### Movies By Genre
AC:

* An endpoint exists that will list all movies by a genre
* List is paginated: 50 movies per page, the page can be altered with the `page` query params
* Columns include: imdb id, title, genres, release date, budget

## Tips

* This is a test of your abilities and not how fast you can crank through random stories.  As such, it is more important to produce well structured code that meets the criteria in the user stories rather than getting all stories done.
* If you get stuck, please ask someone.  We want to know how you work both as an individual and as part of a team.  You will not lose points for asking for help on something that is unclear or where you are stuck.

---

## Solution: Running the API

Node.js + TypeScript, Express 5, TypeORM (better-sqlite3 driver), zod, pino, Vitest.

```bash
npm install
npm run dev            # tsx watch on http://localhost:3000
npm test               # unit + integration tests (integration tests use db/*.db)
npm run build && npm start
```

Docker (databases are mounted read-only, not baked into the image):

```bash
docker build -t movie-services .
docker run -p 3000:3000 -v "$PWD/db:/data:ro" movie-services
```

### Configuration
All config comes from environment variables. See [.env.example](.env.example): `PORT`, `MOVIES_DB_PATH`, `RATINGS_DB_PATH`, `PAGE_SIZE` (default 50), `RATINGS_ENABLED` (default `false`), `SQLITE_CACHE_KB`, and `LOG_LEVEL`.

### Endpoints

| Method | Path | Query | Description |
|---|---|---|---|
| GET | `/movies` | `page` | All movies, 50 per page |
| GET | `/movies/:movieId` | | Movie details plus average rating |
| GET | `/movies/year/:year` | `page`, `order=asc\|desc` | Movies released in a year, sorted by release date |
| GET | `/movies/genre/:genre` | `page` | Movies in a genre (case-insensitive) |
| GET | `/health` | | Liveness check |
| GET | `/docs` | | Swagger UI (interactive API docs) |
| GET | `/openapi.json` | | OpenAPI 3.1 document |

```bash
curl 'localhost:3000/movies?page=2'
curl 'localhost:3000/movies/5'
curl 'localhost:3000/movies/year/1995?order=desc'
curl 'localhost:3000/movies/genre/Science%20Fiction?page=2'
```

The OpenAPI document is defined in [src/http/openapi.ts](src/http/openapi.ts). `tests/integration/openapi.test.ts` validates it and checks real responses against its schemas, so the tests fail if the docs drift from the code.

List responses look like `{ data: [...], pagination: { page, pageSize, totalItems, totalPages } }`.
Budget is returned as `{ "amount": 4000000, "currency": "USD" }`, or `null` when unknown (stored as 0).
Errors look like `{ error: { code, message, details? } }` with status 400 or 404.

### Design
Requests flow through route → controller → service → repository:
- `src/http`: Express routes and controllers, zod validation, and error middleware. `createApp()` builds the app without binding a port.
- `src/services`: use cases and pagination.
- `src/repositories`: repository interfaces with TypeORM implementations. The two SQLite files each get their own read-only `DataSource`.
- `src/mappers`: map entities to response DTOs.
- `src/container.ts`: the composition root, the only place concrete classes are wired together.

To add an endpoint, add a repository method, a service method, a controller handler, and a route.

### Data notes
- `imdbId` is not unique in `movies` (16 duplicates), so details are looked up by `movieId`.
- `language` is empty in every row, so `originalLanguage` is always `null`.
- About 480 `productionCompanies` values are malformed JSON (unescaped quotes). A tolerant parser recovers the names.
- **Ratings are disabled by default.** `ratings.movieId` appears to hold MovieLens IDs, while `movies.movieId` holds TMDB IDs. Only about 2.8k of the 9k rated IDs exist in `movies`, and the ones that do point to the wrong films: ratings for 296, 318 and 593 (MovieLens *Pulp Fiction*, *Shawshank*, *Silence of the Lambs*) land on *Terminator 3*, *The Million Dollar Hotel* and *Solaris*. Until an ID mapping exists, `averageRating` is `null` and `ratingCount` is 0. Set `RATINGS_ENABLED=true` to turn on the `movieId` join, which reads from the ratings DB as the user story describes. A MovieLens-to-IMDb links table would fix this properly.
- The DBs have no indexes and are opened read-only. A large SQLite page cache (`SQLITE_CACHE_KB`) keeps table scans in memory after the first request.
