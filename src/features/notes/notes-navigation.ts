import { router } from 'expo-router';

export const openNote = (id: string) => router.push({ pathname: '/note/[id]', params: { id } });
export const openCategories = () => router.push('/categories');
export const closeNote = () => router.back();
