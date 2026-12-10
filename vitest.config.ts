import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["src/**/*.test.ts"],
    environment: "node",
    coverage: {
      provider: "v8",
      include: ["src/lib/split.ts"],
      reporter: ["text"],
      // Money maths: every line and branch must be exercised.
      thresholds: { lines: 100, branches: 100, functions: 100, statements: 100 },
    },
  },
});
