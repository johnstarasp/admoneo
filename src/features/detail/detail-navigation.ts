import { router } from 'expo-router';

/** Back to where the user came from, or Home when the detail was opened directly (notification, alarm). */
export const goBack = (): void => {
  if (router.canGoBack()) router.back();
  else router.replace('/');
};

/**
 * Opens the reminder's note. When the detail was opened from that same note (`fromNoteId`), the note's
 * editor is already below in the stack, so go back to it instead of stacking a second editor whose
 * draft would overwrite (or lose) the first one's edits.
 */
export const openNote = (id: string, fromNoteId?: string) => {
  if (fromNoteId === id && router.canGoBack()) router.back();
  else router.push({ pathname: '/note/[id]', params: { id } });
};

export const editReminder = (id: string) => router.push({ pathname: '/reminder/[id]/edit', params: { id } });
