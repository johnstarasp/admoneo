import { router } from 'expo-router';

export const openNote = (id: string) => router.push({ pathname: '/note/[id]', params: { id } });
export const openNewReminderFromNote = (noteId: string) =>
  router.push({ pathname: '/reminder/new', params: { noteId } });
export const openReminder = (id: string) => router.push({ pathname: '/reminder/[id]', params: { id } });
export const openCategories = () => router.push('/categories');
export const closeNote = () => router.back();
