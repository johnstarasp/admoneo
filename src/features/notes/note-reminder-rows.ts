import type { TFunction } from 'i18next';

import type { Language } from '@/i18n';
import { formatDayHeader, formatTime } from '@/i18n/format';
import type { NoteReminder } from '@/services/reminder-service';
import type { ColorRole } from '@/theme';

import { NOTE_REMINDER_STATE_COLORS, NOTE_REMINDER_STATE_LABELS } from './constants';

/** One reminder made from a note, as its Reminders section shows it. */
export type NoteReminderRowData = { id: string; title: string; stateLabel: string; stateColor: ColorRole };

/** "Upcoming · Thu, Dec 10, 18:00", "Done · …", "Stopped", "Not scheduled": rows in the order given. */
export const noteReminderRows = (list: NoteReminder[], lang: Language, uses24h: boolean, t: TFunction): NoteReminderRowData[] =>
  list.map(({ reminder, state }) => {
    const label = t(NOTE_REMINDER_STATE_LABELS[state.kind]);
    const when =
      state.at === null ? null : t('detail.dayAt', { day: formatDayHeader(state.at, lang), time: formatTime(state.at, lang, uses24h) });
    return {
      id: reminder.id,
      title: reminder.title,
      stateLabel: when === null ? label : t('notes.reminderStateAt', { state: label, when }),
      stateColor: NOTE_REMINDER_STATE_COLORS[state.kind],
    };
  });
