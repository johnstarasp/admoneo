import Storage from 'expo-sqlite/kv-store';
import { getFixedT } from 'i18next';

import type { HomeItem } from '@/domain/home';
import { initI18n } from '@/i18n';
import { makeOccurrence, makeReminder } from '@test/support/fixtures';

import { WidgetSync } from '../widget-sync';
import { fakeBridge } from '@test/support/fake-widget-bridge';

const NOW = new Date(2026, 11, 10, 12).getTime();
const item = (id: string, at: number, title = id): HomeItem => ({
  reminder: makeReminder({ id, title, schedule: { type: 'once', dueAt: at } }),
  occurrence: makeOccurrence({ id: `${id}@${at}`, reminderId: id, scheduledAt: at, fireAt: at }),
});

describe('WidgetSync', () => {
  let now = NOW;
  let done: string[] = [];
  const make = (bridge = fakeBridge().bridge, buildId = '0.3.0 (5)') =>
    new WidgetSync({
      bridge,
      clock: () => now,
      buildId,
      locale: () => ({ t: getFixedT('en'), lang: 'en', uses24h: true }),
      extras: () => ({ done, interactive: true }),
    });

  beforeAll(() => initI18n('en'));
  beforeEach(() => {
    Storage.clear();
    now = NOW;
    done = [];
  });

  it('writes the timeline: an entry now and one at each reminder’s time', () => {
    const fake = fakeBridge();
    expect(make(fake.bridge).write([item('a', NOW + 3_600_000, 'Call mom')])).toBe(true);
    expect(fake.timelines).toHaveLength(1);
    expect(fake.timelines[0].map((e) => e.date.getTime())).toEqual([NOW, NOW + 3_600_000]);
    expect(fake.timelines[0][0].props.today[0].title).toBe('Call mom');
  });

  it('skips the write (and the WidgetKit reload) when nothing the widget shows changed, even minutes later', () => {
    const fake = fakeBridge();
    const sync = make(fake.bridge);
    const items = [item('a', NOW + 3_600_000)];
    sync.write(items);
    now = NOW + 5 * 60_000;
    expect(sync.write(items)).toBe(false);
    expect(fake.bridge.writeTimeline).toHaveBeenCalledTimes(1);
  });

  it('remembers the last write across launches', () => {
    const items = [item('a', NOW + 3_600_000)];
    make().write(items);
    const fake = fakeBridge();
    expect(make(fake.bridge).write(items)).toBe(false);
    expect(fake.bridge.writeTimeline).not.toHaveBeenCalled();
  });

  it('writes again when a reminder changes, and once for a new app build', () => {
    const fake = fakeBridge();
    const sync = make(fake.bridge);
    sync.write([item('a', NOW + 3_600_000)]);
    expect(sync.write([item('a', NOW + 3_600_000, 'Renamed')])).toBe(true);
    expect(make(fake.bridge, '0.3.0 (6)').write([item('a', NOW + 3_600_000, 'Renamed')])).toBe(true);
    expect(fake.bridge.writeTimeline).toHaveBeenCalledTimes(3);
  });

  it('writes again when the Done taps on the widget waiting for the app change, and carries them in every entry', () => {
    const fake = fakeBridge();
    const sync = make(fake.bridge);
    const items = [item('a', NOW + 3_600_000), item('b', NOW + 7_200_000)];
    sync.write(items);
    done = [`a@${NOW + 3_600_000}`];
    expect(sync.write(items)).toBe(true);
    expect(fake.timelines[1].every((e) => e.props.done.join() === done.join())).toBe(true);
    expect(sync.write(items)).toBe(false);
  });

  it('does nothing where widgets are not supported', () => {
    const fake = fakeBridge('none');
    expect(make(fake.bridge).write([item('a', NOW + 1)])).toBe(false);
    expect(fake.bridge.writeTimeline).not.toHaveBeenCalled();
    expect(fake.bridge.writeSnapshot).not.toHaveBeenCalled();
  });

  describe('Android (snapshot)', () => {
    it('writes one snapshot: entries at now and at each reminder’s time, valid until the plan ends', () => {
      const fake = fakeBridge('snapshot');
      expect(make(fake.bridge).write([item('a', NOW + 3_600_000, 'Call mom')])).toBe(true);
      expect(fake.bridge.writeTimeline).not.toHaveBeenCalled();
      const [snapshot] = fake.snapshots;
      expect(snapshot.entries.map((e) => e.at)).toEqual([NOW, NOW + 3_600_000]);
      expect(snapshot.entries[0].next).toEqual({ title: 'Call mom', time: '13:00', url: 'reminderapp://reminder/a' });
      expect(snapshot.entries[1].next).toBeUndefined();
      expect(snapshot.validUntil).toBeGreaterThan(NOW + 3_600_000);
    });

    it('skips an unchanged snapshot minutes later, and writes when a reminder changes', () => {
      const fake = fakeBridge('snapshot');
      const sync = make(fake.bridge);
      sync.write([item('a', NOW + 3_600_000)]);
      now = NOW + 5 * 60_000;
      expect(sync.write([item('a', NOW + 3_600_000)])).toBe(false);
      expect(sync.write([item('a', NOW + 3_600_000, 'Renamed')])).toBe(true);
      expect(fake.bridge.writeSnapshot).toHaveBeenCalledTimes(2);
    });

    it('retries after a refused write', () => {
      const fake = fakeBridge('snapshot');
      (fake.bridge.writeSnapshot as jest.Mock).mockImplementationOnce(() => {
        throw new Error('module missing');
      });
      const sync = make(fake.bridge);
      expect(sync.write([item('a', NOW + 1)])).toBe(false);
      expect(sync.write([item('a', NOW + 1)])).toBe(true);
    });
  });

  it('never throws when the extension refuses the timeline', () => {
    const fake = fakeBridge();
    (fake.bridge.writeTimeline as jest.Mock).mockImplementation(() => {
      throw new Error('no layout');
    });
    expect(make(fake.bridge).write([item('a', NOW + 1)])).toBe(false);
  });
});
