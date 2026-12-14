import { evaluateLayout as evaluate, findAll, texts, widgetUrlOf } from '@test/support/widget-runtime';

import { COUNTDOWN_ACCENT, INITIAL_WIDGET_PROPS, WIDGET_DARK } from '../constants';
import { NextRemindersWidget } from '../NextRemindersWidget';
import { ReminderCountdownActivity } from '../ReminderCountdownActivity';
import type { CountdownProps, NextRemindersProps, WidgetRow } from '../types';

const row = (id: string, time: string, title = `Title ${id}`, doneable = true): WidgetRow => ({
  id: `${id}@1`,
  title,
  time,
  url: `reminderapp://reminder/${id}`,
  doneable,
  at: 0,
});

const a = row('a', '13:00', 'Call mom');
const b = row('b', '15:30', 'Pick up the parcel');
const c = row('c', '17:00');
const d = row('d', '18:00');

const widgetProps: NextRemindersProps = {
  ...INITIAL_WIDGET_PROPS,
  today: [a, b, c, d],
  todayTotal: 5,
  open: ['late@1', a.id, b.id, c.id, d.id],
  countLabels: ['0 left today', '1 left today', '2 left today', '3 left today', '4 left today', '5 left today'],
};
delete widgetProps.localize; // the app’s props are translated already

describe('NextRemindersWidget layout', () => {
  const layout = evaluate(NextRemindersWidget);
  const families = ['systemSmall', 'systemMedium', 'accessoryRectangular', 'accessoryCircular', 'accessoryInline'];
  const show = (props: NextRemindersProps, widgetFamily: string) => texts(layout(props, { widgetFamily }));

  it('is compiled to text for the widget runtime', () => {
    expect(typeof NextRemindersWidget).toBe('string');
  });

  it.each(families)('%s renders with reminders, in light and dark', (widgetFamily) => {
    for (const colorScheme of ['light', 'dark']) {
      expect(layout(widgetProps, { widgetFamily, colorScheme })).toBeTruthy();
    }
  });

  it.each(families)('%s renders the All clear state', (widgetFamily) => {
    expect(layout(INITIAL_WIDGET_PROPS, { widgetFamily, colorScheme: 'light' })).toBeTruthy();
  });

  it('shows Next up on Small, today’s rows on Medium and the line on the Lock Screen', () => {
    expect(show(widgetProps, 'systemSmall')).toEqual(['NEXT UP', 'Call mom', '13:00', '5 left today']);
    expect(show(widgetProps, 'systemMedium')).toEqual([
      'TODAY',
      '5',
      'left today',
      '13:00',
      'Call mom',
      '15:30',
      'Pick up the parcel',
      '17:00',
      'Title c',
      '+2 more',
    ]);
    expect(show(widgetProps, 'accessoryInline')).toEqual(['13:00 · Call mom']);
    expect(show(widgetProps, 'accessoryCircular')).toEqual(['5', 'today']);
    expect(show(INITIAL_WIDGET_PROPS, 'systemSmall')).toEqual(['All clear', 'Nothing left today']);
  });

  it('opens Next up’s reminder, or Home when nothing is ahead', () => {
    expect(widgetUrlOf(layout(widgetProps, { widgetFamily: 'systemSmall' }))).toBe(a.url);
    expect(widgetUrlOf(layout(INITIAL_WIDGET_PROPS, { widgetFamily: 'systemSmall' }))).toBe('reminderapp://');
  });

  it('leaves out reminders marked done on the widget: the next one moves up, the count drops, a spare row fills in', () => {
    const done = { ...widgetProps, done: [a.id] };
    expect(show(done, 'systemSmall')).toEqual(['NEXT UP', 'Pick up the parcel', '15:30', '4 left today']);
    expect(widgetUrlOf(layout(done, { widgetFamily: 'systemSmall' }))).toBe(b.url);
    expect(show(done, 'systemMedium')).toEqual([
      'TODAY',
      '4',
      'left today',
      '15:30',
      'Pick up the parcel',
      '17:00',
      'Title c',
      '18:00',
      'Title d',
      '+1 more',
    ]);
    expect(show(done, 'accessoryInline')).toEqual(['15:30 · Pick up the parcel']);
    expect(show(done, 'accessoryCircular')).toEqual(['4', 'today']);
  });

  it('turns to "only overdue left" once every upcoming one is done, and names the next day’s', () => {
    const later = row('tmr', 'Tomorrow 09:00');
    const allDone = { ...widgetProps, todayTotal: 4, done: [a.id, b.id, c.id, d.id] };
    expect(show(allDone, 'systemSmall')).toEqual(['1 left today', 'Nothing else coming up today']);
    expect(show({ ...allDone, later }, 'systemSmall')).toEqual(['1 left today', 'Next: Tomorrow 09:00']);
    expect(show({ ...allDone, later }, 'accessoryInline')).toEqual(['Tomorrow 09:00 · Title tmr']);
    const clear = { ...allDone, open: allDone.done };
    expect(show(clear, 'systemSmall')).toEqual(['All clear', 'Nothing left today']);
  });

  it('has a Done button per shown reminder (iOS 17+) that marks its occurrence done in this entry', () => {
    const small = findAll(layout(widgetProps, { widgetFamily: 'systemSmall' }), 'Button');
    expect(small.map((n) => n.props.target)).toEqual([`done:${a.id}`]);
    expect((small[0].props.onPress as () => unknown)()).toEqual({ done: [a.id] });
    const medium = findAll(layout(widgetProps, { widgetFamily: 'systemMedium' }), 'Button');
    expect(medium.map((n) => n.props.target)).toEqual([`done:${a.id}`, `done:${b.id}`, `done:${c.id}`]);
    const pressedTwice = findAll(layout({ ...widgetProps, done: [a.id] }, { widgetFamily: 'systemMedium' }), 'Button');
    expect((pressedTwice[0].props.onPress as () => unknown)()).toEqual({ done: [a.id, b.id] });
    // A reminder the widget cannot silence (alarm, countdown, before iOS 17) has no Done.
    const notDoneable = { ...widgetProps, today: [row('x', '13:00', 'Alarm', false), b] };
    expect(findAll(layout(notDoneable, { widgetFamily: 'systemSmall' }), 'Button')).toEqual([]);
    const mediumMixed = findAll(layout(notDoneable, { widgetFamily: 'systemMedium' }), 'Button');
    expect(mediumMixed.map((n) => n.props.target)).toEqual([`done:${b.id}`]);
    // ...and keeps the circle's room, so the times line up.
    const placeholders = (props: NextRemindersProps) =>
      findAll(layout(props, { widgetFamily: 'systemMedium' }), 'Spacer').filter((n) =>
        JSON.stringify(n.props.modifiers ?? []).includes('{"width":17}'),
      );
    expect(placeholders(notDoneable)).toHaveLength(1);
    expect(placeholders(widgetProps)).toHaveLength(0);
    // Lock Screen sizes stay a glance: no buttons.
    for (const widgetFamily of ['accessoryRectangular', 'accessoryCircular', 'accessoryInline']) {
      expect(findAll(layout(widgetProps, { widgetFamily }), 'Button')).toEqual([]);
    }
  });

  it('keeps a title with "$" as written in the inline line', () => {
    const money = { ...widgetProps, today: [row('m', '13:00', 'Pay $& rent $1')] };
    expect(show(money, 'accessoryInline')).toEqual(['13:00 · Pay $& rent $1']);
  });

  it('looks up only the initial (gallery) strings in the widget’s own translations', () => {
    const lookedUp = (props: NextRemindersProps) =>
      findAll(layout(props, { widgetFamily: 'systemSmall' }), 'Text').filter((n) => n.props.markdownEnabled === true);
    expect(lookedUp(INITIAL_WIDGET_PROPS).map((n) => texts(n))).toEqual([['All clear'], ['Nothing left today']]);
    expect(lookedUp({ ...widgetProps, today: [], todayTotal: 0, open: [] })).toEqual([]);
  });
});

