import { useCallback, useMemo } from 'react';

import { getSettings, updateSettings, useSettings } from '@/data/settings';
import { useLiveQuery } from '@/data/use-live-query';
import { useHiddenIds } from '@/features/shared/selection/undo-store';
import { addDays, buildHome, openTodayCount, type HomeItem } from '@/domain/home';
import { shouldShowSignInNudge } from '@/domain/sign-in-nudge';
import { useNow } from '@/hooks/use-now';
import { useT } from '@/i18n';
import { formatDayHeader } from '@/i18n/format';
import { useLocale } from '@/i18n/use-locale';
import { analytics, type ActionSource } from '@/services/analytics';
import { useServices } from '@/services/app-services';
import { useAccount } from '@/services/auth/auth-service';
import { telemetry } from '@/services/telemetry';

export type HomeSectionKey = 'today' | 'tomorrow' | 'later';
export type HomeSection = { key: HomeSectionKey; items: HomeItem[] };
/** What the screen must ask before deleting: a plain confirm, or "skip this one / delete reminder". */
export type DeleteIntent = 'confirmDelete' | 'askSkipOrDelete';
/** Where on Home a Done / Snooze was tapped: the next-up card, a swipe, or the row itself. */
export type HomeActionSource = Extract<ActionSource, 'hero' | 'swipe' | 'row'>;

export type HomeViewModel = {
  /** Minute-granular clock the lists were built with. */
  now: number;
  nextUp: HomeItem | null;
  sections: HomeSection[];
  /** False until the first load resolves, so the empty state never flashes. */
  isLoaded: boolean;
  isEmpty: boolean;
  /** Today's reminders still to do (overdue, later today, Next up today); done ones never count. */
  openToday: number;
  subtitle: string;
  onDone: (occId: string, source: HomeActionSource) => void;
  onSnooze: (occId: string, source: HomeActionSource) => void;
  onDelete: (item: HomeItem) => DeleteIntent;
  onSkip: (occId: string) => void;
  onDeleteReminder: (item: HomeItem) => void;
  /** The one-time "help improve the app?" card: only while diagnostics consent was never answered. */
  showConsentCard: boolean;
  answerConsent: (granted: boolean) => void;
  /** "Back up your reminders": after the 3rd reminder while signed out, never with the consent card (spec §7.3). */
  showSignInCard: boolean;
  /** ✕ on the sign-in card: it may come back after 7 days, at most twice. */
  dismissSignInCard: () => void;
};

const SECTION_KEYS: readonly HomeSectionKey[] = ['today', 'tomorrow', 'later'];

export function useHomeViewModel(): HomeViewModel {
  const { service, auth } = useServices();
  const t = useT();
  const { lang } = useLocale();
  const now = useNow(60_000);

  const load = useCallback(() => service.loadHomeItems(), [service]);
  const { data, error } = useLiveQuery(load);

  // Reminders a pending delete hides stay out until it commits (or come back on Undo).
  const hidden = useHiddenIds();
  const home = useMemo(
    () => buildHome(hidden.size === 0 ? (data ?? []) : (data ?? []).filter((i) => !hidden.has(i.occurrence.id)), now),
    [data, hidden, now],
  );

  const sections = useMemo(
    () => SECTION_KEYS.map((key) => ({ key, items: home[key] })).filter((s) => s.items.length > 0),
    [home],
  );

  // A failed first load (already reported) shows the empty state rather than a blank screen.
  const isLoaded = data !== undefined || error !== null;
  const isEmpty = isLoaded && home.nextUp === null && sections.length === 0;

  const nextUpToday = home.nextUp !== null && home.nextUp.occurrence.fireAt < addDays(now, 1) ? 1 : 0;
  const subtitle = t('home.subtitle', {
    date: formatDayHeader(now, lang),
    count: home.today.length + nextUpToday,
  });

  const run = useCallback((op: string, action: () => Promise<unknown>, track: () => void) => {
    // UI → service boundary: failures are reported; the list keeps its last good state. Only a
    // completed action is counted.
    action().then(track, (e: unknown) => telemetry.captureException(e, { op }));
  }, []);

  const onDone = useCallback(
    (occId: string, source: HomeActionSource) =>
      run('home.done', () => service.markDone(occId), () => analytics.event('reminder_done', { source })),
    [run, service],
  );
  const onSnooze = useCallback(
    (occId: string, source: HomeActionSource) =>
      run('home.snooze', () => service.snooze(occId), () => analytics.event('reminder_snoozed', { source })),
    [run, service],
  );
  const onSkip = useCallback(
    (occId: string) => run('home.skip', () => service.skip(occId), () => analytics.event('occurrence_skipped')),
    [run, service],
  );
  const onDeleteReminder = useCallback(
    ({ reminder }: HomeItem) => {
      const repeat = reminder.schedule.type === 'repeat' ? 1 : 0;
      run('home.delete', () => service.deleteReminder(reminder.id), () => analytics.event('reminder_deleted', { repeat }));
    },
    [run, service],
  );

  const settings = useSettings();
  const showConsentCard = settings.diagnosticsConsent === 'unknown';
  const account = useAccount(auth);
  const loadCreated = useCallback(() => service.countCreated(), [service]);
  const { data: remindersCreated } = useLiveQuery(loadCreated);
  const showSignInCard =
    !showConsentCard &&
    remindersCreated !== undefined &&
    shouldShowSignInNudge({ signedIn: account !== null, remindersCreated, ...settings.signInNudge, now });
  const dismissSignInCard = useCallback(() => {
    const { dismissCount } = getSettings().signInNudge;
    updateSettings({ signInNudge: { dismissCount: dismissCount + 1, lastDismissedAt: Date.now() } });
  }, []);
  const answerConsent = useCallback((granted: boolean) => {
    // The root layout applies it to Crashlytics + Analytics and, on a grant, logs it once collection is on.
    updateSettings({ diagnosticsConsent: granted ? 'granted' : 'denied' });
  }, []);
  const onDelete = useCallback(
    // Skipping only makes sense for a still-pending occurrence of a repeat.
    (item: HomeItem): DeleteIntent =>
      item.reminder.schedule.type === 'repeat' && item.occurrence.status === 'pending'
        ? 'askSkipOrDelete'
        : 'confirmDelete',
    [],
  );

  return {
    now,
    nextUp: home.nextUp,
    sections,
    isLoaded,
    isEmpty,
    openToday: openTodayCount(home, now),
    subtitle,
    onDone,
    onSnooze,
    onDelete,
    onSkip,
    onDeleteReminder,
    showConsentCard,
    answerConsent,
    showSignInCard,
    dismissSignInCard,
  };
}
