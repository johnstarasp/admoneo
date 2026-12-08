import type { MarkRect } from './launch-store';

/**
 * How the logo leaves: it glides into the Home header only when Home is the visible screen and its brand
 * mark has been measured; otherwise (e.g. opened on a reminder from a notification or alarm) it fades.
 */
export const chooseLaunchExit = (onHome: boolean, mark: MarkRect): 'glide' | 'fade' =>
  onHome && mark.width > 0 && mark.height > 0 ? 'glide' : 'fade';
