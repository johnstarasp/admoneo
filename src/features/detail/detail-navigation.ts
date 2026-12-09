import { router } from 'expo-router';

/** Back to where the user came from, or Home when the detail was opened directly (notification, alarm). */
export const goBack = (): void => {
  if (router.canGoBack()) router.back();
  else router.replace('/');
};

export const openNote = (id: string) => router.push({ pathname: '/note/[id]', params: { id } });

export const editReminder = (id: string) => router.push({ pathname: '/reminder/[id]/edit', params: { id } });
