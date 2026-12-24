/// <reference types="vitest" />
import { builtinModules } from "node:module";

import { defineConfig } from "vite";
import dts from "vite-plugin-dts";

import { TraceReporter } from "./src/vitest";

const external = [
  ...builtinModules,
  ...builtinModules.map((name) => `node:${name}`),
  /^@agent-ix\//,
  /^@napi-rs\/keyring/,
  "@clack/prompts",
  "@oclif/core",
  "age-encryption",
  "react",
  "yaml",
  "zod",
  /^vitest(\/|$)/,
];

export default defineConfig({
  plugins: [dts({ rollupTypes: true, include: ["src"] })],
  build: {
    lib: {
      entry: {
        index: "src/index.ts",
        vitest: "src/vitest.ts",
        // Loaded by path: TraceReporter adds it to the projects it runs in.
        setup: "src/setup.ts",
      },
      fileName: (_format, name) => `${name}.js`,
      formats: ["es"],
    },
    target: "node18",
    rollupOptions: {
      external,
    },
  },
  test: {
    globals: true,
    environment: "node",
    // This repository records its own evidence: `make test-evidence`.
    reporters: ["default", new TraceReporter({ outputFile: "junit.xml" })],
    globalSetup: "tests/support/build.ts",
    coverage: {
      provider: "v8",
      include: ["src/**/*.{ts,js}"],
      thresholds: {
        branches: 100,
        functions: 100,
        lines: 100,
        statements: 100,
      },
    },
  },
});
