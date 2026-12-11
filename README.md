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
Supported Node versions are `^24.11.0 || >=26.0.0` (what the locked dependencies allow). Development, Docker and CI pin Node 26 ([.nvmrc](.nvmrc)), and CI also tests Node 24.11.0.

```bash
npm install
npm run dev            # tsx watch on http://localhost:3000
npm test               # unit + integration tests (integration tests use db/*.db)
npm run test:coverage  # same, with a coverage report in coverage/
npm run build && npm start
npx tsx scripts/bench.ts 20 400   # load test: per-endpoint latency and event-loop delay
```

Docker (databases are mounted read-only, not baked into the image):

```bash
docker build -t movie-services .
docker run -p 3000:3000 -v "$PWD/db:/data:ro" movie-services
```

**Windows:** `better-sqlite3` is a native module. If `npm ci` tries to compile it, no prebuilt binary matched your Node version and you need Python and the C++ build tools, or a Node version with prebuilds. The double-signal shutdown test is skipped on Windows because it relies on POSIX signals.

### Configuration
All config comes from environment variables. See [.env.example](.env.example): `PORT`, `MOVIES_DB_PATH`, `RATINGS_DB_PATH`, `RATINGS_LINKS_PATH`, `PAGE_SIZE` (default 50) and `LOG_LEVEL`.

Startup fails fast if a database file is missing or doesn't have the expected tables and columns.

### Endpoints

| Method | Path | Query | Description |
|---|---|---|---|
| GET | `/movies` | `page` | All movies, 50 per page |
| GET | `/movies/:movieId` | | Movie details plus average rating |
| GET | `/movies/year/:year` | `page`, `order=asc\|desc` | Movies released in a year, sorted by release date |
| GET | `/movies/genre/:genre` | `page` | Movies in a genre (case-insensitive) |
| GET | `/health` | | Liveness: the process is up |
| GET | `/ready` | | Readiness: the databases can serve queries (503 otherwise) |
| GET | `/docs` | | Swagger UI (interactive API docs) |
| GET | `/openapi.json` | | OpenAPI 3.1 document |

```bash
curl 'localhost:3000/movies?page=2'
curl 'localhost:3000/movies/680'
curl 'localhost:3000/movies/year/1995?order=desc'
curl 'localhost:3000/movies/genre/Science%20Fiction?page=2'
```

The OpenAPI document is defined in [src/http/openapi.ts](src/http/openapi.ts). `tests/integration/openapi.test.ts` validates it and checks real responses against its schemas, so the tests fail if the docs drift from the code.

List items include `movieId`, which is the ID for the details route. List responses look like `{ data: [...], pagination: { page, pageSize, totalItems, totalPages } }`, and `page` accepts 1–100000.
Budget is returned as `{ "amount": 4000000, "currency": "USD" }`, or `null` when unknown (stored as 0).
Errors look like `{ error: { code, message, details? } }` with status 400 or 404.

### Ratings
`ratings.movieId` holds MovieLens IDs, while `movies.movieId` holds TMDB IDs, so the two can't be joined directly. For example, MovieLens 296 is *Pulp Fiction* (catalog ID 680), but catalog ID 296 is *Terminator 3*.

Ratings are therefore joined through a MovieLens links file (`movieId,imdbId,tmdbId`) set with `RATINGS_LINKS_PATH`. It must come from the same release as the ratings data. The bundled 100,004 ratings appear to be the `ratings_small.csv` that pairs with `links_small.csv` in Kaggle's "The Movies Dataset". At startup the API:
- refuses to start if any rated MovieLens ID has no link, which means the file is from a different release;
- refuses to start if the file lists a MovieLens ID more than once, since its ratings would then be attributed to several films;
- drops any link whose IMDb ID disagrees with the catalog entry for its TMDB ID, and refuses to start if that leaves no rated movie linked;
- reports coverage (rated movies, linked, rejected) in the startup log and in `GET /ready` as `ratingsCoverage`.

Without `RATINGS_LINKS_PATH`, `averageRating` is `null` and `ratingCount` is 0. No links file is bundled, so the ratings acceptance criterion is met only once one is supplied.

### Design
Requests flow through route → controller → service → repository:
- `src/http`: Express routes and controllers, zod validation, and error middleware. `createApp()` builds the app without binding a port.
- `src/services`: use cases and pagination.
- `src/repositories`: repository interfaces with TypeORM implementations.
- `src/db`: at startup, each SQLite file is checked against the entity schema, copied into an in-memory database, indexed, and then sealed read-only. The source files are never modified.
- `src/ratings`: parses and verifies the MovieLens links file.
- `src/mappers`: map entities to response DTOs.
- `src/container.ts`: the composition root, the only place concrete classes are wired together.

To add an endpoint, add a repository method, a service method, a controller handler, and a route.

Request logs record only the request ID, method, URL and status code. Headers are never logged, so credentials such as `Authorization` or `Cookie` can't reach log collectors.

### Performance
The source databases have no indexes, and `better-sqlite3` runs queries synchronously on the event loop. Scanning the tables on each request blocked every other request, including `/health`. The in-memory copies add an index on `(releaseDate, movieId)` and a `(genre, movieId)` table built from the genres JSON.

`scripts/bench.ts` results in the dev container (20 concurrent clients, 400 requests):

| | Before | After |
|---|---|---|
| Throughput | 53 req/s | 412 req/s |
| Median latency per endpoint | ~360 ms | ~45 ms |
| Event-loop delay (median / 99th percentile) | 154 / 232 ms | 19 / 31 ms |

The cost is about 1.4 s of extra startup to copy and index the data, and the memory for the in-memory copies. The load client runs in the same process as the server, so these latencies are pessimistic. Measure on your target hardware before setting a traffic budget.

### Data notes
- `imdbId` is not unique in `movies` (16 duplicates) and is blank in 17 rows, where the API returns `null`. Use `movieId` to look up details.
- `language` is empty in every row, so `originalLanguage` is always `null`.
- About 480 `productionCompanies` values are malformed JSON (unescaped quotes). A tolerant parser recovers the names.
