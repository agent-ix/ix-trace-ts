import { expect } from "@jest/globals";

import { attributionError, callText, emissionEnabled } from "./emit";
import { RUNNER_REMEDY, channelOf } from "./jest-channel";

/**
 * Declare the requirement ids the running jest test verifies.
 *
 * Does nothing unless `QUIRE_TRACE_EMIT=1`. The ids go to the test whose async
 * context makes the call, so concurrent tests each keep their own. When no test
 * can be found for the call it throws, and the reporter fails the run even if
 * the error is caught.
 */
export function trace(...ids: string[]): void {
  if (!emissionEnabled()) return;
  const channel = channelOf(globalThis);
  if (channel === undefined) {
    throw new Error(
      `${callText(ids)} has no channel to the reporter. ${RUNNER_REMEDY}`,
    );
  }
  const refused = channel.declare(
    expect.getState().currentTestIdentity?.(),
    ids,
  );
  if (refused !== undefined) throw attributionError(refused);
}
