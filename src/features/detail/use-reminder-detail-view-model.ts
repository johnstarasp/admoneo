import { useCallback, useEffect, useMemo, useRef } from 'react';

import { useLiveQuery } from '@/data/use-live-query';
import { useNow } from '@/hooks/use-now';
import { nextPendingBySlot } from '@/domain/next-occurrence';
import { displayTitle } from '@/domain/notes';
import type { Occurrence, Reminder } from '@/domain/types';
import type { DeleteIntent } from '@/features/home/use-home-view-model';
import { useT } from '@/i18n';
import { useLocale } from '@/i18n/use-locale';
import { analytics } from '@/services/analytics';
import { useServices } from '@/services/app-services';
import { useRunningCountdown } from '@/services/widgets/countdown-store';
import { telemetry } from '@/services/telemetry';

import { scheduleLabel } from './schedule-label';

const RECENT_LIMIT = 20;

export type ReminderDetailViewModel = {
  /** False until the first load resolves, so not-found never flashes. */
  isLoaded: boolean;
  reminder: Reminder | null;
  /** The note this reminder was made from; null when none, or when that note is missing or deleted. */
  fromNote: FromNote | null;
  scheduleLabel: string;
  /** Last 20 non-pending occurrences, newest first. */
  recent: Occurrence[];
  pending: Occurrence | null;
  /** The occurrence Stop repeating keeps: the next one by slot (a snoozed one counts at its slot). */
  stopKeeps: Occurrence | null;
  /** The pending occurrence's time has already passed. */
  isOverdue: boolean;
  isStopped: boolean;
  /** A still-active repeating series can be stopped. */
  canStop: boolean;
  onDone: () => void;
  onSkip: () => void;
  onStopRepeating: () => void;
  onDelete: () => DeleteIntent;
  onDeleteReminder: () => void;
  /** "Countdown on Lock Screen" can be offered: iOS, and the reminder has a pending occurrence still ahead. */
  canCountdown: boolean;
  /** This reminder's countdown is on the Lock Screen now (the action then reads "Stop countdown"). */
  isCountingDown: boolean;
  /** Starts the countdown; resolves false when iOS refused it (Live Activities off). */
  onStartCountdown: () => Promise<boolean>;
  onStopCountdown: () => void;
};

export type FromNote = { id: string; title: string };

type Detail = { reminder: Reminder | null; occurrences: Occurrence[]; fromNote: FromNote | null };

/**
 * @param onGone called when a reminder that was on screen no longer exists (e.g. deleted here),
 *   so the screen can navigate back.
 */
export function useReminderDetailViewModel(id: string, onGone?: () => void): ReminderDetailViewModel {
  const { service, notes, countdown } = useServices();
  const running = useRunningCountdown();
  const t = useT();
  const { lang, uses24h } = useLocale();
  const now = useNow(60_000);

  const load = useCallback(async (): Promise<Detail> => {
    const reminder = await service.get(id);
    const occurrences = reminder ? await service.loadReminderOccurrences(id) : [];
    // A link to a deleted note reads as no link; an archived note still counts. A failed read only
    // hides the row: the reminder still shows.
    const noteId = reminder?.noteId ?? null;
    const note = noteId
      ? await notes.getNote(noteId).catch((e: unknown) => {
          telemetry.captureException(e, { op: 'detail.fromNote' });
          return null;
        })
      : null;
    const fromNote = note ? { id: note.id, title: displayTitle(note) } : null;
    return { reminder, occurrences, fromNote };
  }, [service, notes, id]);
  const { data } = useLiveQuery(load);

  const reminder = data?.reminder ?? null;
  const isLoaded = data !== undefined;

  const wasShown = useRef(false);
  useEffect(() => {
    if (reminder) wasShown.current = true;
    else if (isLoaded && wasShown.current) onGone?.();
  }, [reminder, isLoaded, onGone]);

  const { pending, stopKeeps, recent } = useMemo(() => {
    const all = data?.occurrences ?? [];
    return {
      pending: all.filter((o) => o.status === 'pending').sort((a, b) => a.fireAt - b.fireAt)[0] ?? null,
      stopKeeps: nextPendingBySlot(all),
      recent: all
        .filter((o) => o.status !== 'pending')
        .sort((a, b) => b.scheduledAt - a.scheduledAt)
        .slice(0, RECENT_LIMIT),
    };
  }, [data]);

  const label = useMemo(
    () => (reminder ? scheduleLabel(reminder.schedule, lang, uses24h, t) : ''),
    [reminder, lang, uses24h, t],
  );

  const run = useCallback((op: string, action: () => Promise<unknown>, track: () => void) => {
    // UI → service boundary: failures are reported; the screen keeps its last good state. Only a
    // completed action is counted.
    action().then(track, (e: unknown) => telemetry.captureException(e, { op }));
  }, []);

  const isRepeat = reminder?.schedule.type === 'repeat';
  const pendingId = pending?.id ?? null;
  const onDone = useCallback(() => {
    if (pendingId) {
      run('detail.done', () => service.markDone(pendingId), () => analytics.event('reminder_done', { source: 'detail' }));
    }
  }, [run, service, pendingId]);
  const onSkip = useCallback(() => {
    if (pendingId) run('detail.skip', () => service.skip(pendingId), () => analytics.event('occurrence_skipped'));
  }, [run, service, pendingId]);
  const onStopRepeating = useCallback(
    () => run('detail.stop', () => service.stopRepeating(id), () => analytics.event('repeat_stopped')),
    [run, service, id],
  );
  const onDeleteReminder = useCallback(() => {
    const repeat = isRepeat ? 1 : 0;
    run('detail.delete', () => service.deleteReminder(id), () => analytics.event('reminder_deleted', { repeat }));
  }, [run, service, id, isRepeat]);

  const onDelete = useCallback(
    (): DeleteIntent => (isRepeat && pendingId ? 'askSkipOrDelete' : 'confirmDelete'),
    [isRepeat, pendingId],
  );

  const onStartCountdown = useCallback(
    () =>
      countdown.start(id).catch((e: unknown) => {
        telemetry.captureException(e, { op: 'detail.countdown' });
        return false;
      }),
    [countdown, id],
  );
  const onStopCountdown = useCallback(() => {
    countdown.stop().catch((e: unknown) => telemetry.captureException(e, { op: 'detail.countdownStop' }));
  }, [countdown]);
  const isCountingDown = running !== null && running.reminderId === id;

  return {
    isLoaded,
    reminder,
    fromNote: data?.fromNote ?? null,
    scheduleLabel: label,
    recent,
    pending,
    stopKeeps,
    isOverdue: pending !== null && pending.fireAt <= now,
    isStopped: reminder?.status === 'stopped',
    canStop: isRepeat && reminder?.status === 'active',
    onDone,
    onSkip,
    onStopRepeating,
    onDelete,
    onDeleteReminder,
    canCountdown:
      countdown.supported && reminder?.status === 'active' && pending !== null && pending.fireAt > now,
    isCountingDown,
    onStartCountdown,
    onStopCountdown,
  };
}
