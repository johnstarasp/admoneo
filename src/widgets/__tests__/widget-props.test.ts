import { getFixedT } from 'i18next';

import type { WidgetReminder, WidgetState } from '@/domain/widget-timeline';
import { initI18n } from '@/i18n';
import { evaluateLayout, texts, widgetUrlOf } from '@test/support/widget-runtime';

import { APP_URL, COUNTDOWN_ACCENT, TIME_WIDTH_12H, TIME_WIDTH_24H, WIDGET_DARK, WIDGET_LIGHT } from '../constants';
import { NextRemindersWidget } from '../NextRemindersWidget';
import {
  countdownProps,
  nextRemindersProps,
  reminderUrl,
  widgetTimelineProps,
  type WidgetExtras,
  type WidgetLocale,
} from '../widget-props';

const t = (y: number, m: number, d: number, h = 0, min = 0) => new Date(y, m - 1, d, h, min).getTime();
const now = t(2026, 12, 10, 12);

const en = (uses24h = true): WidgetLocale => ({ t: getFixedT('en'), lang: 'en', uses24h });
const el = (uses24h = true): WidgetLocale => ({ t: getFixedT('el'), lang: 'el', uses24h });
const extras: WidgetExtras = { done: [], interactive: true };

const r = (id: string, at: number, title = `Title ${id}`, alarm = false): WidgetReminder => ({
  reminderId: id,
  occurrenceId: `${id}@${at}`,
  title,
  fireAt: at,
  repeat: false,
  alarm,
});

const state = (patch: Partial<WidgetState> = {}): WidgetState => {
  const upcomingToday = patch.upcomingToday ?? [];
  const openIds = patch.openIds ?? upcomingToday.map((x) => x.occurrenceId);
  return {
    next: upcomingToday[0] ?? patch.later ?? null,
    upcomingToday,
    moreToday: 0,
    openToday: openIds.length,
    openIds,
    later: null,
    ...patch,
  };
};

/** What the widget shows for `s` in `family`: the props built by the app, laid out as in the widget extension. */
const layout = evaluateLayout(NextRemindersWidget);
const shown = (s: WidgetState, widgetFamily: string, locale = en(), x = extras) =>
  texts(layout(nextRemindersProps(s, now, locale, x), { widgetFamily }));

beforeAll(() => initI18n('en'));

