import type { CountdownProps, NextRemindersProps } from '@/widgets/types';

/** One WidgetKit timeline entry. */
export type TimelineEntry = { date: Date; props: NextRemindersProps };

/**
 * The only door to the widget extension (WidgetKit + ActivityKit through expo-widgets). Everything else in the
 * widget code is plain TypeScript. This file is the no-op used where there are no widgets (Android, web); iOS uses
 * native-bridge.ios.ts.
 */
export type NativeBridge = {
  /** Widgets and Live Activities exist on this platform. */
  supported: boolean;
  /** Replaces the widget's timeline and asks WidgetKit to reload it (one reload per call). */
  writeTimeline: (entries: TimelineEntry[]) => void;
  /** Starts a Live Activity; returns its id. Throws when iOS refuses (Live Activities off, app in background). */
  startCountdown: (props: CountdownProps, url: string, staleDate: Date) => string;
  updateCountdown: (id: string, props: CountdownProps, staleDate: Date) => Promise<void>;
  /** Ends it and removes it from the Lock Screen at once. */
  endCountdown: (id: string) => Promise<void>;
  /** Ids of this app's countdowns iOS still shows (the user may have swiped one away). */
  runningCountdownIds: () => string[];
};

export const nativeBridge: NativeBridge = {
  supported: false,
  writeTimeline: () => undefined,
  startCountdown: () => {
    throw new Error('Live Activities are not supported on this platform');
  },
  updateCountdown: () => Promise.resolve(),
  endCountdown: () => Promise.resolve(),
  runningCountdownIds: () => [],
};
