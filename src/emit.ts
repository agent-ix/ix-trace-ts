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

/** `"a", "b"`, for a message naming tests. */
export function quoted(names: Iterable<string>): string {
  return [...names].map((name) => `"${name}"`).join(", ");
}

/** What to do about a `trace()` call no test can be found for. */
export const BIND_REMEDY =
  "Call trace() in the test body, or bind the callback to its test with AsyncResource.bind() from node:async_hooks.";

/** What to do about a `trace()` call made after its test ended. */
export const LATE_REMEDY =
  "Await the work that calls trace(), or call trace() before starting it.";

const ATTRIBUTION_CODE = "ERR_TRACE_ATTRIBUTION";

/** The error `trace()` throws when it finds no test for a call. */
export function attributionError(message: string): Error {
  return Object.assign(new Error(message), { code: ATTRIBUTION_CODE });
}

/** Is this that error, possibly serialized by a worker process? */
export function isAttributionError(
  error: unknown,
): error is { message: string } {
  return (error as { code?: unknown } | undefined)?.code === ATTRIBUTION_CODE;
}
