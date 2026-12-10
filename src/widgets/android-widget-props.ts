import { WIDGET_MAX_ROWS } from '@/domain/widget-constants';
import type { WidgetState, WidgetTimelinePlan } from '@/domain/widget-timeline';

import { APP_URL, ANDROID_SNAPSHOT_VERSION } from './constants';
import type { AndroidWidgetEntry, AndroidWidgetSnapshot } from './types';
import { plainRow, type WidgetLocale } from './widget-props';

/**
 * One entry of the Android snapshot: what the iOS widget shows for the same state with nothing marked done on the
 * widget (Android has no Done there), worked out ahead because the Android layouts only draw. The iOS layout works
 * the same out at render time (NextRemindersWidget); a test keeps the two in step.
 */
const androidEntry = (state: WidgetState, at: number, locale: WidgetLocale): AndroidWidgetEntry => {
  const { t } = locale;
  const next = state.next ? plainRow(state.next, at, locale) : undefined;
  const nextToday = state.upcomingToday.length > 0;
  const countLabel = t('widget.leftToday', { count: state.openToday });
  const onlyOverdue = !nextToday && state.openToday > 0;
  const rows = state.upcomingToday.slice(0, WIDGET_MAX_ROWS).map((r) => plainRow(r, at, locale));
  const more = state.upcomingToday.length + state.moreToday - rows.length;
  return {
    at,
    url: next ? next.url : APP_URL,
    ...(next ? { next } : {}),
    nextToday,
    rows,
    ...(more > 0 ? { more: t('widget.more', { count: more }) } : {}),
    countLabel,
    emptyTitle: onlyOverdue ? countLabel : t('home.emptyTitle'),
    // Drawn only when nothing is ahead today, where Next up is the first reminder after today.
    emptyBody: next
      ? t('widget.nextLater', { when: next.time })
      : t(onlyOverdue ? 'widget.nothingElseToday' : 'widget.nothingLeftToday'),
    emptyTone: onlyOverdue ? 'overdue' : 'tint',
  };
};

/**
 * The Android widgets' snapshot: the same timeline and the same strings as the iOS widget, cut down to what the
 * Android layouts draw. Headings stay in sentence case, as Material labels are.
 */
export const androidWidgetSnapshot = (plan: WidgetTimelinePlan, locale: WidgetLocale): AndroidWidgetSnapshot => {
  const { t } = locale;
  return {
    v: ANDROID_SNAPSHOT_VERSION,
    entries: plan.entries.map(({ at, state }) => androidEntry(state, at, locale)),
    validUntil: plan.validUntil,
    nextUpLabel: t('home.nextUp'),
    todayTitle: t('home.today'),
    staleTitle: t('widget.staleTitle'),
    staleBody: t('widget.staleBody'),
  };
};
