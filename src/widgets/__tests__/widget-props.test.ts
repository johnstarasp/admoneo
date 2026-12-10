import { getFixedT } from 'i18next';

import type { WidgetState } from '@/domain/widget-timeline';
import { initI18n } from '@/i18n';

import { APP_URL, COUNTDOWN_ACCENT, TIME_WIDTH_12H, TIME_WIDTH_24H, WIDGET_DARK, WIDGET_LIGHT } from '../constants';
import { countdownProps, nextRemindersProps, reminderUrl, widgetTimelineProps, type WidgetLocale } from '../widget-props';

const t = (y: number, m: number, d: number, h = 0, min = 0) => new Date(y, m - 1, d, h, min).getTime();
const now = t(2026, 12, 10, 12);

const en = (uses24h = true): WidgetLocale => ({ t: getFixedT('en'), lang: 'en', uses24h });
const el = (uses24h = true): WidgetLocale => ({ t: getFixedT('el'), lang: 'el', uses24h });

const r = (id: string, at: number, title = `Title ${id}`) => ({ reminderId: id, title, fireAt: at, repeat: false });

const state = (patch: Partial<WidgetState> = {}): WidgetState => ({
  next: null,
  upcomingToday: [],
  moreToday: 0,
  openToday: 0,
  ...patch,
});

beforeAll(() => initI18n('en'));

describe('nextRemindersProps', () => {
  it('shows Next up today with its time, the rows, the count and links to each reminder', () => {
    const a = r('a', t(2026, 12, 10, 13));
    const b = r('b', t(2026, 12, 10, 15, 30));
    const props = nextRemindersProps(state({ next: a, upcomingToday: [a, b], moreToday: 2, openToday: 5 }), now, en());
    expect(props).toMatchObject({
      url: 'reminderapp://reminder/a',
      next: { title: 'Title a', time: '13:00', url: 'reminderapp://reminder/a' },
      nextToday: true,
      rows: [
        { title: 'Title a', time: '13:00' },
        { title: 'Title b', time: '15:30' },
      ],
      more: '+2 more',
      count: 5,
      countLabel: '5 left today',
      countCaption: 'left today',
      todayShort: 'today',
      todayTitle: 'TODAY',
      nextUpLabel: 'NEXT UP',
      inline: '13:00 · Title a',
      timeWidth: TIME_WIDTH_24H,
      light: WIDGET_LIGHT,
      dark: WIDGET_DARK,
    });
  });

  it('uses the app’s 12-hour clock with a wider time column', () => {
    const a = r('a', t(2026, 12, 10, 13));
    const props = nextRemindersProps(state({ next: a, upcomingToday: [a], openToday: 1 }), now, en(false));
    expect(props.next?.time).toBe('1:00 PM');
    expect(props.timeWidth).toBe(TIME_WIDTH_12H);
  });

  it('is All clear on an empty day, opening Home', () => {
    const props = nextRemindersProps(state(), now, en());
    expect(props).toMatchObject({
      url: APP_URL,
      nextToday: false,
      inline: 'All clear',
      emptyTitle: 'All clear',
      emptyBody: 'Nothing left today',
      emptyIcon: 'checkmark.circle.fill',
      emptyTone: 'tint',
      countLabel: '0 left today',
    });
    expect(props).not.toHaveProperty('next');
    expect(props).not.toHaveProperty('more');
  });

  it('names tomorrow’s reminder when nothing is left today', () => {
    const tmr = r('tmr', t(2026, 12, 11, 9));
    const props = nextRemindersProps(state({ next: tmr }), now, en());
    expect(props.nextToday).toBe(false);
    expect(props.next?.time).toBe('Tomorrow 09:00');
    expect(props.emptyBody).toBe('Next: Tomorrow 09:00');
    expect(props.inline).toBe('Tomorrow 09:00 · Title tmr');
    expect(props.url).toBe('reminderapp://reminder/tmr');
  });

  it('flags overdue ones when only those remain today', () => {
    const props = nextRemindersProps(state({ openToday: 2 }), now, en());
    expect(props).toMatchObject({
      emptyTitle: '2 left today',
      emptyBody: 'Nothing else coming up today',
      emptyIcon: 'exclamationmark.circle.fill',
      emptyTone: 'overdue',
    });
  });

  it('speaks Greek with the app’s own words', () => {
    const a = r('a', t(2026, 12, 10, 13));
    const props = nextRemindersProps(state({ next: a, upcomingToday: [a], moreToday: 1, openToday: 2 }), now, el());
    expect(props).toMatchObject({
      countLabel: '2 ακόμη σήμερα',
      todayTitle: 'ΣΗΜΕΡΑ',
      nextUpLabel: 'ΕΠΟΜΕΝΟ', // capitals without accents
      more: '+1 ακόμη',
    });
    expect(nextRemindersProps(state(), now, el()).emptyTitle).toBe('Όλα εντάξει');
    expect(nextRemindersProps(state({ next: r('x', t(2026, 12, 11, 9)) }), now, el()).emptyBody).toBe(
      'Επόμενο: Αύριο 09:00',
    );
  });

  it('never holds a null (expo-widgets cannot pass one to native)', () => {
    const hasNull = (v: unknown): boolean =>
      v === null || (typeof v === 'object' && Object.values(v as object).some(hasNull));
    const a = r('a', t(2026, 12, 10, 13));
    for (const s of [state(), state({ openToday: 2 }), state({ next: a, upcomingToday: [a], moreToday: 3, openToday: 4 })]) {
      expect(hasNull(nextRemindersProps(s, now, en()))).toBe(false);
    }
    expect(hasNull(countdownProps({ title: 'x', fireAt: now + 1 }, now, en()))).toBe(false);
  });

  it('escapes ids in links', () => {
    expect(reminderUrl('a b/c')).toBe('reminderapp://reminder/a%20b%2Fc');
  });
});

