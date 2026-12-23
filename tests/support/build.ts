import { execFileSync } from "node:child_process";

import { REPO } from "./run";

/** vitest global setup: build `dist/` once for the tests that load the package. */
export default function build(): void {
  execFileSync("pnpm", ["run", "build"], {
    cwd: REPO,
    env: { ...process.env, VITE_CONFIG_NATIVE_IGNORE_WARNING: "true" },
    stdio: ["ignore", "ignore", "inherit"],
  });
}
