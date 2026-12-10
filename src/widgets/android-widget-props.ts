import type { WidgetTimelinePlan } from '@/domain/widget-timeline';

import { ANDROID_SNAPSHOT_VERSION } from './constants';
import type { AndroidWidgetEntry, AndroidWidgetSnapshot } from './types';
import { nextRemindersProps, type WidgetLocale } from './widget-props';

/**
 * The Android widgets' snapshot: the same timeline and the same strings as the iOS widget (nextRemindersProps), cut
 * down to what the Android layouts draw. Headings stay in sentence case, as Material labels are.
 */
export const androidWidgetSnapshot = (plan: WidgetTimelinePlan, locale: WidgetLocale): AndroidWidgetSnapshot => {
  const { t } = locale;
  const entries = plan.entries.map(({ at, state }): AndroidWidgetEntry => {
    const p = nextRemindersProps(state, at, locale);
    return {
      at,
      url: p.url,
      ...(p.next ? { next: p.next } : {}),
      nextToday: p.nextToday,
      rows: p.rows,
      ...(p.more !== undefined ? { more: p.more } : {}),
      countLabel: p.countLabel,
      emptyTitle: p.emptyTitle,
      emptyBody: p.emptyBody,
      emptyTone: p.emptyTone,
    };
  });
  return {
    v: ANDROID_SNAPSHOT_VERSION,
    entries,
    validUntil: plan.validUntil,
    nextUpLabel: t('home.nextUp'),
    todayTitle: t('home.today'),
    staleTitle: t('widget.staleTitle'),
    staleBody: t('widget.staleBody'),
  };
};
