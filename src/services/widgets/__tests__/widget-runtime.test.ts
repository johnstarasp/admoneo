import Storage from 'expo-sqlite/kv-store';
import { changeLanguage } from 'i18next';
import { Platform, type AppStateStatus } from 'react-native';

import { notifyChanged } from '@/data/changes';
import { updateSettings } from '@/data/settings';
import type { HomeItem } from '@/domain/home';
import { initI18n } from '@/i18n';
import { fakeBridge } from '@test/support/fake-widget-bridge';
import { makeOccurrence, makeReminder } from '@test/support/fixtures';

import { COUNTDOWN_END_MARGIN_MS, WIDGET_LAUNCH_DELAY_MS, WIDGET_WRITE_DEBOUNCE_MS } from '../constants';
import { resetCountdownStateCache } from '../countdown-store';
import { startWidgetRuntime } from '../widget-runtime';

const NOW = new Date(2026, 11, 10, 12).getTime();
const MIN = 60_000;
const item = (id: string, at: number, title = id): HomeItem => ({
  reminder: makeReminder({ id, title, alertMode: 'notification', schedule: { type: 'once', dueAt: at } }),
  occurrence: makeOccurrence({ id: `${id}@${at}`, reminderId: id, scheduledAt: at, fireAt: at }),
});

const flush = async () => {
  for (let i = 0; i < 5; i++) await Promise.resolve();
};

