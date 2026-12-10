import type { ErrorRequestHandler, RequestHandler } from "express";
import { HttpError, NotFoundError } from "../errors/HttpError.js";

export const notFound: RequestHandler = (req, _res, next) => {
  next(new NotFoundError(`Route ${req.method} ${req.path} not found`));
};

/** Express/router errors (e.g. undecodable URL params) carry a numeric status/statusCode. */
function clientErrorStatus(err: unknown): number | null {
  if (typeof err !== "object" || err === null) return null;
  const { status, statusCode } = err as { status?: unknown; statusCode?: unknown };
  const code = typeof status === "number" ? status : statusCode;
  return typeof code === "number" && code >= 400 && code < 500 ? code : null;
}

export const errorHandler: ErrorRequestHandler = (err, req, res, _next) => {
  if (err instanceof HttpError) {
    res.status(err.status).json({ error: { code: err.code, message: err.message, details: err.details } });
    return;
  }
  const clientStatus = clientErrorStatus(err);
  if (clientStatus !== null) {
    req.log?.warn({ err }, "Client error");
    res.status(clientStatus).json({ error: { code: "BAD_REQUEST", message: "Malformed request" } });
    return;
  }
  req.log?.error({ err }, "Unhandled error");
  res.status(500).json({ error: { code: "INTERNAL_ERROR", message: "Internal server error" } });
};
