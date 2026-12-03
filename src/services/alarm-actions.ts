import * as AlarmKit from '@modules/alarm-kit';
import type { AlarmAction } from '@modules/alarm-kit';
import Storage from 'expo-sqlite/kv-store';

import { analytics } from './analytics';
import { claimKey, releaseKey } from './notification-responses';
import type { ReminderService } from './reminder-service';
import { telemetry } from './telemetry';

/**
 * Actions taken from the native queue but not applied yet. The native drain is destructive, so a
 * failed (or interrupted) action is kept here and retried by the next drain instead of being lost —
 * a lost snooze would let the next sync cancel the alarm's native re-ring.
 */
const PENDING_KEY = 'alarm.pendingActions.v1';
const MAX_PENDING = 50;

/** Claim keys share the notification-response store; the prefix keeps the namespaces apart. */
const claimKeyOf = (a: AlarmAction) => `alarm:${a.key}`;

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

async function apply(a: AlarmAction, service: ReminderService): Promise<void> {
  // stop: no data change — the occurrence stays pending/overdue (spec); "Both" leaves a notification.
  if (a.action !== 'snooze') return;
  // From the tap time: native already re-rings at `at + N`, so a late drain must not add a ring.
  await service.snooze(a.occurrenceId, { at: a.at });
  analytics.event('reminder_snoozed', { source: 'alarm' });
}

async function drainOnce(service: ReminderService): Promise<number> {
  let drained: AlarmAction[] = [];
  try {
    drained = await AlarmKit.drainActions();
  } catch (e) {
    telemetry.captureException(e, { op: 'alarm.drain' });
  }
  const pending = readPending();
  const known = new Set(pending.map((a) => a.key));
  const queue = [...pending, ...drained.filter((a) => !known.has(a.key))];
  if (queue.length === 0) return 0;
  writePending(queue);

  let applied = 0;
  for (const a of queue) {
    const done = () => writePending(readPending().filter((p) => p.key !== a.key));
    if (!claimKey(claimKeyOf(a))) {
      done(); // already applied by an earlier drain
      continue;
    }
    try {
      await apply(a, service);
      done();
      applied++;
    } catch (e) {
      releaseKey(claimKeyOf(a)); // stays pending; the next drain retries it
      telemetry.captureException(e, { op: 'alarm.action' });
    }
  }
  return applied;
}

let tail: Promise<unknown> = Promise.resolve();

/**
 * Applies the native alarm actions (Snooze/Stop tapped on an alarm, possibly while the app was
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
