import type { NativeBridge, TimelineEntry } from '@/services/widgets/native-bridge';
import type { CountdownProps } from '@/widgets/types';

/** A stand-in for the widget extension: records timelines and keeps a list of running countdowns. */
export const fakeBridge = () => {
  const timelines: TimelineEntry[][] = [];
  const running = new Map<string, { props: CountdownProps; url: string; staleDate: Date }>();
  let nextId = 1;
  let refuseStart = false;
  const bridge: NativeBridge = {
    supported: true,
    writeTimeline: jest.fn((entries: TimelineEntry[]) => void timelines.push(entries)),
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
    running,
    /** The user swipes a countdown away. */
    dismiss: (id: string) => running.delete(id),
    refuse: (value: boolean) => {
      refuseStart = value;
    },
  };
};