describe('widgetTimelineProps', () => {
  it('dates each entry and builds its props from the entry’s own moment', () => {
    const tmr = r('tmr', t(2026, 12, 11, 9));
    const entries = widgetTimelineProps(
      [
        { at: now, state: state({ next: tmr }) },
        { at: t(2026, 12, 11, 0), state: state({ next: tmr, upcomingToday: [tmr], openToday: 1 }) },
      ],
      en(),
    );
    expect(entries.map((e) => e.date.getTime())).toEqual([now, t(2026, 12, 11, 0)]);
    // Seen from today it is "Tomorrow 09:00"; from its own day just "09:00".
    expect(entries.map((e) => e.props.next?.time)).toEqual(['Tomorrow 09:00', '09:00']);
  });
});

describe('countdownProps', () => {
  it('has the title, the time it counts down to, and its words', () => {
    expect(countdownProps({ title: 'Call mom', fireAt: t(2026, 12, 10, 12, 30) }, now, en())).toEqual({
      dark: WIDGET_DARK,
      accent: COUNTDOWN_ACCENT,
      title: 'Call mom',
      startedAt: now,
      fireAt: t(2026, 12, 10, 12, 30),
      at: 'at 12:30',
      inLabel: 'in',
      overline: 'REMINDER',
      due: 'It’s time',
    });
    expect(countdownProps({ title: 'x', fireAt: t(2026, 12, 10, 12, 30) }, now, el(false))).toMatchObject({
      at: 'στις 12:30 μ.μ.',
      inLabel: 'σε',
      overline: 'ΥΠΕΝΘΥΜΙΣΗ',
      due: 'Ήρθε η ώρα',
    });
  });

  it('never starts after the time it counts down to', () => {
    expect(countdownProps({ title: 'x', fireAt: now - 1 }, now, en()).startedAt).toBe(now - 1);
  });
});
