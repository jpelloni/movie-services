import { afterEach, describe, expect, it, vi } from "vitest";
import { childProcessEnv, testConfig } from "../helpers/testConfig.js";

afterEach(() => vi.unstubAllEnvs());

describe("test configuration", () => {
  it("ignores the developer's environment", () => {
    vi.stubEnv("PAGE_SIZE", "7");
    vi.stubEnv("MOVIES_DB_PATH", "/somewhere/else.db");
    vi.stubEnv("RATINGS_LINKS_PATH", "/somewhere/links.csv");
    const config = testConfig();
    expect(config.pageSize).toBe(50);
    expect(config.moviesDbPath).toMatch(/db[\\/]movies\.db$/);
    expect(config.ratingsLinksPath).toBeUndefined();
  });

  it("passes only OS essentials to child processes", () => {
    vi.stubEnv("PAGE_SIZE", "7");
    const env = childProcessEnv();
    expect(env.PAGE_SIZE).toBe("50");
    expect(env.PATH ?? env.Path).toBeDefined();
  });
});
