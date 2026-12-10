import type { LiveActivityFactory, Widget } from 'expo-widgets';
import { Platform } from 'react-native';

import { registerReminderCountdown } from '@/widgets/reminder-countdown';
import { registerNextRemindersWidget } from '@/widgets/next-reminders';
import type { CountdownProps, NextRemindersProps } from '@/widgets/types';

import type { NativeBridge } from './native-bridge';

export type { NativeBridge, TimelineEntry } from './native-bridge';

/** ActivityKit needs iOS 16.2 for the start/update API expo-widgets uses. */
const MIN_LIVE_ACTIVITY_IOS = 16.2;

// Registered on first use, not at launch: registering hands the layouts (a few KB of text) to the extension.
// A failure throws to the caller (every caller catches), and the next use tries again.
let widget: Widget<NextRemindersProps> | null = null;
let countdown: LiveActivityFactory<CountdownProps> | null = null;
const getWidget = () => (widget ??= registerNextRemindersWidget());
const getCountdown = () => (countdown ??= registerReminderCountdown());

/** Same gate as before Android widgets existed: widgets and countdowns together, from iOS 16.2. */
const live = parseFloat(String(Platform.Version)) >= MIN_LIVE_ACTIVITY_IOS;

const instance = (id: string) => getCountdown().getInstances().find((a) => a.getId() === id) ?? null;

export const nativeBridge: NativeBridge = {
  widgets: live ? 'timeline' : 'none',
  countdowns: live,
  writeSnapshot: () => undefined,
  writeTimeline: (entries) => getWidget().updateTimeline(entries),
  startCountdown: (props, url, staleDate) => getCountdown().start(props, url, staleDate).getId(),
  updateCountdown: async (id, props, staleDate) => {
    await instance(id)?.update(props, staleDate);
  },
  endCountdown: async (id) => {
    await instance(id)?.end('immediate');
  },
  runningCountdownIds: () => getCountdown().getInstances().map((a) => a.getId()),
};
