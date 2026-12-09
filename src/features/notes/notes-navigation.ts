import { router } from 'expo-router';

export const openNote = (id: string) => router.push({ pathname: '/note/[id]', params: { id } });
export const openNewReminderFromNote = (noteId: string) =>
  router.push({ pathname: '/reminder/new', params: { noteId } });
/** `fromNoteId` tells the detail which note it was opened from, so its "From note" row goes back instead of stacking a second editor. */
export const openReminder = (id: string, fromNoteId: string) =>
  router.push({ pathname: '/reminder/[id]', params: { id, fromNoteId } });
export const openCategories = () => router.push('/categories');
export const closeNote = () => router.back();
