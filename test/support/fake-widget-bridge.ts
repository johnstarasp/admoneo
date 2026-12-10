import type { NativeBridge, TimelineEntry } from '@/services/widgets/native-bridge';
import type { AndroidWidgetSnapshot, CountdownProps } from '@/widgets/types';

/**
 * A stand-in for the native widgets: records timelines (iOS) and snapshots (Android) and keeps a list of running
 * countdowns. iOS by default; `fakeBridge('snapshot')` is Android (widgets, no Live Activities).
 */
export const fakeBridge = (widgets: NativeBridge['widgets'] = 'timeline') => {
  const timelines: TimelineEntry[][] = [];
  const snapshots: AndroidWidgetSnapshot[] = [];
  const running = new Map<string, { props: CountdownProps; url: string; staleDate: Date }>();
  let nextId = 1;
  let refuseStart = false;
  const bridge: NativeBridge = {
    widgets,
    countdowns: widgets === 'timeline',
    writeTimeline: jest.fn((entries: TimelineEntry[]) => void timelines.push(entries)),
    writeSnapshot: jest.fn((snapshot: AndroidWidgetSnapshot) => void snapshots.push(snapshot)),
    startCountdown: jest.fn((props: CountdownProps, url: string, staleDate: Date) => {
      if (refuseStart) throw new Error('refused');
      const id = `act-${nextId++}`;
      running.set(id, { props, url, staleDate });
      return id;
    }),
    updateCountdown: jest.fn(async (id: string, props: CountdownProps) => {
      const a = running.get(id);
      if (a) running.set(id, { ...a, props });
    }),
    endCountdown: jest.fn(async (id: string) => void running.delete(id)),
    runningCountdownIds: jest.fn(() => [...running.keys()]),
  };
  return {
    bridge,
    timelines,
    snapshots,
    running,
    /** The user swipes a countdown away. */
    dismiss: (id: string) => running.delete(id),
    refuse: (value: boolean) => {
      refuseStart = value;
    },
  };
};
