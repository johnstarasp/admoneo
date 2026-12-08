import type { Scheme } from '@/theme/colors';

/** Status bar content is dark on the light scheme and light on the dark one. */
export const statusBarStyleFor = (scheme: Scheme): 'light' | 'dark' => (scheme === 'dark' ? 'light' : 'dark');
