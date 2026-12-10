import { z } from "zod";
import { ValidationError } from "../errors/HttpError.js";

/** Largest page accepted; keeps (page - 1) * PAGE_SIZE far inside the safe-integer range. */
export const MAX_PAGE = 100_000;

/**
 * Strict decimal positive integer (rejects "0x10", "1e2", " 5", "05") that stays exact as a
 * JavaScript number: values above `max` (at most Number.MAX_SAFE_INTEGER) are rejected.
 */
const positiveIntString = (name: string, max = Number.MAX_SAFE_INTEGER) =>
  z
    .string()
    .regex(/^[1-9]\d{0,15}$/, `${name} must be a positive integer`)
    .transform(Number)
    .pipe(z.number().int().max(max, `${name} must be at most ${max}`));

export const pageQuery = z.object({
  page: positiveIntString("page", MAX_PAGE).default(1),
});

export const yearListQuery = pageQuery.extend({
  order: z.enum(["asc", "desc"]).default("asc"),
});

export const movieIdParams = z.object({
  movieId: positiveIntString("movieId"),
});

export const yearParams = z.object({
  year: z.string().regex(/^\d{4}$/, "year must be a 4-digit year").transform(Number),
});

export const genreParams = z.object({
  genre: z.string().trim().min(1).max(100),
});

/** Parses input against a schema, converting failures into a 400 ValidationError. */
export function validate<S extends z.ZodType>(schema: S, input: unknown): z.output<S> {
  const result = schema.safeParse(input);
  if (!result.success) {
    throw new ValidationError(
      result.error.issues.map((i) => ({ path: i.path.join("."), message: i.message })),
    );
  }
  return result.data;
}
