import { useCallback, useMemo } from 'react';

import { useLiveQuery } from '@/data/use-live-query';
import { useT } from '@/i18n';
import { useLocale } from '@/i18n/use-locale';
import { useServices } from '@/services/app-services';

import { noteReminderRows } from '../note-reminder-rows';
import { openReminder } from '../notes-navigation';
import { NoteRemindersSection } from './NoteRemindersSection';

type NoteRemindersSectionContainerProps = { noteId: string };

/** Loads the note's reminders (live: any reminder or note change reloads them) and labels their states. */
export const NoteRemindersSectionContainer = ({ noteId }: NoteRemindersSectionContainerProps) => {
  const { service } = useServices();
  const t = useT();
  const { lang, uses24h } = useLocale();
  const load = useCallback(() => service.loadNoteReminders(noteId), [service, noteId]);
  const { data } = useLiveQuery(load);
  const rows = useMemo(() => noteReminderRows(data ?? [], lang, uses24h, t), [data, lang, uses24h, t]);
  const open = useCallback((id: string) => openReminder(id, noteId), [noteId]);
  return <NoteRemindersSection rows={rows} onOpenReminder={open} />;
};
