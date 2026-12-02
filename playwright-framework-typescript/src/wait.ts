import { step } from './step';

export interface PollOptions {
  /** Maximum total wait time in milliseconds (default: 30_000). */
  timeout?: number;
  /** Delay between polling attempts in milliseconds (default: 1_000). */
  interval?: number;
  /** Diagnostic label shown in Playwright steps and timeout error messages. */
  message?: string;
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Bounded condition poller for non-UI asynchronous state (e.g., waiting for an
 * upstream API job, document indexing pipeline, or cross-system sync to settle).
 * Prefer Playwright's native auto-retrying `expect(locator)` assertions for UI elements.
 */
export async function pollUntil<T>(
  action: () => Promise<T>,
  predicate: (value: T) => boolean,
  { timeout = 30_000, interval = 1_000, message = 'Async condition not met' }: PollOptions = {},
): Promise<T> {
  return step(`poll: ${message}`, async () => {
    const deadline = Date.now() + timeout;
    let lastValue: T | undefined;

    while (Date.now() < deadline) {
      lastValue = await action();
      if (predicate(lastValue)) {
        return lastValue;
      }
      const remaining = deadline - Date.now();
      if (remaining <= 0) break;
      await delay(Math.min(interval, remaining));
    }

    let serialized = '<unserializable>';
    try {
      serialized = JSON.stringify(lastValue);
    } catch {
      serialized = String(lastValue);
    }
    throw new Error(`${message} within ${timeout}ms. Last observed value: ${serialized}`);
  });
}
