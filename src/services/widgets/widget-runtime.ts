import * as AlarmKit from '@modules/alarm-kit';
import { getCalendars } from 'expo-localization';
import * as Notifications from 'expo-notifications';
import i18next, { getFixedT } from 'i18next';
import { AppState, Platform, type AppStateStatus } from 'react-native';

import { subscribe as subscribeChanges } from '@/data/changes';
import { getSettings, subscribeSettings } from '@/data/settings';
import type { HomeItem } from '@/domain/home';
import type { CountdownTrigger } from '@/domain/live-activity';
import type { WidgetExtras, WidgetLocale } from '@/widgets/widget-props';

import type { ReminderService } from '../reminder-service';
import { getAppVersion } from '../system';
import { telemetry } from '../telemetry';
import {
  COUNTDOWN_END_MARGIN_MS,
  COUNTDOWN_END_MAX_WAIT_MS,
  MIN_INTERACTIVE_WIDGET_IOS,
  WIDGET_LAUNCH_DELAY_MS,
  WIDGET_WRITE_DEBOUNCE_MS,
} from './constants';
import { getCountdownState } from './countdown-store';
import { LockScreenCountdown } from './lock-screen-countdown';
import { nativeBridge, type NativeBridge } from './native-bridge';
import { WidgetSync } from './widget-sync';

export type WidgetRuntime = {
  /** Widgets or Live Activities exist here (iOS 16.2+, Android). */
  supported: boolean;
  /** "Countdown on Lock Screen" for this reminder; false when there is nothing ahead to count down to, or iOS refused. */
  startCountdown: (reminderId: string) => Promise<boolean>;
  stopCountdown: () => Promise<void>;
  dispose: () => void;
};

type WidgetRuntimeDeps = {
  service: Pick<ReminderService, 'loadWidgetItems'>;
  bridge?: NativeBridge;
  clock?: () => number;
  appState?: Pick<typeof AppState, 'addEventListener'>;
  notifications?: Pick<typeof Notifications, 'addNotificationReceivedListener'>;
};

/** The app's language and clock, read when a timeline or countdown is built (they can change while it runs). */
const currentLocale = (): WidgetLocale => {
  const lang = i18next.language === 'el' ? 'el' : 'en';
  return { lang, t: getFixedT(lang), uses24h: getCalendars()[0]?.uses24hourClock ?? true };
};

/** What the widget's Done buttons depend on, read at each write (see WidgetExtras). */
const widgetExtras = (): WidgetExtras => {
  const countdown = getCountdownState().current?.occurrenceId;
  return {
    done: AlarmKit.pendingWidgetDone().map((d) => d.occurrenceId),
    interactive: Platform.OS === 'ios' && parseFloat(String(Platform.Version)) >= MIN_INTERACTIVE_WIDGET_IOS,
    ...(countdown ? { countdown } : {}),
  };
};

/**
 * One widget write with no app running: a Done or Snooze tapped on an Android notification while the app is closed
 * (the headless notification task). Skipped when unchanged, like every write. Never throws.
 */
export const writeWidgetsOnce = async ({
  service,
  bridge = nativeBridge,
  clock = Date.now,
}: Omit<WidgetRuntimeDeps, 'appState' | 'notifications'>): Promise<void> => {
  if (bridge.widgets === 'none') return;
  try {
    new WidgetSync({ bridge, clock, locale: currentLocale, extras: widgetExtras, buildId: getAppVersion() }).write(
      await service.loadWidgetItems(),
    );
  } catch (e) {
    telemetry.captureException(e, { op: 'widgets.writeOnce' });
  }
};

/**
 * Keeps the widget and the Lock Screen countdown in step with the reminders (iOS and Android; Android has no
 * countdown):
 * - data or language changes are coalesced (WIDGET_WRITE_DEBOUNCE_MS), then one read feeds both;
 * - leaving the app (inactive / background) writes any pending change at once and lets the countdown start by
 *   itself — the last moment iOS allows that without push;
 * - coming back re-checks the countdown (it may have been swiped away or be past its time);
 * - while the app is open, the countdown is ended when it reaches 0:00 (a timer, and any notification shown in the
 *   app); in the background the app does not run, so iOS keeps it (showing "It's time" from its stale date) until
 *   the app runs again;
 * - launch: one write after WIDGET_LAUNCH_DELAY_MS, off the launch path.
 */
