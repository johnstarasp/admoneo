import type { TFunction } from 'i18next';

import { addDays, startOfDay } from '@/domain/home';
import type { CountdownTarget } from '@/domain/live-activity';
import type { WidgetReminder, WidgetState, WidgetTimelineEntry } from '@/domain/widget-timeline';
import type { Language } from '@/i18n';
import { uppercase } from '@/components/text-case';
import { formatRelativeDay, formatTime } from '@/i18n/format';

import {
  APP_URL,
  COUNTDOWN_ACCENT,
  REMINDER_URL_PREFIX,
  TIME_WIDTH_12H,
  TIME_WIDTH_24H,
  WIDGET_DARK,
  WIDGET_LIGHT,
} from './constants';
import type { AndroidWidgetRow, CountdownProps, NextRemindersProps, WidgetRow } from './types';

/** The app's language and clock, which the widget's strings and times follow. */
export type WidgetLocale = { t: TFunction; lang: Language; uses24h: boolean };

/** The link that opens a reminder (the route notifications already open). */
export const reminderUrl = (reminderId: string): string => `${REMINDER_URL_PREFIX}${encodeURIComponent(reminderId)}`;

/** "09:00" today; "Tomorrow 09:00" or "Sat, Dec 12 09:00" on another day (seen from `at`). */
export const whenLabel = (fireAt: number, at: number, { t, lang, uses24h }: WidgetLocale): string => {
  const time = formatTime(fireAt, lang, uses24h);
  if (fireAt < addDays(at, 1) && fireAt >= startOfDay(at)) return time;
  return t('widget.dayTime', { day: formatRelativeDay(fireAt, at, lang, t), time });
};

/** A reminder line without the iOS widget's Done: its title, its time (seen from `at`) and its link. */
export const plainRow = (r: WidgetReminder, at: number, locale: WidgetLocale): AndroidWidgetRow => ({
  title: r.title,
  time: whenLabel(r.fireAt, at, locale),
  url: reminderUrl(r.reminderId),
});

/**
 * What the widget's props depend on besides the state:
 * - `done`: occurrences marked done on the widget that the app has not applied yet (a timeline written meanwhile
 *   keeps them out);
 * - `interactive`: the widget can run buttons (iOS 17+);
 * - `countdown`: the occurrence the Lock Screen countdown is running for, if any.
 */
export type WidgetExtras = { done: readonly string[]; interactive: boolean; countdown?: string };

/**
 * Done on the widget silences only what the widget extension can reach: the reminder's notification. An alarm (Alarm
 * or Both) and the Lock Screen countdown belong to the app, so those reminders get no Done on the widget (tapping the
 * row opens them in the app, where Done is one tap).
 */
const doneable = (r: WidgetReminder, extras: WidgetExtras) =>
  extras.interactive && !r.alarm && r.occurrenceId !== extras.countdown;

const row = (r: WidgetReminder, at: number, locale: WidgetLocale, extras: WidgetExtras): WidgetRow => ({
  id: r.occurrenceId,
  ...plainRow(r, at, locale),
  doneable: doneable(r, extras),
  at: r.fireAt,
});

/** The widget's props for one timeline entry: the state at `at`, in the app's language and clock. */
export const nextRemindersProps = (
  state: WidgetState,
  at: number,
  locale: WidgetLocale,
  extras: WidgetExtras,
): NextRemindersProps => {
  const { t, lang, uses24h } = locale;
  return {
    light: WIDGET_LIGHT,
    dark: WIDGET_DARK,
    homeUrl: APP_URL,
    today: state.upcomingToday.map((r) => row(r, at, locale, extras)),
    todayTotal: state.upcomingToday.length + state.moreToday,
    ...(state.later ? { later: row(state.later, at, locale, extras) } : {}),
    open: state.openIds,
    done: [...extras.done],
    timeWidth: uses24h ? TIME_WIDTH_24H : TIME_WIDTH_12H,
    countLabels: Array.from({ length: state.openIds.length + 1 }, (_, count) => t('widget.leftToday', { count })),
    countCaption: t('widget.leftTodayCaption'),
    todayShort: t('widget.todayShort'),
    // Headings arrive in capitals: SwiftUI's uppercase keeps Greek accents, which capitals drop.
    todayTitle: uppercase(t('home.today'), lang),
    nextUpLabel: uppercase(t('home.nextUp'), lang),
    allClear: t('home.emptyTitle'),
    nothingLeftToday: t('widget.nothingLeftToday'),
    nothingElseToday: t('widget.nothingElseToday'),
    // Templates the layout fills in, after leaving out the reminders marked done on the widget.
    nextLater: t('widget.nextLater', { when: '{{when}}' }),
    more: t('widget.more', { count: '{{count}}' }),
    inline: t('widget.inline', { time: '{{time}}', title: '{{title}}' }),
    doneLabel: t('notification.done'),
    siri: {
      next: t('siri.next', { title: '{{title}}', time: '{{time}}', left: '{{left}}' }),
      nextLater: t('siri.nextLater', { title: '{{title}}', time: '{{time}}' }),
      allClear: t('siri.allClear'),
      doneOk: t('siri.doneOk', { title: '{{title}}' }),
      doneNeedsApp: t('siri.doneNeedsApp', { title: '{{title}}' }),
      empty: t('siri.empty'),
    },
  };
};

/** The whole timeline as WidgetKit entries. */
export const widgetTimelineProps = (
  entries: readonly WidgetTimelineEntry[],
  locale: WidgetLocale,
  extras: WidgetExtras,
): { date: Date; props: NextRemindersProps }[] =>
  entries.map(({ at, state }) => ({ date: new Date(at), props: nextRemindersProps(state, at, locale, extras) }));

/** The Lock Screen countdown's props for `target`, counting from `startedAt`. */
export const countdownProps = (
  target: Pick<CountdownTarget, 'title' | 'fireAt'>,
  startedAt: number,
  { t, lang, uses24h }: WidgetLocale,
): CountdownProps => ({
  dark: WIDGET_DARK,
  accent: COUNTDOWN_ACCENT,
  title: target.title,
  startedAt: Math.min(startedAt, target.fireAt),
  fireAt: target.fireAt,
  at: t('lockCountdown.at', { time: formatTime(target.fireAt, lang, uses24h) }),
  inLabel: t('lockCountdown.in'),
  overline: uppercase(t('lockCountdown.overline'), lang),
  due: t('lockCountdown.due'),
});
