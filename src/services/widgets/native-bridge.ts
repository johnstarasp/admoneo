import type { AndroidWidgetSnapshot, CountdownProps, NextRemindersProps } from '@/widgets/types';

/** One WidgetKit timeline entry. */
export type TimelineEntry = { date: Date; props: NextRemindersProps };

/**
 * How this platform's home screen widgets take their data: a WidgetKit timeline (iOS, through expo-widgets), a
 * snapshot the native widget reads by itself (Android, modules/home-widgets), or nothing (web).
 */
export type WidgetKind = 'timeline' | 'snapshot' | 'none';

/**
 * The only door to the native widgets (WidgetKit + ActivityKit through expo-widgets on iOS, the home-widgets module
 * on Android). Everything else in the widget code is plain TypeScript. This file is the no-op used where there are
 * no widgets (web); iOS uses native-bridge.ios.ts and Android native-bridge.android.ts.
 */
export type NativeBridge = {
  widgets: WidgetKind;
  /** Live Activities (the Lock Screen countdown) exist on this platform. */
  countdowns: boolean;
  /** iOS: replaces the widget's timeline and asks WidgetKit to reload it (one reload per call). */
  writeTimeline: (entries: TimelineEntry[]) => void;
  /** Android: replaces the widgets' snapshot and redraws the widgets on the home screen (if any). */
  writeSnapshot: (snapshot: AndroidWidgetSnapshot) => void;
  /** Starts a Live Activity; returns its id. Throws when iOS refuses (Live Activities off, app in background). */
  startCountdown: (props: CountdownProps, url: string, staleDate: Date) => string;
  updateCountdown: (id: string, props: CountdownProps, staleDate: Date) => Promise<void>;
  /** Ends it and removes it from the Lock Screen at once. */
  endCountdown: (id: string) => Promise<void>;
  /** Ids of this app's countdowns iOS still shows (the user may have swiped one away). */
  runningCountdownIds: () => string[];
};

/** The parts of a bridge for a platform without Live Activities. */
export const noCountdowns = {
  countdowns: false,
  startCountdown: () => {
    throw new Error('Live Activities are not supported on this platform');
  },
  updateCountdown: () => Promise.resolve(),
  endCountdown: () => Promise.resolve(),
  runningCountdownIds: () => [],
} satisfies Partial<NativeBridge>;

export const nativeBridge: NativeBridge = {
  widgets: 'none',
  writeTimeline: () => undefined,
  writeSnapshot: () => undefined,
  ...noCountdowns,
};
