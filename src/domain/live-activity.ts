import { buildHome, type HomeItem } from './home';
import { COUNTDOWN_AUTO_WINDOW_MS, COUNTDOWN_MAX_DISMISSED } from './widget-constants';

/** Who started the Lock Screen countdown: the reminder's own action, or the automatic rule. */
export type CountdownOrigin = 'manual' | 'auto';

/** The occurrence a countdown counts down to. */
export type CountdownTarget = { reminderId: string; occurrenceId: string; title: string; fireAt: number };

/** The countdown on the Lock Screen now (one at a time). */
export type RunningCountdown = CountdownTarget & { activityId: string; origin: CountdownOrigin };

/**
 * What made the app look again: `leave` (it is going inactive / to the background: the only moment an automatic
 * countdown may start), `change` (reminders changed), `resume` (launch or back to the foreground).
 */
export type CountdownTrigger = 'leave' | 'change' | 'resume';

/** What to do: end the running one, retitle it, and/or start an automatic one (after ending the old one). */
export type CountdownDecision = { end: boolean; retitle: string | null; start: CountdownTarget | null };

/** `occurrenceId@fireAt`: one countdown moment. A snooze moves fireAt, so it is a new moment. */
export const countdownKey = (t: Pick<CountdownTarget, 'occurrenceId' | 'fireAt'>): string =>
  `${t.occurrenceId}@${t.fireAt}`;

/** The time in a countdown key (after its last `@`; occurrence ids contain `@` too). NaN when malformed. */
const keyTime = (key: string): number => Number(key.slice(key.lastIndexOf('@') + 1));

/**
 * The dismissed moments still worth remembering: those not yet past (a past one can never start again), the newest
 * COUNTDOWN_MAX_DISMISSED, each once.
 */
export const pruneDismissed = (keys: readonly string[], now: number): string[] => {
  const ahead = keys.filter((k, i) => keyTime(k) > now && keys.indexOf(k) === i);
  return ahead.slice(-COUNTDOWN_MAX_DISMISSED);
};

/** `keys` with `key` remembered as dismissed (stopped in the app or swiped away). */
export const withDismissed = (keys: readonly string[], key: string, now: number): string[] =>
  pruneDismissed([...keys.filter((k) => k !== key), key], now);

/** `keys` without `key`: started again by hand, so its dismissal no longer holds. */
export const withoutDismissed = (keys: readonly string[], key: string, now: number): string[] =>
  pruneDismissed(keys.filter((k) => k !== key), now);

/** Whether a running countdown's time has come: it is ended then (0:00 is never left showing while the app runs). */
export const countdownOver = (current: Pick<CountdownTarget, 'fireAt'>, now: number): boolean =>
  now >= current.fireAt;

const toTarget = ({ reminder, occurrence }: HomeItem): CountdownTarget => ({
  reminderId: reminder.id,
  occurrenceId: occurrence.id,
  title: reminder.title,
  fireAt: occurrence.fireAt,
});

const isOpen = ({ reminder, occurrence }: HomeItem) =>
  reminder.deletedAt === null &&
  reminder.status === 'active' &&
  occurrence.deletedAt === null &&
  occurrence.status === 'pending' &&
  occurrence.reminderId === reminder.id;

/** The reminder's next pending occurrence still ahead: what its "Countdown on Lock Screen" counts down to. */
export const manualCountdownTarget = (
  items: readonly HomeItem[],
  reminderId: string,
  now: number,
): CountdownTarget | null => {
  const ahead = items
    .filter((i) => i.reminder.id === reminderId && isOpen(i) && i.occurrence.fireAt > now)
    .sort((a, b) => a.occurrence.fireAt - b.occurrence.fireAt);
  return ahead.length > 0 ? toTarget(ahead[0]) : null;
};

/**
 * Home's Next up when it is due within the automatic window, unless that very moment's countdown was dismissed by
 * the user (`dismissed`: stopped in the app or swiped away): a dismissed countdown is not brought back. A snooze or
 * the next occurrence of a repeat is a new moment, so it still starts.
 */
export const autoCountdownTarget = (
  items: readonly HomeItem[],
  now: number,
  dismissed: readonly string[],
): CountdownTarget | null => {
  const { nextUp } = buildHome([...items], now);
  if (!nextUp || nextUp.occurrence.fireAt - now > COUNTDOWN_AUTO_WINDOW_MS) return null;
  const target = toTarget(nextUp);
  return dismissed.includes(countdownKey(target)) ? null : target;
};

export type CountdownInput = {
  current: RunningCountdown | null;
  items: readonly HomeItem[];
  now: number;
  autoEnabled: boolean;
  trigger: CountdownTrigger;
  /** Countdown keys the user dismissed (see autoCountdownTarget). */
  dismissed: readonly string[];
};

const KEEP: CountdownDecision = { end: false, retitle: null, start: null };

/**
 * The Lock Screen countdown rules (spec §3):
 * - the running one ends when its occurrence is no longer pending (done, skipped, deleted, stopped), its time moved
 *   (snoozed), its time has come (0:00), or it is automatic and the setting went off;
 * - a snoozed one restarts for its new time when the automatic rule applies;
 * - on `leave` with the setting on, Next up within the window starts automatically; it replaces a running automatic
 *   countdown for another occurrence, never a manual one;
 * - a renamed reminder's countdown is retitled in place.
 */
export const decideCountdown = ({
  current,
  items,
  now,
  autoEnabled,
  trigger,
  dismissed,
}: CountdownInput): CountdownDecision => {
  const auto = autoEnabled ? autoCountdownTarget(items, now, dismissed) : null;
  if (current) {
    const found = items.find((i) => i.occurrence.id === current.occurrenceId && isOpen(i));
    const over =
      !found ||
      found.occurrence.fireAt !== current.fireAt ||
      countdownOver(current, now) ||
      (current.origin === 'auto' && !autoEnabled);
    if (over) {
      // A snooze moves the same occurrence: follow it when the automatic rule picks it.
      const follow = auto !== null && auto.reminderId === current.reminderId;
      return { end: true, retitle: null, start: follow || trigger === 'leave' ? auto : null };
    }
    if (trigger === 'leave' && current.origin === 'auto' && auto && countdownKey(auto) !== countdownKey(current)) {
      return { end: true, retitle: null, start: auto };
    }
    const title = found.reminder.title;
    return title !== current.title ? { ...KEEP, retitle: title } : KEEP;
  }
  return trigger === 'leave' && auto ? { ...KEEP, start: auto } : KEEP;
};
