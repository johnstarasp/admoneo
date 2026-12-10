import { getCalendars } from 'expo-localization';
import i18next, { getFixedT } from 'i18next';
import { AppState, type AppStateStatus } from 'react-native';

import { subscribe as subscribeChanges } from '@/data/changes';
import { getSettings, subscribeSettings } from '@/data/settings';
import type { HomeItem } from '@/domain/home';
import type { CountdownTrigger } from '@/domain/live-activity';
import type { WidgetLocale } from '@/widgets/widget-props';

import type { ReminderService } from '../reminder-service';
import { getAppVersion } from '../system';
import { telemetry } from '../telemetry';
import { WIDGET_LAUNCH_DELAY_MS, WIDGET_WRITE_DEBOUNCE_MS } from './constants';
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
};

/** The app's language and clock, read when a timeline or countdown is built (they can change while it runs). */
const currentLocale = (): WidgetLocale => {
  const lang = i18next.language === 'el' ? 'el' : 'en';
  return { lang, t: getFixedT(lang), uses24h: getCalendars()[0]?.uses24hourClock ?? true };
};

/**
 * One widget write with no app running: a Done or Snooze tapped on an Android notification while the app is closed
 * (the headless notification task). Skipped when unchanged, like every write. Never throws.
 */
export const writeWidgetsOnce = async ({
  service,
  bridge = nativeBridge,
  clock = Date.now,
}: Omit<WidgetRuntimeDeps, 'appState'>): Promise<void> => {
  if (bridge.widgets === 'none') return;
  try {
    new WidgetSync({ bridge, clock, locale: currentLocale, buildId: getAppVersion() }).write(await service.loadWidgetItems());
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
 * - launch: one write after WIDGET_LAUNCH_DELAY_MS, off the launch path.
 */
export const startWidgetRuntime = ({
  service,
  bridge = nativeBridge,
  clock = Date.now,
  appState = AppState,
}: WidgetRuntimeDeps): WidgetRuntime => {
  if (bridge.widgets === 'none' && !bridge.countdowns) {
    return {
      supported: false,
      startCountdown: () => Promise.resolve(false),
      stopCountdown: () => Promise.resolve(),
      dispose: () => undefined,
    };
  }
  const widgets = new WidgetSync({ bridge, clock, locale: currentLocale, buildId: getAppVersion() });
  const countdown = new LockScreenCountdown({
    bridge,
    clock,
    locale: currentLocale,
    autoEnabled: () => getSettings().lockScreenCountdown,
  });

  let items: HomeItem[] | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let pending = false;
  let disposed = false;

  const load = async (): Promise<HomeItem[]> => {
    pending = false;
    clearTimeout(timer);
    items = await service.loadWidgetItems();
    widgets.write(items);
    return items;
  };
  const run = (trigger: CountdownTrigger) => {
    const fresh = pending || items === null ? load() : Promise.resolve(items);
    fresh
      .then((current) => (disposed ? undefined : countdown.evaluate(trigger, current)))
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
  i18next.on('languageChanged', onLanguage);
  schedule(WIDGET_LAUNCH_DELAY_MS);

  return {
    supported: true,
    startCountdown: async (reminderId) => countdown.startFor(reminderId, await load()),
    stopCountdown: () => countdown.stop(),
    dispose: () => {
      disposed = true;
      clearTimeout(timer);
      unsubscribeChanges();
      unsubscribeSettings();
      appStateSub.remove();
      i18next.off('languageChanged', onLanguage);
    },
  };
};
