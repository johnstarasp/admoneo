import type { TFunction } from 'i18next';

import { addDays, startOfDay } from '@/domain/home';
import type { CountdownTarget } from '@/domain/live-activity';
import type { WidgetState, WidgetTimelineEntry } from '@/domain/widget-timeline';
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
import type { CountdownProps, NextRemindersProps, WidgetRow } from './types';

/** The app's language and clock, which the widget's strings and times follow. */
export type WidgetLocale = { t: TFunction; lang: Language; uses24h: boolean };

/** The link that opens a reminder (the route notifications already open). */
export const reminderUrl = (reminderId: string): string => `${REMINDER_URL_PREFIX}${encodeURIComponent(reminderId)}`;

/** "09:00" today; "Tomorrow 09:00" or "Sat, Dec 12 09:00" on another day (seen from `at`). */
const whenLabel = (fireAt: number, at: number, { t, lang, uses24h }: WidgetLocale): string => {
  const time = formatTime(fireAt, lang, uses24h);
  if (fireAt < addDays(at, 1) && fireAt >= startOfDay(at)) return time;
  return t('widget.dayTime', { day: formatRelativeDay(fireAt, at, lang, t), time });
};

const row = (r: { reminderId: string; title: string; fireAt: number }, at: number, locale: WidgetLocale): WidgetRow => ({
  title: r.title,
  time: whenLabel(r.fireAt, at, locale),
  url: reminderUrl(r.reminderId),
});

/** The widget's props for one timeline entry: the state at `at`, in the app's language and clock. */
export const nextRemindersProps = (state: WidgetState, at: number, locale: WidgetLocale): NextRemindersProps => {
  const { t, lang, uses24h } = locale;
  const next = state.next ? row(state.next, at, locale) : undefined;
  const nextToday = state.next !== null && state.upcomingToday.length > 0;
  const countLabel = t('widget.leftToday', { count: state.openToday });
  const onlyOverdue = !nextToday && state.openToday > 0;
  const emptyBody =
    next !== undefined
      ? t('widget.nextLater', { when: next.time })
      : t(onlyOverdue ? 'widget.nothingElseToday' : 'widget.nothingLeftToday');
  return {
    light: WIDGET_LIGHT,
    dark: WIDGET_DARK,
    url: next ? next.url : APP_URL,
    ...(next ? { next } : {}),
    nextToday,
    rows: state.upcomingToday.map((r) => row(r, at, locale)),
    ...(state.moreToday > 0 ? { more: t('widget.more', { count: state.moreToday }) } : {}),
    timeWidth: uses24h ? TIME_WIDTH_24H : TIME_WIDTH_12H,
    count: state.openToday,
    countLabel,
    countCaption: t('widget.leftTodayCaption'),
    todayShort: t('widget.todayShort'),
    // Headings arrive in capitals: SwiftUI's uppercase keeps Greek accents, which capitals drop.
    todayTitle: uppercase(t('home.today'), lang),
    nextUpLabel: uppercase(t('home.nextUp'), lang),
    inline: next ? t('widget.inline', { time: next.time, title: next.title }) : t('home.emptyTitle'),
    emptyTitle: onlyOverdue ? countLabel : t('home.emptyTitle'),
    emptyBody,
    emptyIcon: onlyOverdue ? 'exclamationmark.circle.fill' : 'checkmark.circle.fill',
    emptyTone: onlyOverdue ? 'overdue' : 'tint',
  };
};

/** The whole timeline as WidgetKit entries. */
export const widgetTimelineProps = (
  entries: readonly WidgetTimelineEntry[],
  locale: WidgetLocale,
): { date: Date; props: NextRemindersProps }[] =>
  entries.map(({ at, state }) => ({ date: new Date(at), props: nextRemindersProps(state, at, locale) }));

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
