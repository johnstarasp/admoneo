import { getFixedT } from 'i18next';

import type { WidgetState } from '@/domain/widget-timeline';
import { initI18n } from '@/i18n';

import { androidWidgetSnapshot } from '../android-widget-props';
import { ANDROID_SNAPSHOT_VERSION } from '../constants';
import type { WidgetLocale } from '../widget-props';

const t = (y: number, m: number, d: number, h = 0, min = 0) => new Date(y, m - 1, d, h, min).getTime();
const now = t(2026, 12, 10, 12);

const en = (uses24h = true): WidgetLocale => ({ t: getFixedT('en'), lang: 'en', uses24h });
const el = (): WidgetLocale => ({ t: getFixedT('el'), lang: 'el', uses24h: true });

const r = (id: string, at: number, title = `Title ${id}`) => ({ reminderId: id, title, fireAt: at, repeat: false });
const state = (patch: Partial<WidgetState> = {}): WidgetState => ({
  next: null,
  upcomingToday: [],
  moreToday: 0,
  openToday: 0,
  ...patch,
});

beforeAll(() => initI18n('en'));

describe('androidWidgetSnapshot', () => {
  it('has one entry per timeline entry, with the same strings and links as the iOS widget', () => {
    const a = r('a', t(2026, 12, 10, 13));
    const b = r('b', t(2026, 12, 10, 15, 30));
    const snapshot = androidWidgetSnapshot(
      {
        entries: [
          { at: now, state: state({ next: a, upcomingToday: [a, b], moreToday: 2, openToday: 5 }) },
          { at: a.fireAt, state: state({ next: b, upcomingToday: [b], openToday: 5 }) },
        ],
        validUntil: t(2026, 12, 12),
      },
      en(),
    );
    expect(snapshot).toMatchObject({
      v: ANDROID_SNAPSHOT_VERSION,
      validUntil: t(2026, 12, 12),
      nextUpLabel: 'Next up',
      todayTitle: 'Today',
      staleTitle: 'Admoneo',
      staleBody: 'Open the app to see what’s next',
    });
    expect(snapshot.entries[0]).toEqual({
      at: now,
      url: 'reminderapp://reminder/a',
      next: { title: 'Title a', time: '13:00', url: 'reminderapp://reminder/a' },
      nextToday: true,
      rows: [
        { title: 'Title a', time: '13:00', url: 'reminderapp://reminder/a' },
        { title: 'Title b', time: '15:30', url: 'reminderapp://reminder/b' },
      ],
      more: '+2 more',
      countLabel: '5 left today',
      emptyTitle: 'All clear',
      emptyBody: 'Next: 13:00',
      emptyTone: 'tint',
    });
    expect(snapshot.entries[1]).toMatchObject({ at: a.fireAt, url: 'reminderapp://reminder/b' });
    expect(snapshot.entries[1]).not.toHaveProperty('more');
  });

  it('has no null anywhere (absent values are missing keys)', () => {
    const snapshot = androidWidgetSnapshot({ entries: [{ at: now, state: state() }], validUntil: now + 1 }, en());
    expect(JSON.stringify(snapshot)).not.toContain('null');
    expect(snapshot.entries[0]).not.toHaveProperty('next');
    expect(snapshot.entries[0]).toMatchObject({ url: 'reminderapp://', emptyTitle: 'All clear', emptyTone: 'tint' });
  });

  it('marks the empty state as overdue when only overdue reminders are left today', () => {
    const snapshot = androidWidgetSnapshot({ entries: [{ at: now, state: state({ openToday: 2 }) }], validUntil: now + 1 }, en());
    expect(snapshot.entries[0]).toMatchObject({ emptyTitle: '2 left today', emptyTone: 'overdue' });
  });

  it('follows the app’s clock and language', () => {
    const a = r('a', t(2026, 12, 10, 13));
    const plan = { entries: [{ at: now, state: state({ next: a, upcomingToday: [a], openToday: 1 }) }], validUntil: now + 1 };
    expect(androidWidgetSnapshot(plan, en(false)).entries[0].next?.time).toBe('1:00 PM');
    const greek = androidWidgetSnapshot(plan, el());
    expect(greek).toMatchObject({ nextUpLabel: 'Επόμενο', todayTitle: 'Σήμερα' });
    expect(greek.entries[0].countLabel).toBe('1 ακόμη σήμερα');
  });
});
