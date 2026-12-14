// Relative imports only: loaded by expo-widgets' build-time layout bundler (app.json `initialLayout`, through
// initial-layout.ts), where `@/` paths do not resolve.
import en from '../i18n/locales/en.json';
import { brand, neutrals, palette } from '../theme/palette';

import type { NextRemindersProps, WidgetPalette } from './types';

/** Names the widget extension knows them by. `NEXT_REMINDERS_WIDGET` must match app.json's expo-widgets entry. */
export const NEXT_REMINDERS_WIDGET = 'NextReminders';
export const COUNTDOWN_ACTIVITY = 'ReminderCountdown';

/** The app's URL scheme (app.json `scheme`): taps on a widget or the countdown open these. */
export const APP_URL = 'reminderapp://';
export const REMINDER_URL_PREFIX = `${APP_URL}reminder/`;

/** Format of the Android widgets' snapshot (modules/home-widgets reads this version). */
export const ANDROID_SNAPSHOT_VERSION = 1;

/** Time column width of the Medium widget's rows, for 24-hour ("09:00") and 12-hour ("9:00 AM") times. */
export const TIME_WIDTH_24H = 42;
export const TIME_WIDTH_12H = 68;

export const WIDGET_LIGHT: WidgetPalette = {
  background: palette.background.light,
  text: palette.onHero.light,
  muted: neutrals.textMuted.light,
  tint: palette.tint.light,
  overdue: palette.overdue.light,
  clear: neutrals.transparent,
};

export const WIDGET_DARK: WidgetPalette = {
  background: palette.card.iosDark,
  text: neutrals.white,
  muted: neutrals.textMuted.dark,
  tint: palette.tint.dark,
  overdue: palette.overdue.dark,
  clear: neutrals.transparent,
};

/** The countdown banner's accent: the brand violet, readable on the system's light and dark Lock Screen backgrounds. */
export const COUNTDOWN_ACCENT = brand.check;

/**
 * What the widget shows before the app has run once and in the widget gallery (app.json `initialLayout`): All clear.
 * English keys, looked up in the widget's Localizable.strings (app.json `locales`), so it reads in the iPhone's language.
 */
export const INITIAL_WIDGET_PROPS: NextRemindersProps = {
  light: WIDGET_LIGHT,
  dark: WIDGET_DARK,
  homeUrl: APP_URL,
  today: [],
  todayTotal: 0,
  open: [],
  done: [],
  timeWidth: TIME_WIDTH_24H,
  countLabels: [en.widget.leftToday_other.replace('{{count}}', '0')],
  countCaption: en.widget.leftTodayCaption,
  todayShort: en.widget.todayShort,
  todayTitle: en.home.today.toUpperCase(),
  nextUpLabel: en.home.nextUp.toUpperCase(),
  allClear: en.home.emptyTitle,
  nothingLeftToday: en.widget.nothingLeftToday,
  nothingElseToday: en.widget.nothingElseToday,
  nextLater: en.widget.nextLater,
  more: en.widget.more,
  inline: en.widget.inline,
  doneLabel: en.notification.done,
  siri: {
    next: en.siri.next,
    nextLater: en.siri.nextLater,
    allClear: en.siri.allClear,
    doneOk: en.siri.doneOk,
    doneNeedsApp: en.siri.doneNeedsApp,
    empty: en.siri.empty,
  },
  localize: true,
};
