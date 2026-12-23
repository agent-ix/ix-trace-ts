import { attributionError, callText, emissionEnabled } from "./emit";
import { RUNNER_REMEDY, channelOf } from "./jest-channel";

// Read once: jest clears a test file's globals when the file ends, and a call
// made after that is still to be refused.
const channel = channelOf(globalThis);

/**
 * Declare the requirement ids the running jest test verifies.
 *
 * Does nothing unless `QUIRE_TRACE_EMIT=1`. The ids go to the test whose async
 * context makes the call, so concurrent tests each keep their own. When no test
 * can be found for the call it throws, and the reporter fails the run even if
 * the error is caught.
 */
export function trace(...ids: string[]): void {
  // The runner opens the channel only while emission is enabled.
  if (channel !== undefined) {
    const refused = channel.declare(ids);
    if (refused !== undefined) throw attributionError(refused);
  } else if (emissionEnabled()) {
    throw new Error(
      `${callText(ids)} has no channel to the reporter. ${RUNNER_REMEDY}`,
    );
  }
}
