import { shouldShowSignInNudge, SIGN_IN_NUDGE_INTERVAL_MS } from '../sign-in-nudge';

const NOW = new Date(2026, 11, 4, 12, 0).getTime();
const DAY = 86_400_000;

const base = { signedIn: false, remindersCreated: 3, dismissCount: 0, lastDismissedAt: null, now: NOW };

describe('shouldShowSignInNudge', () => {
  it('waits a week between showings', () => {
    expect(SIGN_IN_NUDGE_INTERVAL_MS).toBe(7 * DAY);
  });

  it.each([
    ['2 reminders created', { remindersCreated: 2 }, false],
    ['3 reminders created', { remindersCreated: 3 }, true],
    ['many reminders created', { remindersCreated: 40 }, true],
    ['dismissed 6 days ago', { dismissCount: 1, lastDismissedAt: NOW - 6 * DAY }, false],
    ['dismissed just under 7 days ago', { dismissCount: 1, lastDismissedAt: NOW - 7 * DAY + 1 }, false],
    ['dismissed 7 days ago', { dismissCount: 1, lastDismissedAt: NOW - 7 * DAY }, true],
    ['dismissed twice, 7 days ago', { dismissCount: 2, lastDismissedAt: NOW - 7 * DAY }, true],
    ['dismissed 3 times', { dismissCount: 3, lastDismissedAt: NOW - 30 * DAY }, false],
    ['dismissed more than 3 times', { dismissCount: 5, lastDismissedAt: null }, false],
    ['signed in', { signedIn: true }, false],
  ] as const)('%s → %s', (_label, patch, expected) => {
    expect(shouldShowSignInNudge({ ...base, ...patch })).toBe(expected);
  });
});
