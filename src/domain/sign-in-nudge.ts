/** How long a dismissed sign-in card stays away before it may show again. */
export const SIGN_IN_NUDGE_INTERVAL_MS = 7 * 86_400_000;
/** Reminders created before the card first shows (spec §7.3: after the 3rd). */
const MIN_REMINDERS_CREATED = 3;
/** The first showing plus two reappearances; after that, only Settings offers sign-in. */
const MAX_DISMISSALS = 3;

export type SignInNudgeInput = {
  signedIn: boolean;
  /** Reminders ever created on this device, deleted ones included. */
  remindersCreated: number;
  dismissCount: number;
  lastDismissedAt: number | null;
  now: number;
};

/** Whether Home shows the "back up your reminders" card (spec §7.3). */
export function shouldShowSignInNudge({
  signedIn,
  remindersCreated,
  dismissCount,
  lastDismissedAt,
  now,
}: SignInNudgeInput): boolean {
  if (signedIn || remindersCreated < MIN_REMINDERS_CREATED || dismissCount >= MAX_DISMISSALS) return false;
  return lastDismissedAt === null || now - lastDismissedAt >= SIGN_IN_NUDGE_INTERVAL_MS;
}
