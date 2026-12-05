import * as AlarmKit from '@modules/alarm-kit';
import { Platform } from 'react-native';

import { DEFAULT_SETTINGS, updateSettings } from '@/data/settings';
import type { PlannedAlert } from '@/domain/alert-plan';
import { initI18n } from '@/i18n';
import el from '@/i18n/locales/el.json';
import en from '@/i18n/locales/en.json';
import { getColors } from '@/theme';

import { createAlarmScheduler } from '../alarm-scheduler';
import { telemetry } from '../telemetry';

jest.mock('@modules/alarm-kit', () => ({
  sync: jest.fn(() => Promise.resolve()),
  stop: jest.fn(() => Promise.resolve()),
  scheduledOccurrenceIds: jest.fn(() => Promise.resolve([])),
}));
jest.mock('../telemetry', () => ({ telemetry: { captureException: jest.fn() } }));

const K = jest.mocked(AlarmKit);

const alert = (id: string, fireAt: number, over: Partial<PlannedAlert> = {}): PlannedAlert => ({
  id,
  reminderId: 'r1',
  occurrenceScheduledAt: fireAt,
  fireAt,
  title: 'Pills',
  body: 'with water',
  mode: 'alarm',
  snoozeMinutes: 15,
  snoozeCount: 0,
  ...over,
});

beforeEach(() => {
  jest.clearAllMocks();
  initI18n('en');
});

describe('createAlarmScheduler', () => {
  it('syncs every alarm alert with localized labels and its snooze length', async () => {
    await createAlarmScheduler().apply([alert('r1@1', 1000), alert('r2@2', 2000, { reminderId: 'r2', mode: 'both', snoozeMinutes: 5 })]);
    const labels = { stop: en.alarm.stop, snooze: en.alarm.snooze, bothDone: en.notification.done, bothSnooze: en.notification.snooze };
    expect(K.sync).toHaveBeenCalledWith([
      { occurrenceId: 'r1@1', reminderId: 'r1', fireAt: 1000, title: 'Pills', mode: 'alarm', snoozeMinutes: 15, labels },
      { occurrenceId: 'r2@2', reminderId: 'r2', fireAt: 2000, title: 'Pills', mode: 'both', snoozeMinutes: 5, labels },
    ]);
  });

  it('uses the current language (Greek)', async () => {
    initI18n('el');
    await createAlarmScheduler().apply([alert('r1@1', 1000)]);
    expect(K.sync.mock.calls[0][0][0].labels).toEqual({
      stop: el.alarm.stop,
      snooze: el.alarm.snooze,
      bothDone: el.notification.done,
      bothSnooze: el.notification.snooze,
    });
  });

  it('never syncs a notification-mode alert as an alarm', async () => {
    await createAlarmScheduler().apply([alert('r1@1', 1000, { mode: 'notification' })]);
    expect(K.sync).toHaveBeenCalledWith([]);
  });

  it('returns nothing to fall back on after a successful sync', async () => {
    expect(await createAlarmScheduler(() => 0).apply([alert('r1@1', 1000)])).toEqual([]);
    expect(K.scheduledOccurrenceIds).not.toHaveBeenCalled();
  });

  it('after a rejected sync returns the future alerts that are not scheduled natively, and reports it', async () => {
    const boom = new Error('schedule failed');
    K.sync.mockRejectedValueOnce(boom);
    K.scheduledOccurrenceIds.mockResolvedValueOnce(['r1@1']);
    const plan = [alert('r1@1', 1000), alert('r2@2', 2000), alert('r3@3', 50)];
    // r3 is already past by now: a notification for it could re-ring an alarm the user just handled.
    expect(await createAlarmScheduler(() => 100).apply(plan)).toEqual([plan[1]]);
    expect(telemetry.captureException).toHaveBeenCalledWith(boom, { op: 'alarm.sync' });
  });

  it('when the native list cannot be read either, every future alert falls back', async () => {
    K.sync.mockRejectedValueOnce(new Error('schedule failed'));
    K.scheduledOccurrenceIds.mockRejectedValueOnce(new Error('list failed'));
    const plan = [alert('r1@1', 1000), alert('r2@2', 2000)];
    expect(await createAlarmScheduler(() => 100).apply(plan)).toEqual(plan);
  });

  it('stop silences the given occurrences; nothing to do for none', async () => {
    const s = createAlarmScheduler();
    await s.stop(['r1@1', 'r2@2']);
    await s.stop([]);
    expect(K.stop).toHaveBeenCalledTimes(1);
    expect(K.stop).toHaveBeenCalledWith(['r1@1', 'r2@2']);
  });

  describe('on Android', () => {
    beforeEach(() => {
      jest.replaceProperty(Platform, 'OS', 'android');
      updateSettings(DEFAULT_SETTINGS);
    });
    afterEach(() => {
      jest.restoreAllMocks();
      updateSettings(DEFAULT_SETTINGS);
    });

    const pick = (scheme: 'light' | 'dark') => {
      const c = getColors(scheme, { platform: 'android', highContrast: false });
      return { background: c.background, onBackground: c.text, tint: c.tint, onTint: c.onTint };
    };

    it('carries the note, snooze count, screen labels and both colour sets (system theme), with channel strings', async () => {
      await createAlarmScheduler().apply([alert('r1@1', 1000, { snoozeCount: 2 })]);
      const [alarms, options] = K.sync.mock.calls[0];
      expect(alarms).toEqual([
        {
          occurrenceId: 'r1@1',
          reminderId: 'r1',
          fireAt: 1000,
          title: 'Pills',
          mode: 'alarm',
          snoozeMinutes: 15,
          note: 'with water',
          snoozeCount: 2,
          colors: pick('light'),
          colorsDark: pick('dark'),
          locale: 'en-US',
          labels: {
            stop: en.alarm.stop,
            snooze: en.alarm.snooze,
            bothDone: en.notification.done,
            bothSnooze: en.notification.snooze,
            reminder: en.alarm.reminder,
            done: en.alarm.done,
            snoozeFor: 'Snooze %d min',
            snoozedCount: 'snoozed %d×',
          },
        },
      ]);
      expect(options).toEqual({ channelName: en.alarm.channelName, channelDescription: en.alarm.channelDescription });
    });

    it('uses a forced theme for both light and dark', async () => {
      updateSettings({ theme: 'dark' });
      await createAlarmScheduler().apply([alert('r1@1', 1000, { body: null })]);
      const [native] = K.sync.mock.calls[0][0];
      expect(native.note).toBeNull();
      expect(native.colors).toEqual(pick('dark'));
      expect(native.colorsDark).toEqual(pick('dark'));
    });

    it('shows Greek on the alarm screen and channel when the app is in Greek', async () => {
      initI18n('el');
      await createAlarmScheduler().apply([alert('r1@1', 1000)]);
      const [[native], options] = K.sync.mock.calls[0];
      // The screen's clock in the app's language (the same locale as formatTime), not the system's.
      expect(native.locale).toBe('el-GR');
      expect(native.labels).toMatchObject({
        reminder: el.alarm.reminder,
        done: el.alarm.done,
        snoozeFor: el.alarm.snoozeFor.replace('{{minutes}}', '%d'),
        snoozedCount: el.alarm.snoozedCount.replace('{{count}}', '%d'),
      });
      expect(options).toEqual({ channelName: el.alarm.channelName, channelDescription: el.alarm.channelDescription });
    });
  });
});