describe('fonts', () => {
  // The PostScript name of each Manrope face and the file that holds it.
  const FILES: Record<string, string> = {
    'Manrope-Regular': 'Manrope_400Regular.ttf',
    'Manrope-Medium': 'Manrope_500Medium.ttf',
    'Manrope-SemiBold': 'Manrope_600SemiBold.ttf',
    'Manrope-Bold': 'Manrope_700Bold.ttf',
    'Manrope-ExtraBold': 'Manrope_800ExtraBold.ttf',
  };
  const installed = (
    (jest.requireActual('../../../app.json') as { expo: { plugins: unknown[] } }).expo.plugins.find(
      (p) => Array.isArray(p) && p[0] === './plugins/with-widget-fonts.js',
    ) as [string, { fonts: string[] }]
  )[1].fonts.map((f) => f.split('/').pop());

  it.each([
    ['NextRemindersWidget', NextRemindersWidget],
    ['ReminderCountdownActivity', ReminderCountdownActivity],
  ])('%s uses only Manrope faces the widget extension has', (_name, layout) => {
    const faces = String(layout).match(/Manrope-[A-Za-z]+/g) ?? [];
    expect(faces.length).toBeGreaterThan(0);
    for (const face of faces) expect(installed).toContain(FILES[face]);
  });
});

describe('ReminderCountdownActivity layout', () => {
  const layout = evaluate(ReminderCountdownActivity);
  const props: CountdownProps = {
    dark: WIDGET_DARK,
    accent: COUNTDOWN_ACCENT,
    title: 'Call mom',
    startedAt: Date.now(),
    fireAt: Date.now() + 30 * 60_000,
    at: 'at 13:00',
    inLabel: 'in',
    overline: 'Reminder',
    due: 'It’s time',
  };

  it('has every Lock Screen and Dynamic Island view', () => {
    const sections = layout(props, { colorScheme: 'dark' });
    expect(Object.keys(sections).sort()).toEqual(
      ['banner', 'compactLeading', 'compactTrailing', 'expandedBottom', 'expandedLeading', 'expandedTrailing', 'minimal'].sort(),
    );
    expect(texts(sections.banner)).toEqual(expect.arrayContaining(['Reminder', 'Call mom', 'at 13:00']));
  });

  it('puts "in" before the running timer on the Lock Screen and in the expanded island, not in the compact one', () => {
    const sections = layout(props, { colorScheme: 'light', isStale: false });
    expect(texts(sections.banner)).toContain('in ');
    expect(texts(sections.expandedTrailing)).toContain('in ');
    expect(texts(sections.compactTrailing)).not.toContain('in ');
    const due = layout(props, { colorScheme: 'light', isStale: true });
    expect(texts(due.banner)).not.toContain('in ');
  });

  it('reads "It’s time" once the reminder is due', () => {
    expect(texts(layout(props, { colorScheme: 'light', isStale: true }).banner)).toContain('It’s time');
    expect(texts(layout(props, { colorScheme: 'light', isStale: false }).banner)).not.toContain('It’s time');
  });
});
