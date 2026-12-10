import * as swiftUi from '@expo/ui/swift-ui';
import * as modifiers from '@expo/ui/swift-ui/modifiers';

import { COUNTDOWN_ACCENT, INITIAL_WIDGET_PROPS, WIDGET_DARK } from '../constants';
import { NextRemindersWidget } from '../NextRemindersWidget';
import { ReminderCountdownActivity } from '../ReminderCountdownActivity';
import type { CountdownProps, NextRemindersProps } from '../types';

/**
 * The layouts run in the widget extension's own JS runtime, where only @expo/ui views and modifiers, the JSX
 * helpers and plain JS built-ins exist. This evaluates the compiled text the same way, failing on any other name
 * (a module constant or import would render a red box on the phone).
 */
const BUILT_INS = new Set(['Date', 'Math', 'String', 'Number', 'Infinity', 'JSON', 'Array', 'Object', 'undefined']);
const JSX = new Set(['_jsx', '_jsxs', '_Fragment', 'React']);
const known = new Set([...Object.keys(swiftUi), ...Object.keys(modifiers)]);

type Node = { type: string; props: Record<string, unknown> };

const runtime = new Proxy(
  {},
  {
    has: () => true,
    get: (_target, name) => {
      if (typeof name !== 'string') return undefined;
      if (BUILT_INS.has(name)) return (globalThis as Record<string, unknown>)[name];
      if (name === '_jsx' || name === '_jsxs') return (type: unknown, props: Record<string, unknown>) => ({ type, props });
      if (JSX.has(name)) return 'Fragment';
      if (!known.has(name)) throw new Error(`The widget layout uses "${name}", which the widget runtime does not have`);
      if (/^[A-Z]/.test(name)) return name; // a view: its name stands for it
      return (...args: unknown[]) => ({ modifier: name, args });
    },
  },
);

const evaluate = (layout: unknown) => new Function('runtime', `with (runtime) { return (${String(layout)}); }`)(runtime);

const texts = (node: unknown): string[] => {
  if (node === null || node === undefined || typeof node === 'boolean') return [];
  if (typeof node === 'string' || typeof node === 'number') return [String(node)];
  if (Array.isArray(node)) return node.flatMap(texts);
  const { props } = node as Node;
  return props ? texts(props.children) : [];
};

const widgetProps: NextRemindersProps = {
  ...INITIAL_WIDGET_PROPS,
  url: 'reminderapp://reminder/a',
  next: { title: 'Call mom', time: '13:00', url: 'reminderapp://reminder/a' },
  nextToday: true,
  rows: [
    { title: 'Call mom', time: '13:00', url: 'reminderapp://reminder/a' },
    { title: 'Pick up the parcel', time: '15:30', url: 'reminderapp://reminder/b' },
  ],
  more: '+1 more',
  count: 3,
  countLabel: '3 left today',
  inline: '13:00 · Call mom',
};

describe('NextRemindersWidget layout', () => {
  const layout = evaluate(NextRemindersWidget);
  const families = ['systemSmall', 'systemMedium', 'accessoryRectangular', 'accessoryCircular', 'accessoryInline'];

  it('is compiled to text for the widget runtime', () => {
    expect(typeof NextRemindersWidget).toBe('string');
  });

  it.each(families)('%s renders with reminders, in light and dark', (widgetFamily) => {
    for (const colorScheme of ['light', 'dark']) {
      const node = layout(widgetProps, { widgetFamily, colorScheme });
      expect(node).toBeTruthy();
    }
  });

  it.each(families)('%s renders the All clear state', (widgetFamily) => {
    expect(layout(INITIAL_WIDGET_PROPS, { widgetFamily, colorScheme: 'light' })).toBeTruthy();
  });

  it('shows Next up on Small, today’s rows on Medium and the line on the Lock Screen', () => {
    expect(texts(layout(widgetProps, { widgetFamily: 'systemSmall' }))).toEqual(
      expect.arrayContaining(['NEXT UP', 'Call mom', '13:00', '3 left today']),
    );
    expect(texts(layout(widgetProps, { widgetFamily: 'systemMedium' }))).toEqual(
      expect.arrayContaining(['TODAY', '3', 'left today', 'Call mom', 'Pick up the parcel', '15:30', '+1 more']),
    );
    expect(texts(layout(widgetProps, { widgetFamily: 'accessoryInline' }))).toEqual(['13:00 · Call mom']);
    expect(texts(layout(INITIAL_WIDGET_PROPS, { widgetFamily: 'systemSmall' }))).toEqual(
      expect.arrayContaining(['All clear', 'Nothing left today']),
    );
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
