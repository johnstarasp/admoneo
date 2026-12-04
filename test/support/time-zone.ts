declare const __setTimeZone: (tz: string) => void;

const DEFAULT_TZ = 'Europe/Athens'; // jest.config.js

/** Runs `fn` with the device in time zone `tz` (IANA name), then moves back to the default. */
export function inTimeZone<T>(tz: string, fn: () => T): T {
  __setTimeZone(tz);
  try {
    return fn();
  } finally {
    __setTimeZone(DEFAULT_TZ);
  }
}

/** Moves the device to `tz` until `resetTimeZone` (for async tests). */
export function setTimeZone(tz: string): void {
  __setTimeZone(tz);
}

export function resetTimeZone(): void {
  __setTimeZone(DEFAULT_TZ);
}
