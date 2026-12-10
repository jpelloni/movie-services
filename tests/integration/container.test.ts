import { afterEach, describe, expect, it, vi } from "vitest";
import { DataSource } from "typeorm";
import { loadConfig } from "../../src/config/index.js";
import { createContainer } from "../../src/container.js";

const config = (env: Record<string, string> = {}) =>
  loadConfig({ ...process.env, LOG_LEVEL: "silent", RATINGS_ENABLED: "true", ...env });

afterEach(() => vi.restoreAllMocks());

describe("createContainer", () => {
  it("closes already-opened databases if another one fails to open", async () => {
    const destroy = vi.spyOn(DataSource.prototype, "destroy");
    await expect(createContainer(config({ RATINGS_DB_PATH: "db/does-not-exist.db" }))).rejects.toThrow();
    expect(destroy).toHaveBeenCalledTimes(1);
  });

  it("close() is idempotent", async () => {
    const container = await createContainer(config());
    await container.close();
    await expect(container.close()).resolves.toBeUndefined();
  });
});
