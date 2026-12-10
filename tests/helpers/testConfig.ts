import { type AppConfig, loadConfig } from "../../src/config/index.js";

/**
 * Explicit configuration for tests. It is built from scratch rather than from process.env, so a
 * developer's local overrides (database paths, PAGE_SIZE, RATINGS_LINKS_PATH, ...) cannot
 * change test behaviour.
 */
export const TEST_ENV: Readonly<Record<string, string>> = {
  NODE_ENV: "test",
  MOVIES_DB_PATH: "db/movies.db",
  RATINGS_DB_PATH: "db/ratings.db",
  RATINGS_LINKS_PATH: "",
  PAGE_SIZE: "50",
  LOG_LEVEL: "silent",
};

export function testConfig(overrides: Record<string, string> = {}): AppConfig {
  return loadConfig({ ...TEST_ENV, ...overrides });
}

/** Environment for child processes: the fixed test config plus only what the OS needs to run node. */
export function childProcessEnv(overrides: Record<string, string> = {}): NodeJS.ProcessEnv {
  const passthrough = ["PATH", "Path", "PATHEXT", "SystemRoot", "TEMP", "TMP", "TMPDIR", "HOME", "USERPROFILE"];
  const os = Object.fromEntries(passthrough.flatMap((k) => (process.env[k] ? [[k, process.env[k]]] : [])));
  return { ...os, ...TEST_ENV, ...overrides };
}
