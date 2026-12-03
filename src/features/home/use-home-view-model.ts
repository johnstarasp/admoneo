import { useCallback, useMemo } from 'react';

import { useLiveQuery } from '@/data/use-live-query';
import { addDays, buildHome, type HomeItem } from '@/domain/home';
import { useNow } from '@/hooks/use-now';
import { useT } from '@/i18n';
import { formatDayHeader } from '@/i18n/format';
import { useLocale } from '@/i18n/use-locale';
import { useServices } from '@/services/app-services';
import { telemetry } from '@/services/telemetry';

export type HomeSectionKey = 'today' | 'tomorrow' | 'later';
export type HomeSection = { key: HomeSectionKey; items: HomeItem[] };
/** What the screen must ask before deleting: a plain confirm, or "skip this one / delete reminder". */
export type DeleteIntent = 'confirmDelete' | 'askSkipOrDelete';

export type HomeViewModel = {
  /** Minute-granular clock the lists were built with. */
  now: number;
  nextUp: HomeItem | null;
  sections: HomeSection[];
  /** False until the first load resolves, so the empty state never flashes. */
  isLoaded: boolean;
  isEmpty: boolean;
  subtitle: string;
  onDone: (occId: string) => void;
  onSnooze: (occId: string) => void;
  onDelete: (item: HomeItem) => DeleteIntent;
  onSkip: (occId: string) => void;
  onDeleteReminder: (id: string) => void;
};

const SECTION_KEYS: readonly HomeSectionKey[] = ['today', 'tomorrow', 'later'];

export function useHomeViewModel(): HomeViewModel {
  const { service } = useServices();
  const t = useT();
  const { lang } = useLocale();
  const now = useNow(60_000);

  const load = useCallback(() => service.loadHomeItems(), [service]);
  const { data, error } = useLiveQuery(load);

  const home = useMemo(() => buildHome(data ?? [], now), [data, now]);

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

  const run = useCallback((op: string, action: () => Promise<void>) => {
    // UI → service boundary: failures are reported; the list keeps its last good state.
    action().catch((e: unknown) => telemetry.captureException(e, { op }));
  }, []);

  const onDone = useCallback((occId: string) => run('home.done', () => service.markDone(occId)), [run, service]);
  const onSnooze = useCallback((occId: string) => run('home.snooze', () => service.snooze(occId)), [run, service]);
  const onSkip = useCallback((occId: string) => run('home.skip', () => service.skip(occId)), [run, service]);
  const onDeleteReminder = useCallback(
    (id: string) => run('home.delete', () => service.deleteReminder(id)),
    [run, service],
  );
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
    subtitle,
    onDone,
    onSnooze,
    onDelete,
    onSkip,
    onDeleteReminder,
  };
}
