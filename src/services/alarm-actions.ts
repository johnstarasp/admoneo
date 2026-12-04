import * as AlarmKit from '@modules/alarm-kit';
import type { AlarmAction } from '@modules/alarm-kit';
import Storage from 'expo-sqlite/kv-store';

import { noteAlarmStops } from './alarm-open';
import { analytics } from './analytics';
import type { ReminderService } from './reminder-service';
import { telemetry } from './telemetry';

/**
 * Actions taken from the native queue but not yet known to be applied. The native drain is
 * destructive, so an action stays here until its effect has committed and is retried by the next
 * drain otherwise (a lost snooze would let the next sync cancel the alarm's native re-ring).
 * Exactly-once is the service's: a snooze or done records its action key in the same transaction,
 * so a retry of one that did commit (crash before it was removed here) is a duplicate no-op.
 */
const PENDING_KEY = 'alarm.pendingActions.v1';
const MAX_PENDING = 50;

const actionKeyOf = (a: AlarmAction) => `alarm:${a.key}`;

function readPending(): AlarmAction[] {
  try {
    const parsed: unknown = JSON.parse(Storage.getItemSync(PENDING_KEY) ?? '[]');
    return Array.isArray(parsed) ? parsed.map(AlarmKit.toAlarmAction).filter((a): a is AlarmAction => a !== null) : [];
  } catch {
    return [];
  }
}

function writePending(actions: AlarmAction[]): void {
  Storage.setItemSync(PENDING_KEY, JSON.stringify(actions.slice(-MAX_PENDING)));
}

/** Returns whether the action counts as applied now (false: a snooze/done already applied). */
async function apply(a: AlarmAction, service: ReminderService): Promise<boolean> {
  // stop: no data change — the occurrence stays pending/overdue (spec); "Both" leaves a notification.
  if (a.action === 'stop') return true;
  if (a.action === 'done') {
    // Android alarm screen / notification Done: native already silenced it; this settles the data
    // (and dismisses any banner for the occurrence) exactly once per action key.
    const outcome = await service.markDone(a.occurrenceId, { actionKey: actionKeyOf(a) });
    if (outcome === 'duplicate') return false;
    if (outcome === 'done') analytics.event('reminder_done', { source: 'alarm' });
    return true;
  }
  // From the tap time: native already re-rings at `at + N`, so a late drain must not add a ring.
  const outcome = await service.snooze(a.occurrenceId, { at: a.at, actionKey: actionKeyOf(a) });
  if (outcome === 'duplicate') return false;
  if (outcome === 'snoozed') analytics.event('reminder_snoozed', { source: 'alarm' });
  return true;
}

async function drainOnce(service: ReminderService): Promise<number> {
  let drained: AlarmAction[] = [];
  try {
    drained = await AlarmKit.drainActions();
  } catch (e) {
    telemetry.captureException(e, { op: 'alarm.drain' });
  }
  // A Stop tapped moments ago means the user is opening the app from that alarm (see alarm-open).
  noteAlarmStops(drained);
  const pending = readPending();
  const known = new Set(pending.map((a) => a.key));
  const queue = [...pending, ...drained.filter((a) => !known.has(a.key))];
  if (queue.length === 0) return 0;
  writePending(queue);

  let applied = 0;
  for (const a of queue) {
    try {
      if (await apply(a, service)) applied++;
      // Removed only once its effect has committed (or it was already applied).
      writePending(readPending().filter((p) => p.key !== a.key));
    } catch (e) {
      telemetry.captureException(e, { op: 'alarm.action' }); // stays pending; the next drain retries it
    }
  }
  return applied;
}

let tail: Promise<unknown> = Promise.resolve();

/**
 * Applies the native alarm actions (Snooze/Stop, and Done on Android, tapped on an alarm, possibly while the app was
 * killed) exactly once. Runs one drain at a time; every path (start, foreground, live event) goes
 * through here. Never throws. Returns how many actions were applied.
 */
export function drainAlarmActions(service: ReminderService): Promise<number> {
  const run = tail.then(() => drainOnce(service));
  tail = run.catch(() => undefined);
  return run;
}

/** Live native action events (app running) trigger a drain rather than applying the event payload. */
export function registerAlarmActions(service: ReminderService): () => void {
  const subscription = AlarmKit.addActionListener(() => void drainAlarmActions(service));
  return () => subscription.remove();
}