describe('nextRemindersProps', () => {
  it('hands over today’s reminders with their occurrence, time and link, what counts, and the words', () => {
    const a = r('a', t(2026, 12, 10, 13));
    const b = r('b', t(2026, 12, 10, 15, 30));
    const props = nextRemindersProps(
      state({ upcomingToday: [a, b], moreToday: 2, openIds: ['late@1', a.occurrenceId, b.occurrenceId] }),
      now,
      en(),
      { done: ['x@1'], interactive: true },
    );
    expect(props).toEqual({
      light: WIDGET_LIGHT,
      dark: WIDGET_DARK,
      homeUrl: APP_URL,
      today: [
        { id: a.occurrenceId, title: 'Title a', time: '13:00', url: 'reminderapp://reminder/a', doneable: true, at: a.fireAt },
        { id: b.occurrenceId, title: 'Title b', time: '15:30', url: 'reminderapp://reminder/b', doneable: true, at: b.fireAt },
      ],
      todayTotal: 4,
      open: ['late@1', a.occurrenceId, b.occurrenceId],
      done: ['x@1'],
      timeWidth: TIME_WIDTH_24H,
      countLabels: ['0 left today', '1 left today', '2 left today', '3 left today'],
      countCaption: 'left today',
      todayShort: 'today',
      todayTitle: 'TODAY',
      nextUpLabel: 'NEXT UP',
      allClear: 'All clear',
      nothingLeftToday: 'Nothing left today',
      nothingElseToday: 'Nothing else coming up today',
      nextLater: 'Next: {{when}}',
      more: '+{{count}} more',
      inline: '{{time}} · {{title}}',
      doneLabel: 'Done',
      siri: {
        next: 'Next: {{title}}, {{time}}. {{left}}',
        nextLater: 'Nothing left today. Next: {{title}}, {{time}}.',
        allClear: 'All clear. Nothing left today.',
        doneOk: 'Done: {{title}}.',
        doneNeedsApp: 'Open Admoneo to mark “{{title}}” done.',
        empty: 'Open Admoneo to see your reminders.',
      },
    });
  });

  it('shows Next up today with its time, the rows, the count, and opens the reminder', () => {
    const a = r('a', t(2026, 12, 10, 13));
    const b = r('b', t(2026, 12, 10, 15, 30));
    const s = state({ upcomingToday: [a, b], moreToday: 2, openIds: ['late@1', a.occurrenceId, b.occurrenceId] });
    expect(shown(s, 'systemSmall')).toEqual(['NEXT UP', 'Title a', '13:00', '3 left today']);
    expect(shown(s, 'systemMedium')).toEqual(['TODAY', '3', 'left today', '13:00', 'Title a', '15:30', 'Title b', '+2 more']);
    expect(shown(s, 'accessoryInline')).toEqual(['13:00 · Title a']);
    expect(widgetUrlOf(layout(nextRemindersProps(s, now, en(), extras), { widgetFamily: 'systemSmall' }))).toBe(
      'reminderapp://reminder/a',
    );
  });

  it('offers Done only where the widget can silence the reminder: a notification, no countdown, iOS 17+', () => {
    const plain = r('a', t(2026, 12, 10, 13));
    const alarm = r('b', t(2026, 12, 10, 14), 'Alarm', true);
    const counted = r('c', t(2026, 12, 10, 15));
    const s = state({ upcomingToday: [plain, alarm, counted] });
    const doneable = (x: WidgetExtras) => nextRemindersProps(s, now, en(), x).today.map((row) => row.doneable);
    expect(doneable({ done: [], interactive: true, countdown: counted.occurrenceId })).toEqual([true, false, false]);
    expect(doneable({ done: [], interactive: false })).toEqual([false, false, false]);
  });

  it('uses the app’s 12-hour clock with a wider time column', () => {
    const a = r('a', t(2026, 12, 10, 13));
    const props = nextRemindersProps(state({ upcomingToday: [a] }), now, en(false), extras);
    expect(props.today[0].time).toBe('1:00 PM');
    expect(props.timeWidth).toBe(TIME_WIDTH_12H);
  });

  it('is All clear on an empty day, opening Home', () => {
    expect(shown(state(), 'systemSmall')).toEqual(['All clear', 'Nothing left today']);
    expect(shown(state(), 'accessoryInline')).toEqual(['All clear']);
    expect(widgetUrlOf(layout(nextRemindersProps(state(), now, en(), extras), { widgetFamily: 'systemSmall' }))).toBe(
      APP_URL,
    );
  });

  it('names tomorrow’s reminder when nothing is left today', () => {
    const tmr = r('tmr', t(2026, 12, 11, 9));
    const s = state({ later: tmr });
    expect(nextRemindersProps(s, now, en(), extras).later?.time).toBe('Tomorrow 09:00');
    expect(shown(s, 'systemSmall')).toEqual(['All clear', 'Next: Tomorrow 09:00']);
    expect(shown(s, 'accessoryInline')).toEqual(['Tomorrow 09:00 · Title tmr']);
  });

  it('flags overdue ones when only those remain today', () => {
    expect(shown(state({ openIds: ['x@1', 'y@1'] }), 'systemSmall')).toEqual([
      '2 left today',
      'Nothing else coming up today',
    ]);
  });

  it('keeps reminders marked done on the widget out of a timeline written before the app applied them', () => {
    const a = r('a', t(2026, 12, 10, 13));
    const b = r('b', t(2026, 12, 10, 15, 30));
    const s = state({ upcomingToday: [a, b] });
    expect(shown(s, 'systemSmall', en(), { done: [a.occurrenceId], interactive: true })).toEqual([
      'NEXT UP',
      'Title b',
      '15:30',
      '1 left today',
    ]);
  });

  it('speaks Greek with the app’s own words', () => {
    const a = r('a', t(2026, 12, 10, 13));
    const b = r('b', t(2026, 12, 10, 14));
    const s = state({ upcomingToday: [a, b], moreToday: 1 });
    expect(shown(s, 'systemSmall', el())).toEqual(['ΕΠΟΜΕΝΟ', 'Title a', '13:00', '2 ακόμη σήμερα']); // no accents
    expect(shown(s, 'systemMedium', el())).toEqual(
      expect.arrayContaining(['ΣΗΜΕΡΑ', 'ακόμη σήμερα', '+1 ακόμη']),
    );
    expect(shown(state(), 'systemSmall', el())).toEqual(['Όλα εντάξει', 'Τίποτα άλλο για σήμερα']);
    expect(shown(state({ later: r('x', t(2026, 12, 11, 9)) }), 'systemSmall', el())).toEqual([
      'Όλα εντάξει',
      'Επόμενο: Αύριο 09:00',
    ]);
    expect(nextRemindersProps(state(), now, el(), extras).doneLabel).toBe('Έγινε');
    expect(nextRemindersProps(state(), now, el(), extras).siri.next).toBe('Επόμενη: {{title}}, {{time}}. {{left}}');
  });

  it('never holds a null (expo-widgets cannot pass one to native)', () => {
    const hasNull = (v: unknown): boolean =>
      v === null || (typeof v === 'object' && Object.values(v as object).some(hasNull));
    const a = r('a', t(2026, 12, 10, 13));
    for (const s of [state(), state({ openIds: ['x@1'] }), state({ upcomingToday: [a], moreToday: 3, later: a })]) {
      expect(hasNull(nextRemindersProps(s, now, en(), extras))).toBe(false);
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
        { at: now, state: state({ later: tmr }) },
        { at: t(2026, 12, 11, 0), state: state({ upcomingToday: [tmr] }) },
      ],
      en(),
      extras,
    );
    expect(entries.map((e) => e.date.getTime())).toEqual([now, t(2026, 12, 11, 0)]);
    // Seen from today it is "Tomorrow 09:00"; from its own day just "09:00".
    expect([entries[0].props.later?.time, entries[1].props.today[0].time]).toEqual(['Tomorrow 09:00', '09:00']);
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
