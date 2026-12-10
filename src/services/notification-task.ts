import i18next from 'i18next';
import * as Notifications from 'expo-notifications';
import { openDatabaseAsync } from 'expo-sqlite';
import * as TaskManager from 'expo-task-manager';

import { getSettings } from '@/data/settings';
import { DB_NAME, migrate } from '@/data/db/migrations';
import { OccurrenceRepository } from '@/data/occurrence-repository';
import { ReminderRepository } from '@/data/reminder-repository';
import { initI18n } from '@/i18n';

import { applyResponseOnce, queueResponse, toResponseLike, type ResponseLike } from './notification-responses';
import { ACTION_DONE, ACTION_SNOOZE, createNotificationScheduler } from './notification-scheduler';
import { ReminderService } from './reminder-service';
import { getAppService } from './service-registry';
import { telemetry } from './telemetry';
import { writeWidgetsOnce } from './widgets/widget-runtime';

export const NOTIFICATION_TASK = 'reminder-notification-actions';

const Result = Notifications.BackgroundNotificationTaskResult;

let headless: Promise<ReminderService> | null = null;

/** Non-React path: opens the database and builds the service when no app is mounted (killed app). */
async function openHeadlessService(): Promise<ReminderService> {
  // Category button titles are (re)registered by the scheduler and must be localized.
  if (!i18next.isInitialized) initI18n(getSettings().language);
  const db = await openDatabaseAsync(DB_NAME);
  await migrate(db);
  return new ReminderService({
    db,
    reminders: new ReminderRepository(db),
    occurrences: new OccurrenceRepository(db),
    scheduler: createNotificationScheduler(),
    clock: Date.now,
  });
}

function serviceForTask(): Promise<ReminderService> {
  const app = getAppService();
  if (app) return Promise.resolve(app);
  headless ??= openHeadlessService().catch((e: unknown) => {
    headless = null;
    throw e;
  });
  return headless;
}

export function resetHeadlessServiceForTests(): void {
  headless = null;
}

/**
 * A Done/Snooze action response; everything else (default taps, received pushes) is left to the app.
 * `data` is the raw native bundle (data as `content.dataString`), normalized like the listener path.
 */
function asActionResponse(data: unknown): ResponseLike | null {
  const r = toResponseLike(data);
  if (r?.actionIdentifier !== ACTION_DONE && r?.actionIdentifier !== ACTION_SNOOZE) return null;
  return r;
}

/**
 * Applies a Done/Snooze tap delivered to the background task, exactly once across this path and
 * the foreground listener (shared claim keys).
 */
export async function handleBackgroundNotification(
  data: unknown,
): Promise<Notifications.BackgroundNotificationTaskResult> {
  const tappedAt = Date.now();
  const response = asActionResponse(data);
  if (response === null) return Result.NoData;
  try {
    const appRunning = getAppService() !== null;
    const service = await serviceForTask();
    const outcome = await applyResponseOnce(response, service);
    if (outcome === 'duplicate') return Result.NoData;
    // With the app closed nothing else redraws the home screen widgets (a running app's widget runtime does).
    if (!appRunning) await writeWidgetsOnce({ service });
    return Result.NewData;
  } catch (e) {
    // The claim was released; persist it so the next launch applies it even if the OS dropped it.
    queueResponse(response, tappedAt);
    telemetry.captureException(e, { op: 'notification.backgroundResponse' });
    return Result.Failed;
  }
}

/**
 * Android only: there, action taps with `opensAppToForeground: false` reach a registered task even
 * when the app is killed. iOS never delivers action taps to a task, so nothing is registered there.
 */
export function setUpNotificationTask(os: string): void {
  if (os !== 'android') return;
  TaskManager.defineTask<unknown>(NOTIFICATION_TASK, ({ data }) => handleBackgroundNotification(data));
  Notifications.registerTaskAsync(NOTIFICATION_TASK).catch((e: unknown) =>
    telemetry.captureException(e, { op: 'notification.registerTask' }),
  );
}
