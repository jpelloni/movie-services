import SwaggerParser from "@apidevtools/swagger-parser";
import { Ajv2020 } from "ajv/dist/2020.js";
import * as addFormatsModule from "ajv-formats";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { loadConfig } from "../../src/config/index.js";
import { type Container, createContainer } from "../../src/container.js";
import { openApiDocument } from "../../src/http/openapi.js";

// ajv-formats is CommonJS; normalise the default export under ESM interop.
const addFormats = addFormatsModule.default.default ?? addFormatsModule.default;

let container: Container;
beforeAll(async () => {
  container = await createContainer(loadConfig({ ...process.env, LOG_LEVEL: "silent", RATINGS_LINKS_PATH: "" }));
});
afterAll(async () => {
  await container?.close();
});

// The OpenAPI 3.1 schema objects are JSON Schema 2020-12, so ajv can validate responses directly.
const ajv = new Ajv2020({ strict: false, allErrors: true });
addFormats(ajv);
ajv.addSchema({ $id: "spec", components: openApiDocument.components });

type Method = "get";
function responseSchema(path: string, status: number) {
  const op = (openApiDocument.paths as Record<string, Record<Method, { responses: Record<string, any> }>>)[path]
    ?.get;
  const response = op?.responses[String(status)];
  if (!response) throw new Error(`Spec does not document ${status} for GET ${path}`);
  return response.content["application/json"].schema as { $ref: string };
}

function expectMatchesSpec(specPath: string, status: number, body: unknown) {
  const { $ref } = responseSchema(specPath, status);
  const validate = ajv.getSchema(`spec${$ref}`);
  if (!validate) throw new Error(`Schema ${$ref} not found`);
  const valid = validate(body);
  expect(valid, JSON.stringify(validate.errors, null, 2)).toBe(true);
}

describe("OpenAPI document", () => {
  it("is a valid OpenAPI 3.1 document", async () => {
    await expect(SwaggerParser.validate(structuredClone(openApiDocument) as never)).resolves.toBeDefined();
  });

  it("is served at /openapi.json", async () => {
    const res = await request(container.app).get("/openapi.json").expect(200);
    expect(res.body).toEqual(JSON.parse(JSON.stringify(openApiDocument)));
  });

  it("serves Swagger UI at /docs", async () => {
    const res = await request(container.app).get("/docs/").expect(200);
    expect(res.text).toContain("swagger-ui");
  });
});

describe("responses match the OpenAPI document", () => {
  const cases: Array<[url: string, specPath: string, status: number]> = [
    ["/movies", "/movies", 200],
    ["/movies?page=10000", "/movies", 200],
    ["/movies?page=0", "/movies", 400],
    ["/movies/5", "/movies/{movieId}", 200],
    ["/movies/27906", "/movies/{movieId}", 200],
    ["/movies/999999999", "/movies/{movieId}", 404],
    ["/movies/abc", "/movies/{movieId}", 400],
    ["/movies/year/1995?order=desc", "/movies/year/{year}", 200],
    ["/movies/year/abcd", "/movies/year/{year}", 400],
    ["/movies/genre/Science%20Fiction?page=2", "/movies/genre/{genre}", 200],
    ["/movies/genre/NotAGenre", "/movies/genre/{genre}", 200],
    ["/movies?page=100001", "/movies", 400],
    ["/health", "/health", 200],
    ["/ready", "/ready", 200],
  ];

  it.each(cases)("GET %s → %s %i", async (url, specPath, status) => {
    const res = await request(container.app).get(url).expect(status);
    expectMatchesSpec(specPath, status, res.body);
  });

  it("documents every route the app serves", () => {
    expect(Object.keys(openApiDocument.paths).sort()).toEqual(
      ["/health", "/ready", "/movies", "/movies/{movieId}", "/movies/genre/{genre}", "/movies/year/{year}"].sort(),
    );
  });
});
