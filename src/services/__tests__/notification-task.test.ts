import { loggedEvents } from '@test/support/analytics-guard';
import { createNodeDb } from '@test/support/node-db';

import * as Notifications from 'expo-notifications';
import Storage from 'expo-sqlite/kv-store';
import * as TaskManager from 'expo-task-manager';

import { logEvent } from '@react-native-firebase/analytics';

import { migrate } from '@/data/db/migrations';
import { updateSettings } from '@/data/settings';
import type { Db } from '@/data/db/types';
import { OccurrenceRepository } from '@/data/occurrence-repository';
import { ReminderRepository } from '@/data/reminder-repository';
import { occurrenceId } from '@/domain/ids';

import { registerNotificationResponses } from '../notification-responses';
import {
  handleBackgroundNotification,
  NOTIFICATION_TASK,
  resetHeadlessServiceForTests,
  setUpNotificationTask,
} from '../notification-task';
import { ReminderService } from '../reminder-service';
import { setAppService } from '../service-registry';

let mockSeq = 0;
let mockDb: Db;
jest.mock('expo-crypto', () => ({ randomUUID: () => `uuid-${++mockSeq}` }));
jest.mock('expo-task-manager', () => ({ defineTask: jest.fn() }));
jest.mock('expo-sqlite', () => ({ openDatabaseAsync: jest.fn(async () => mockDb) }));
jest.mock('expo-notifications', () => ({
  DEFAULT_ACTION_IDENTIFIER: 'expo.modules.notifications.actions.DEFAULT',
  BackgroundNotificationTaskResult: { NewData: 0, NoData: 1, Failed: 2 },
  registerTaskAsync: jest.fn().mockResolvedValue(null),
  addNotificationResponseReceivedListener: jest.fn(),
  getLastNotificationResponse: jest.fn(),
}));
const mockApply = jest.fn().mockResolvedValue(undefined);
const mockWriteWidgets = jest.fn().mockResolvedValue(undefined);
jest.mock('../widgets/widget-runtime', () => ({
  writeWidgetsOnce: (...args: unknown[]) => mockWriteWidgets(...args),
}));
jest.mock('../notification-scheduler', () => ({
  ...jest.requireActual<object>('../notification-scheduler'),
  createNotificationScheduler: () => ({
    isAlarmSupported: () => false,
    presentedOccurrenceIds: async () => [],
    apply: mockApply,
  }),
}));

const N = jest.mocked(Notifications);
const DUE = new Date(2026, 11, 3, 9, 0).getTime();
const NOW = DUE + 60_000;

const response = (action: string, occId: string) => ({
  actionIdentifier: action,
  notification: { date: DUE, request: { identifier: occId, content: { data: { occurrenceId: occId } } } },
});

let reminderId: string;
let occId: string;

beforeEach(async () => {
  jest.clearAllMocks();
  jest.useFakeTimers({ now: NOW, doNotFake: ['setImmediate', 'nextTick', 'queueMicrotask'] });
  (Storage as unknown as { clear(): void }).clear();
  setAppService(null);
  resetHeadlessServiceForTests();
  N.getLastNotificationResponse.mockReturnValue(null);
  N.addNotificationResponseReceivedListener.mockReturnValue({ remove: jest.fn() });
  mockDb = createNodeDb();
  await migrate(mockDb);
  const seed = new ReminderService({
    db: mockDb,
    reminders: new ReminderRepository(mockDb),
    occurrences: new OccurrenceRepository(mockDb),
    scheduler: { isAlarmSupported: () => false, presentedOccurrenceIds: async () => [], apply: async () => undefined },
    clock: () => DUE - 3_600_000,
  });
  const res = await seed.create({
    title: 'Pills',
    note: null,
    alertMode: 'notification',
    schedule: { type: 'once', dueAt: DUE },
    snoozeMinutes: 10,
  });
  if (!res.ok) throw new Error(res.error);
  reminderId = res.value.id;
  occId = occurrenceId(reminderId, DUE);
});

afterEach(() => jest.useRealTimers());

const stored = () => new OccurrenceRepository(mockDb).get(occId);

describe('setUpNotificationTask', () => {
  it('Android: defines the task and registers it for notification responses', () => {
    setUpNotificationTask('android');
    expect(TaskManager.defineTask).toHaveBeenCalledWith(NOTIFICATION_TASK, expect.any(Function));
    expect(N.registerTaskAsync).toHaveBeenCalledWith(NOTIFICATION_TASK);
  });

  it('iOS: does nothing (action taps never reach a background task there)', () => {
    setUpNotificationTask('ios');
    expect(TaskManager.defineTask).not.toHaveBeenCalled();
    expect(N.registerTaskAsync).not.toHaveBeenCalled();
  });
});

