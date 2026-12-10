import express, { type Express } from "express";
import { pinoHttp } from "pino-http";
import swaggerUi from "swagger-ui-express";
import type { Logger } from "pino";
import { MovieController } from "./controllers/MovieController.js";
import { errorHandler, notFound } from "./middleware/errorHandler.js";
import { movieRoutes } from "./routes/movies.js";
import { openApiDocument } from "./openapi.js";
import type { MovieService } from "../services/MovieService.js";

export interface AppDependencies {
  movieService: MovieService;
  logger?: Logger;
}

/** Builds the Express app without binding a port, so tests can inject dependencies. */
export function createApp({ movieService, logger }: AppDependencies): Express {
  const app = express();
  app.disable("x-powered-by");
  if (logger) app.use(pinoHttp({ logger }));

  app.get("/health", (_req, res) => {
    res.json({ status: "ok" });
  });
  app.get("/openapi.json", (_req, res) => {
    res.json(openApiDocument);
  });
  app.use("/docs", swaggerUi.serve, swaggerUi.setup(openApiDocument));
  app.use("/movies", movieRoutes(new MovieController(movieService)));

  app.use(notFound);
  app.use(errorHandler);
  return app;
}
