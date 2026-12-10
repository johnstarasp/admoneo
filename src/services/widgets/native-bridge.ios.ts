import type { LiveActivityFactory, Widget } from 'expo-widgets';
import { Platform } from 'react-native';

import type { CountdownProps, NextRemindersProps } from '@/widgets/types';

import type { NativeBridge } from './native-bridge';

export type { NativeBridge, TimelineEntry } from './native-bridge';

/** ActivityKit needs iOS 16.2 for the start/update API expo-widgets uses. */
const MIN_LIVE_ACTIVITY_IOS = 16.2;

// Loaded on first use, not at launch: registering hands the layouts (a few KB of text) to the extension.
let widget: Widget<NextRemindersProps> | null = null;
let countdown: LiveActivityFactory<CountdownProps> | null = null;
/* eslint-disable @typescript-eslint/no-require-imports */
const getWidget = () => (widget ??= require('@/widgets/next-reminders').default as Widget<NextRemindersProps>);
const getCountdown = () =>
  (countdown ??= require('@/widgets/reminder-countdown').default as LiveActivityFactory<CountdownProps>);
/* eslint-enable @typescript-eslint/no-require-imports */

const instance = (id: string) => getCountdown().getInstances().find((a) => a.getId() === id) ?? null;

export const nativeBridge: NativeBridge = {
  supported: parseFloat(String(Platform.Version)) >= MIN_LIVE_ACTIVITY_IOS,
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
