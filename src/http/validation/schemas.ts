import { z } from "zod";
import { ValidationError } from "../errors/HttpError.js";

/** Strict decimal positive integer (rejects "0x10", "1e2", " 5", "05"). */
const positiveIntString = (name: string) =>
  z
    .string()
    .regex(/^[1-9]\d{0,15}$/, `${name} must be a positive integer`)
    .transform(Number);

export const pageQuery = z.object({
  page: positiveIntString("page").default(1),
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