export const startWidgetRuntime = ({
  service,
  bridge = nativeBridge,
  clock = Date.now,
  appState = AppState,
  notifications = Notifications,
}: WidgetRuntimeDeps): WidgetRuntime => {
  if (bridge.widgets === 'none' && !bridge.countdowns) {
    return {
      supported: false,
      startCountdown: () => Promise.resolve(false),
      stopCountdown: () => Promise.resolve(),
      dispose: () => undefined,
    };
  }
  const widgets = new WidgetSync({ bridge, clock, locale: currentLocale, extras: widgetExtras, buildId: getAppVersion() });
  const countdown = new LockScreenCountdown({
    bridge,
    clock,
    locale: currentLocale,
    autoEnabled: () => getSettings().lockScreenCountdown,
  });

  let items: HomeItem[] | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let endTimer: ReturnType<typeof setTimeout> | undefined;
  let pending = false;
  let disposed = false;

  const load = async (): Promise<HomeItem[]> => {
    pending = false;
    clearTimeout(timer);
    items = await service.loadWidgetItems();
    widgets.write(items);
    return items;
  };
  // After the countdown changes, the widget's props change only for the reminder it counts down to (no Done on the
  // widget for it): written again only then (WidgetSync skips an unchanged timeline, so no extra reload otherwise).
  const afterCountdown = (current: readonly HomeItem[]) => {
    if (disposed) return;
    widgets.write(current);
    armEnd();
  };
  // The running countdown is checked again just after its 0:00, which ends it (JS timers only run while the app does).
  const armEnd = () => {
    clearTimeout(endTimer);
    const at = countdown.endsAt();
    if (at === null) return;
    const wait = Math.min(Math.max(0, at - clock()) + COUNTDOWN_END_MARGIN_MS, COUNTDOWN_END_MAX_WAIT_MS);
    endTimer = setTimeout(() => run('change'), wait);
  };
  const run = (trigger: CountdownTrigger) => {
    const fresh = pending || items === null ? load() : Promise.resolve(items);
    fresh
      .then(async (current) => {
        if (disposed) return;
        await countdown.evaluate(trigger, current);
        afterCountdown(current);
      })
      .catch((e: unknown) => telemetry.captureException(e, { op: 'widgets.run' }));
  };
  const schedule = (delay = WIDGET_WRITE_DEBOUNCE_MS) => {
    pending = true;
    clearTimeout(timer);
    timer = setTimeout(() => run('change'), delay);
  };

  let lastState: AppStateStatus = 'active';
  const onAppState = (state: AppStateStatus) => {
    const left = state === 'inactive' || state === 'background';
    if (left && lastState === 'active') run('leave');
    else if (state === 'background' && lastState === 'inactive') run('leave'); // inactive may come before it
    else if (state === 'active' && lastState !== 'active') run('resume');
    lastState = state;
  };

  let autoWas = getSettings().lockScreenCountdown;
  const onSettings = () => {
    const auto = getSettings().lockScreenCountdown;
    if (auto !== autoWas) schedule(0);
    autoWas = auto;
  };
  const onLanguage = () => schedule();

  const unsubscribeChanges = subscribeChanges(() => schedule());
  const unsubscribeSettings = subscribeSettings(onSettings);
  const appStateSub = appState.addEventListener('change', onAppState);
  // A reminder's notification shown while the app is open: its countdown is at 0:00 (or about to be).
  const notificationSub = bridge.countdowns ? notifications.addNotificationReceivedListener(() => run('change')) : null;
  i18next.on('languageChanged', onLanguage);
  schedule(WIDGET_LAUNCH_DELAY_MS);

  return {
    supported: true,
    startCountdown: async (reminderId) => {
      const current = await load();
      const started = await countdown.startFor(reminderId, current);
      afterCountdown(current);
      return started;
    },
    stopCountdown: async () => {
      await countdown.stop();
      if (items) afterCountdown(items);
    },
    dispose: () => {
      disposed = true;
      clearTimeout(timer);
      clearTimeout(endTimer);
      notificationSub?.remove();
      unsubscribeChanges();
      unsubscribeSettings();
      appStateSub.remove();
      i18next.off('languageChanged', onLanguage);
    },
  };
};
