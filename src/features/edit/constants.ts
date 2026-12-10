import type { SaveBlock } from './use-edit-reminder-view-model';
import { TEXT_SCALE_CAPS } from '@/theme/useTextScale';
import type { SnoozeMinutes } from '@/domain/types';

export const SNOOZE_OPTIONS: readonly SnoozeMinutes[] = [5, 10, 15, 30];

/** Hints for blocks the user might not notice; an empty title or missing time is self-evident. */
export const BLOCK_HINTS: Partial<Record<SaveBlock, string>> = {
  pastTime: 'edit.hint.pastTime',
  noDays: 'edit.hint.noDays',
};

/** Focus the title even if the sheet never reports the end of its slide-in (it normally does in ~0.4 s). */
export const TITLE_FOCUS_FALLBACK_MS = 800;

/** Large-text top bar: Cancel and Add / Save grow like a title so both fit one row (Greek: Ακύρωση · Αποθήκευση). */
export const TOP_ACTION_SCALE_CAP = TEXT_SCALE_CAPS.title;

/** Quick add reads the title this long after typing stops. */
export const QUICK_PARSE_DEBOUNCE_MS = 150;
