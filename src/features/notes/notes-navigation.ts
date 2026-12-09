import { router } from 'expo-router';

export const openNote = (id: string) => router.push({ pathname: '/note/[id]', params: { id } });
/** A new note, not stored until Save; it starts in `categoryId` (none when null). */
export const openNewNote = (categoryId: string | null) =>
  router.push({ pathname: '/note/new', params: categoryId === null ? {} : { categoryId } });
export const openNewReminderFromNote = (noteId: string) =>
  router.push({ pathname: '/reminder/new', params: { noteId } });
/** `fromNoteId` tells the detail which note it was opened from, so its "From note" row goes back instead of stacking a second editor. */
export const openReminder = (id: string, fromNoteId: string) =>
  router.push({ pathname: '/reminder/[id]', params: { id, fromNoteId } });
export const openCategories = () => router.push('/categories');
export const closeNote = () => router.back();
