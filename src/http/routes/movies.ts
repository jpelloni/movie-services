import { Router } from "express";
import type { MovieController } from "../controllers/MovieController.js";

export function movieRoutes(controller: MovieController): Router {
  const router = Router();
  // Specific paths are registered before the /:movieId catch-all.
  router.get("/", controller.list);
  router.get("/year/:year", controller.byYear);
  router.get("/genre/:genre", controller.byGenre);
  router.get("/:movieId", controller.details);
  return router;
}
