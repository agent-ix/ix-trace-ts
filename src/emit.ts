/** The environment variable that enables emission. Nothing else does. */
export const EMIT_ENV = "QUIRE_TRACE_EMIT";

/** True only while `QUIRE_TRACE_EMIT` is exactly `1`. */
export function emissionEnabled(): boolean {
  return process.env[EMIT_ENV] === "1";
}

/** `trace("A-1", "B-2")`, for a message about that call. */
export function callText(ids: readonly string[]): string {
  return `trace(${ids.map((id) => JSON.stringify(id)).join(", ")})`;
}

/** Why a call made by `test` of `file` after it ended is refused. */
export function lateCall(test: string, file: string): string {
  return `was called after its test "${test}" in ${file} had finished. Await the work that calls trace(), or call trace() before starting it.`;
}

/** Why a call made in no test's async context is refused. */
export function strayCall(running: readonly string[]): string {
  if (running.length === 0) {
    return "was called outside a running test. Call trace() in the test body.";
  }
  const names = running.map((name) => `"${name}"`).join(", ");
  return `was called outside the async context of any test while tests were running (${names}), so its test cannot be told. Call trace() in the test body, or bind the callback to its test with AsyncResource.bind() from node:async_hooks.`;
}

const ATTRIBUTION_CODE = "ERR_TRACE_ATTRIBUTION";
const SETUP_CODE = "ERR_TRACE_SETUP";

const hasCode = (error: unknown, code: string): boolean =>
  (error as { code?: unknown } | undefined)?.code === code;

/** The error `trace()` throws when it finds no test for a call. */
export function attributionError(message: string): Error {
  return Object.assign(new Error(message), { code: ATTRIBUTION_CODE });
}

/** Is this that error, possibly serialized by a worker process? */
export function isAttributionError(
  error: unknown,
): error is { message: string } {
  return hasCode(error, ATTRIBUTION_CODE);
}

/** The error for a project whose configuration cannot emit. */
export function setupError(message: string): Error {
  return Object.assign(new Error(message), { code: SETUP_CODE });
}

/** Is this that error, possibly serialized by a worker process? */
export function isSetupError(error: unknown): error is { message: string } {
  return hasCode(error, SETUP_CODE);
}
