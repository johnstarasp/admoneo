import { router } from 'expo-router';

import type { HomeItem } from '@/domain/home';

export const openReminder = (item: HomeItem) =>
  router.push({ pathname: '/reminder/[id]', params: { id: item.reminder.id } });
export const editReminder = (id: string) => router.push({ pathname: '/reminder/[id]/edit', params: { id } });
export const addReminder = () => router.push('/reminder/new');
/** Switches to the Settings tab (navigate, not push: never a second Settings over the tabs). */
export const openSettings = () => router.navigate('/settings');