describe('startWidgetRuntime', () => {
  let items: HomeItem[] = [];
  let fake = fakeBridge();
  let appStateListener: (s: AppStateStatus) => void = () => undefined;
  const service = { loadWidgetItems: jest.fn(() => Promise.resolve(items)) };
  const appState = {
    addEventListener: jest.fn((_: 'change', l: (s: AppStateStatus) => void) => {
      appStateListener = l;
      return { remove: jest.fn() };
    }),
  };
  let notificationListener: () => void = () => undefined;
  const notifications = {
    addNotificationReceivedListener: jest.fn((l: () => void) => {
      notificationListener = l;
      return { remove: jest.fn() };
    }),
  };
  const start = () =>
    startWidgetRuntime({
      service,
      bridge: fake.bridge,
      clock: () => Date.now(),
      appState: appState as never,
      notifications: notifications as never,
    });

  beforeAll(() => initI18n('en'));
  beforeEach(() => {
    jest.useFakeTimers({ now: NOW, doNotFake: ['nextTick', 'setImmediate'] });
    Storage.clear();
    resetCountdownStateCache();
    updateSettings({ lockScreenCountdown: true });
    jest.clearAllMocks();
    fake = fakeBridge();
    items = [item('a', NOW + 30 * MIN, 'Call mom')];
  });
  afterEach(() => jest.useRealTimers());

  it('writes nothing during launch, then once after the launch delay', async () => {
    const runtime = start();
    jest.advanceTimersByTime(WIDGET_LAUNCH_DELAY_MS - 1);
    expect(service.loadWidgetItems).not.toHaveBeenCalled();
    jest.advanceTimersByTime(1);
    await flush();
    expect(service.loadWidgetItems).toHaveBeenCalledTimes(1);
    expect(fake.bridge.writeTimeline).toHaveBeenCalledTimes(1);
    runtime.dispose();
  });

  it('coalesces a burst of changes into one read and one write', async () => {
    const runtime = start();
    jest.advanceTimersByTime(WIDGET_LAUNCH_DELAY_MS);
    await flush();
    items = [item('a', NOW + 30 * MIN, 'Renamed')];
    for (let i = 0; i < 5; i++) {
      notifyChanged();
      jest.advanceTimersByTime(100);
    }
    jest.advanceTimersByTime(WIDGET_WRITE_DEBOUNCE_MS);
    await flush();
    expect(service.loadWidgetItems).toHaveBeenCalledTimes(2);
    expect(fake.bridge.writeTimeline).toHaveBeenCalledTimes(2);
    runtime.dispose();
  });

  it('on leaving the app writes a pending change at once and starts the countdown', async () => {
    const runtime = start();
    appStateListener('inactive');
    await flush();
    expect(fake.bridge.writeTimeline).toHaveBeenCalledTimes(1);
    expect([...fake.running.values()].map((a) => a.props.title)).toEqual(['Call mom']);
    appStateListener('background');
    await flush();
    expect(fake.running.size).toBe(1);
    runtime.dispose();
  });

  it('takes Done off the widget for the reminder the countdown starts for (one more write, only then)', async () => {
    const version = jest.spyOn(Platform, 'Version', 'get').mockReturnValue('18.0');
    const runtime = start();
    appStateListener('inactive');
    for (let i = 0; i < 4; i++) await flush();
    expect(fake.timelines.map((t) => t[0].props.today[0].doneable)).toEqual([true, false]);
    appStateListener('active');
    for (let i = 0; i < 4; i++) await flush();
    expect(fake.bridge.writeTimeline).toHaveBeenCalledTimes(2);
    runtime.dispose();
    version.mockRestore();
  });

  it('does not start a countdown when the setting is off', async () => {
    updateSettings({ lockScreenCountdown: false });
    const runtime = start();
    appStateListener('background');
    await flush();
    expect(fake.running.size).toBe(0);
    runtime.dispose();
  });

  it('rewrites the widget in the new language', async () => {
    const runtime = start();
    jest.advanceTimersByTime(WIDGET_LAUNCH_DELAY_MS);
    await flush();
    await changeLanguage('el');
    jest.advanceTimersByTime(WIDGET_WRITE_DEBOUNCE_MS);
    await flush();
    const last = fake.timelines.at(-1)!;
    expect(last[0].props.nextUpLabel).toBe('ΕΠΟΜΕΝΟ');
    await changeLanguage('en');
    runtime.dispose();
  });

  it('starts a manual countdown from fresh data', async () => {
    const runtime = start();
    expect(await runtime.startCountdown('a')).toBe(true);
    expect(service.loadWidgetItems).toHaveBeenCalledTimes(1);
    expect(fake.running.size).toBe(1);
    await runtime.stopCountdown();
    expect(fake.running.size).toBe(0);
    runtime.dispose();
  });

  it('keeps a stopped countdown off when the app goes to the background and comes back', async () => {
    const runtime = start();
    expect(await runtime.startCountdown('a')).toBe(true);
    await runtime.stopCountdown();
    for (const state of ['inactive', 'background', 'active', 'inactive', 'background'] as const) {
      appStateListener(state);
      await flush();
    }
    expect(fake.bridge.startCountdown).toHaveBeenCalledTimes(1);
    expect(fake.running.size).toBe(0);
    runtime.dispose();
  });

  it('ends the countdown at 0:00 while the app is open', async () => {
    items = [item('a', NOW + 2 * MIN, 'Call mom')];
    const runtime = start();
    await runtime.startCountdown('a');
    jest.advanceTimersByTime(2 * MIN + COUNTDOWN_END_MARGIN_MS - 1);
    await flush();
    expect(fake.running.size).toBe(1);
    jest.advanceTimersByTime(1);
    await flush();
    expect(fake.running.size).toBe(0);
    runtime.dispose();
  });

  it('ends a countdown past its time when the app comes back', async () => {
    items = [item('a', NOW + 2 * MIN, 'Call mom')];
    const runtime = start();
    appStateListener('background');
    await flush();
    expect(fake.running.size).toBe(1);
    jest.setSystemTime(NOW + 10 * MIN); // the app was suspended: no timer ran
    appStateListener('active');
    await flush();
    expect(fake.running.size).toBe(0);
    runtime.dispose();
  });

  it('re-checks the countdown when a notification is shown in the app', async () => {
    items = [item('a', NOW + 2 * MIN, 'Call mom')];
    const runtime = start();
    await runtime.startCountdown('a');
    jest.setSystemTime(NOW + 2 * MIN);
    notificationListener();
    await flush();
    expect(fake.running.size).toBe(0);
    runtime.dispose();
  });

  it('stops listening once disposed', async () => {
    const runtime = start();
    runtime.dispose();
    notifyChanged();
    jest.advanceTimersByTime(WIDGET_LAUNCH_DELAY_MS + WIDGET_WRITE_DEBOUNCE_MS);
    await flush();
    expect(service.loadWidgetItems).not.toHaveBeenCalled();
  });

  it('is inert where neither widgets nor Live Activities exist', () => {
    fake = fakeBridge('none');
    fake.bridge.countdowns = false;
    const runtime = start();
    expect(runtime.supported).toBe(false);
    expect(appState.addEventListener).not.toHaveBeenCalled();
    runtime.dispose();
  });

  it('on Android writes the widgets’ snapshot and never starts a countdown', async () => {
    fake = fakeBridge('snapshot');
    const runtime = start();
    expect(runtime.supported).toBe(true);
    jest.advanceTimersByTime(WIDGET_LAUNCH_DELAY_MS);
    await flush();
    expect(fake.snapshots).toHaveLength(1);
    expect(fake.snapshots[0].entries[0].next?.title).toBe('Call mom');
    appStateListener('background');
    await flush();
    expect(fake.bridge.startCountdown).not.toHaveBeenCalled();
    expect(fake.bridge.writeTimeline).not.toHaveBeenCalled();
    runtime.dispose();
  });
});
