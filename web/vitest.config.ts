import { defineConfig } from "vitest/config";

// Unit tests sit next to the file they test (foo.ts -> foo.test.ts).
export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    include: ["app/**/*.test.{ts,tsx}"],
    environment: "node",
  },
});
