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
  /** Resolves with status details when dependencies are usable; rejects otherwise. */
  readiness?: () => Promise<Record<string, unknown>>;
}

/**
 * Request logging uses an allowlist: headers are never logged, so credentials such as
 * Authorization or Cookie cannot reach log collectors.
 */
const requestLogSerializers = {
  req: (req: { id?: unknown; method?: string; url?: string }) => ({ id: req.id, method: req.method, url: req.url }),
  res: (res: { statusCode?: number }) => ({ statusCode: res.statusCode }),
};

/** Builds the Express app without binding a port, so tests can inject dependencies. */
export function createApp({ movieService, logger, readiness }: AppDependencies): Express {
  const app = express();
  app.disable("x-powered-by");
  if (logger) app.use(pinoHttp({ logger, serializers: requestLogSerializers }));

  // Liveness: the process is up.
  app.get("/health", (_req, res) => {
    res.json({ status: "ok" });
  });
  // Readiness: the databases can serve queries.
  app.get("/ready", async (req, res) => {
    try {
      const details = readiness ? await readiness() : {};
      res.json({ status: "ready", ...details });
    } catch (err) {
      req.log?.warn({ err }, "Readiness check failed");
      res.status(503).json({ status: "unavailable" });
    }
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
