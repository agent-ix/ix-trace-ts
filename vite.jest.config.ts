// The jest entries, built after the main config: CommonJS, since jest loads a
// test's imports as CommonJS by default.
import { renameSync } from "node:fs";

import { defineConfig } from "vite";
import dts from "vite-plugin-dts";

// Its own directory: the declaration bundler deletes the declarations it finds
// beside its output. Entries keep their source names, which it goes by.
const outDir = "dist/jest";
const entry = {
  jest: "src/jest.ts",
  "jest-runner": "src/jest-runner.ts",
  "jest-reporter": "src/jest-reporter.ts",
};

export default defineConfig({
  plugins: [
    dts({
      rollupTypes: true,
      include: ["src"],
      // The declarations of a .cjs module in a "type": "module" package.
      afterBuild: () => {
        for (const name of Object.keys(entry)) {
          renameSync(`${outDir}/${name}.d.ts`, `${outDir}/${name}.d.cts`);
        }
      },
    }),
  ],
  build: {
    outDir,
    minify: false,
    lib: {
      entry,
      fileName: (_format, name) => `${name}.cjs`,
      formats: ["cjs"],
    },
    target: "node18",
    rollupOptions: {
      external: [/^node:/, "@jest/globals", "jest-circus/runner"],
      output: { chunkFileNames: "[name]-[hash].cjs" },
    },
  },
});
