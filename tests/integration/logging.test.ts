import { Writable } from "node:stream";
import { pino } from "pino";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { loadConfig } from "../../src/config/index.js";
import { type Container, createContainer } from "../../src/container.js";

const lines: string[] = [];
const sink = new Writable({
  write(chunk, _enc, cb) {
    lines.push(String(chunk));
    cb();
  },
});

let container: Container;
beforeAll(async () => {
  container = await createContainer(loadConfig({ ...process.env, RATINGS_LINKS_PATH: "" }), {
    logger: pino({ level: "info" }, sink),
  });
});
afterAll(async () => {
  await container?.close();
});

describe("request logging", () => {
  it("never writes credential headers to the log", async () => {
    await request(container.app)
      .get("/health")
      .set("Authorization", "Bearer placeholder-secret-token")
      .set("Cookie", "session=placeholder-secret-cookie")
      .set("X-Api-Key", "placeholder-secret-key")
      .expect(200);

    const log = lines.join("");
    const requestLine = lines.map((l) => JSON.parse(l)).find((l) => l.msg === "request completed");
    expect(requestLine).toMatchObject({ req: { method: "GET", url: "/health" }, res: { statusCode: 200 } });
    expect(log).not.toMatch(/placeholder-secret|authorization|cookie|x-api-key/i);
  });
});