describe('handleBackgroundNotification (killed app, Android)', () => {
  // What expo-notifications' Android TaskService actually hands the task: the raw native bundle, in
  // which a local notification's data is a JSON string (`content.dataString`), not `content.data`.
  const nativeResponse = (action: string, id: string) => ({
    actionIdentifier: action,
    notification: {
      date: DUE,
      request: {
        identifier: id,
        trigger: { type: 'date', channelId: 'reminders', value: DUE, repeats: false },
        content: {
          title: 'Pills',
          body: null,
          categoryIdentifier: 'reminder',
          dataString: JSON.stringify({ occurrenceId: id, reminderId, fireAt: DUE }),
        },
      },
    },
  });

  it('Done in the raw native task payload (data as dataString) completes the occurrence once', async () => {
    expect(await handleBackgroundNotification(nativeResponse('done', occId))).toBe(0);
    expect(await stored()).toMatchObject({ status: 'done', completedAt: NOW });
    expect(mockApply.mock.calls[0][1]).toEqual(new Set([occId])); // its banner is dismissed
    expect(await handleBackgroundNotification(nativeResponse('done', occId))).toBe(1);
    expect(loggedEvents()).toEqual([['reminder_done', { source: 'notification' }]]);
  });

  it('Snooze in the raw native task payload snoozes in the background', async () => {
    expect(await handleBackgroundNotification(nativeResponse('snooze', occId))).toBe(0);
    expect(await stored()).toMatchObject({ status: 'pending', snoozeCount: 1, fireAt: NOW + 10 * 60_000 });
  });

  it('the launch response after a native-payload task run is not re-applied', async () => {
    await handleBackgroundNotification(nativeResponse('done', occId));
    const app = new ReminderService({
      db: mockDb,
      reminders: new ReminderRepository(mockDb),
      occurrences: new OccurrenceRepository(mockDb),
      scheduler: { isAlarmSupported: () => false, presentedOccurrenceIds: async () => [], apply: async () => undefined },
      clock: Date.now,
    });
    const markDone = jest.spyOn(app, 'markDone');
    // The app's listener sees the mapped response (data parsed) for the same tap.
    N.getLastNotificationResponse.mockReturnValue(response('done', occId) as unknown as Notifications.NotificationResponse);
    registerNotificationResponses(app, jest.fn())();
    await new Promise((res) => setImmediate(res));
    expect(markDone).not.toHaveBeenCalled();
  });

  describe('launch queue', () => {
    const QUEUE = 'notifications.queuedResponses.v1';
    const flush = async () => {
      for (let i = 0; i < 10; i++) await new Promise((res) => setImmediate(res));
    };
    const appService = () =>
      new ReminderService({
        db: mockDb,
        reminders: new ReminderRepository(mockDb),
        occurrences: new OccurrenceRepository(mockDb),
        scheduler: { isAlarmSupported: () => false, presentedOccurrenceIds: async () => [], apply: async () => undefined },
        clock: Date.now,
      });
    const launch = async (app: ReminderService) => {
      registerNotificationResponses(app, jest.fn())();
      await flush();
    };
    const queued = (): unknown[] => JSON.parse(Storage.getItemSync(QUEUE) ?? '[]') as unknown[];
    const failTaskOnce = async (action: string) => {
      const spy = jest.spyOn(mockDb, 'withTransactionAsync').mockRejectedValueOnce(new Error('busy'));
      expect(await handleBackgroundNotification(nativeResponse(action, occId))).toBe(2);
      spy.mockRestore();
    };

    it('a queued Snooze and the launch response for the same tap snooze once, re-ringing from the tap', async () => {
      await failTaskOnce('snooze');
      jest.setSystemTime(NOW + 5 * 60_000); // the app is opened 5 min after the tap
      N.getLastNotificationResponse.mockReturnValue(response('snooze', occId) as unknown as Notifications.NotificationResponse);
      await launch(appService());
      expect(await stored()).toMatchObject({ snoozeCount: 1 });
      N.getLastNotificationResponse.mockReturnValue(null);
      Storage.setItemSync('notifications.processedResponses.v1', '[]'); // even with the claim gone,
      await launch(appService()); // the queue entry was removed, so nothing replays
      expect(await stored()).toMatchObject({ snoozeCount: 1 });
      expect(queued()).toEqual([]);
    });

    it('a queued Snooze replayed late re-rings from the original tap, not from launch', async () => {
      await failTaskOnce('snooze');
      jest.setSystemTime(NOW + 5 * 60_000);
      await launch(appService());
      expect(await stored()).toMatchObject({ snoozeCount: 1, fireAt: NOW + 10 * 60_000 });
    });

    it('the stored queue holds ids only, never the notification text', async () => {
      await failTaskOnce('done');
      const raw = Storage.getItemSync(QUEUE) ?? '';
      expect(raw).toContain(occId);
      expect(raw).not.toContain('Pills');
    });

    it('tolerates a corrupt or non-array queue', async () => {
      const app = appService();
      const markDone = jest.spyOn(app, 'markDone');
      for (const bad of ['not json', '{"a":1}', '[1,null,{"response":{}}]']) {
        Storage.setItemSync(QUEUE, bad);
        await launch(app);
      }
      expect(markDone).not.toHaveBeenCalled();
      expect((await stored())?.status).toBe('pending');
    });

    it('a queued entry that keeps failing is retried on each launch, then dropped after 3 attempts', async () => {
      await failTaskOnce('done');
      const app = appService();
      const markDone = jest.spyOn(app, 'markDone').mockRejectedValue(new Error('busy'));
      await launch(app);
      expect(queued()).toHaveLength(1);
      await launch(app);
      await launch(app);
      expect(markDone).toHaveBeenCalledTimes(3);
      expect(queued()).toEqual([]);
      await launch(app);
      expect(markDone).toHaveBeenCalledTimes(3);
    });

    it('drops an entry older than 24 h without applying it', async () => {
      await failTaskOnce('done');
      jest.setSystemTime(NOW + 25 * 3_600_000);
      const app = appService();
      const markDone = jest.spyOn(app, 'markDone');
      await launch(app);
      expect(markDone).not.toHaveBeenCalled();
      expect(queued()).toEqual([]);
    });
  });

  it('a task failure queues the response, and the next launch applies it exactly once', async () => {
    const spy = jest.spyOn(mockDb, 'withTransactionAsync').mockRejectedValue(new Error('busy'));
    expect(await handleBackgroundNotification(nativeResponse('done', occId))).toBe(2);
    spy.mockRestore();
    expect((await stored())?.status).not.toBe('done');
    const app = new ReminderService({
      db: mockDb,
      reminders: new ReminderRepository(mockDb),
      occurrences: new OccurrenceRepository(mockDb),
      scheduler: { isAlarmSupported: () => false, presentedOccurrenceIds: async () => [], apply: async () => undefined },
      clock: Date.now,
    });
    const markDone = jest.spyOn(app, 'markDone');
    registerNotificationResponses(app, jest.fn())(); // the process died: no last response
    await new Promise((res) => setImmediate(res));
    expect((await stored())?.status).toBe('done');
    registerNotificationResponses(app, jest.fn())(); // a later launch
    await new Promise((res) => setImmediate(res));
    expect(markDone).toHaveBeenCalledTimes(1);
  });

  it('Done opens the database itself and completes the occurrence once', async () => {
    expect(await handleBackgroundNotification(response('done', occId))).toBe(0);
    expect(await stored()).toMatchObject({ status: 'done', completedAt: NOW });
    expect(await handleBackgroundNotification(response('done', occId))).toBe(1); // duplicate delivery
    expect(mockApply).toHaveBeenCalledTimes(1);
    expect(loggedEvents()).toEqual([['reminder_done', { source: 'notification' }]]);
  });

  it('sends the analytics event from the headless task only with consent', async () => {
    updateSettings({ diagnosticsConsent: 'unknown' });
    await handleBackgroundNotification(response('snooze', occId));
    expect(logEvent).not.toHaveBeenCalled();
    updateSettings({ diagnosticsConsent: 'granted' });
    await handleBackgroundNotification(response('done', occId));
    expect(logEvent).toHaveBeenCalledTimes(1);
    expect(logEvent).toHaveBeenCalledWith(expect.anything(), 'reminder_done', { source: 'notification' });
    updateSettings({ diagnosticsConsent: 'unknown' });
  });

  it('redraws the home screen widgets once after an applied action, never for a duplicate', async () => {
    await handleBackgroundNotification(response('snooze', occId));
    await handleBackgroundNotification(response('snooze', occId));
    expect(mockWriteWidgets).toHaveBeenCalledTimes(1);
    expect(mockWriteWidgets).toHaveBeenCalledWith({ service: expect.any(ReminderService) });
  });

  it('leaves the widgets to the running app’s widget runtime', async () => {
    const app = new ReminderService({
      db: mockDb,
      reminders: new ReminderRepository(mockDb),
      occurrences: new OccurrenceRepository(mockDb),
      scheduler: { isAlarmSupported: () => false, presentedOccurrenceIds: async () => [], apply: async () => undefined },
      clock: () => NOW,
    });
    setAppService(app);
    await handleBackgroundNotification(response('done', occId));
    expect(await stored()).toMatchObject({ status: 'done' });
    expect(mockWriteWidgets).not.toHaveBeenCalled();
  });

  it('Snooze is applied once and re-plans the re-ring', async () => {
    await handleBackgroundNotification(response('snooze', occId));
    await handleBackgroundNotification(response('snooze', occId));
    expect(await stored()).toMatchObject({ status: 'pending', snoozeCount: 1, fireAt: NOW + 10 * 60_000 });
    expect(mockApply.mock.calls[0][0].map((a: { fireAt: number }) => a.fireAt)).toEqual([NOW + 10 * 60_000]);
  });

  it('ignores default taps and non-response payloads (left to the foreground path)', async () => {
    expect(await handleBackgroundNotification(response(Notifications.DEFAULT_ACTION_IDENTIFIER, occId))).toBe(1);
    expect(await handleBackgroundNotification({ notification: null, data: {} })).toBe(1);
    expect(await handleBackgroundNotification(undefined)).toBe(1);
    expect(await stored()).toMatchObject({ status: 'pending', snoozeCount: 0 });
  });

  it('de-dups against the foreground path: launch response after the task is not re-applied', async () => {
    const r = response('snooze', occId);
    await handleBackgroundNotification(r);
    const app = new ReminderService({
      db: mockDb,
      reminders: new ReminderRepository(mockDb),
      occurrences: new OccurrenceRepository(mockDb),
      scheduler: { isAlarmSupported: () => false, presentedOccurrenceIds: async () => [], apply: async () => undefined },
      clock: Date.now,
    });
    const snooze = jest.spyOn(app, 'snooze');
    N.getLastNotificationResponse.mockReturnValue(r as unknown as Notifications.NotificationResponse);
    registerNotificationResponses(app, jest.fn())();
    await new Promise((res) => setImmediate(res));
    expect(snooze).not.toHaveBeenCalled();
    expect((await stored())?.snoozeCount).toBe(1);
  });

  it('de-dups against the foreground path: the task after the listener is a no-op', async () => {
    const r = response('done', occId);
    const app = new ReminderService({
      db: mockDb,
      reminders: new ReminderRepository(mockDb),
      occurrences: new OccurrenceRepository(mockDb),
      scheduler: { isAlarmSupported: () => false, presentedOccurrenceIds: async () => [], apply: async () => undefined },
      clock: Date.now,
    });
    setAppService(app);
    const markDone = jest.spyOn(app, 'markDone');
    registerNotificationResponses(app, jest.fn());
    N.addNotificationResponseReceivedListener.mock.calls[0][0](r as unknown as Notifications.NotificationResponse);
    await new Promise((res) => setImmediate(res));
    expect(await handleBackgroundNotification(r)).toBe(1);
    expect(markDone).toHaveBeenCalledTimes(1);
  });

  it('uses the running app service when there is one (no second connection)', async () => {
    const { openDatabaseAsync } = jest.requireMock<{ openDatabaseAsync: jest.Mock }>('expo-sqlite');
    const app = new ReminderService({
      db: mockDb,
      reminders: new ReminderRepository(mockDb),
      occurrences: new OccurrenceRepository(mockDb),
      scheduler: { isAlarmSupported: () => false, presentedOccurrenceIds: async () => [], apply: async () => undefined },
      clock: Date.now,
    });
    setAppService(app);
    await handleBackgroundNotification(response('done', occId));
    expect(openDatabaseAsync).not.toHaveBeenCalled();
    expect((await stored())?.status).toBe('done');
  });

  it('a failure releases the claim so a later path retries, and reports Failed', async () => {
    const { openDatabaseAsync } = jest.requireMock<{ openDatabaseAsync: jest.Mock }>('expo-sqlite');
    const spy = jest.spyOn(mockDb, 'withTransactionAsync').mockRejectedValueOnce(new Error('busy'));
    expect(await handleBackgroundNotification(response('done', occId))).toBe(2);
    spy.mockRestore();
    expect(await handleBackgroundNotification(response('done', occId))).toBe(0);
    expect((await stored())?.status).toBe('done');
    expect(openDatabaseAsync).toHaveBeenCalledTimes(1);
  });
});
