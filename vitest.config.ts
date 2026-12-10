import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["tests/**/*.test.ts"],
    setupFiles: ["reflect-metadata"],
    testTimeout: 15_000,
    coverage: {
      provider: "v8",
      include: ["src/**"],
      // The entrypoint is exercised by tests/integration/server.test.ts in a child process,
      // which in-process V8 coverage cannot observe.
      exclude: ["src/server.ts"],
      reporter: ["text", "html"],
    },
  },
});
