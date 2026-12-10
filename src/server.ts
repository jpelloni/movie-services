import "reflect-metadata";
import { loadConfig } from "./config/index.js";
import { createContainer } from "./container.js";

const config = loadConfig();
const container = await createContainer(config);
const { app, logger } = container;

// Express 5 invokes this callback with the error if the port cannot be bound.
const server = app.listen(config.port, (err?: Error) => {
  if (err) {
    logger.fatal({ err, port: config.port }, "Failed to start HTTP server");
    void container.close().finally(() => process.exit(1));
    return;
  }
  logger.info({ port: config.port, env: config.env }, "Movie API listening");
});

// Disposability (12-factor IX): drain HTTP connections, then close DB handles. Runs at most once.
let shuttingDown = false;
const shutdown = (signal: string) => {
  if (shuttingDown) {
    logger.warn({ signal }, "Shutdown already in progress");
    return;
  }
  shuttingDown = true;
  logger.info({ signal }, "Shutting down");
  setTimeout(() => {
    logger.error("Graceful shutdown timed out");
    process.exit(1);
  }, 10_000).unref();
  server.close(async (err) => {
    if (err) logger.error({ err }, "Error closing HTTP server");
    try {
      await container.close();
    } catch (closeErr) {
      logger.error({ err: closeErr }, "Error closing databases");
      process.exit(1);
    }
    process.exit(err ? 1 : 0);
  });
};
process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));
