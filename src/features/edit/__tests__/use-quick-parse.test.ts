import { act, renderHook } from '@testing-library/react-native';

import type { QuickParseResult } from '@/domain/quick-parse';
import { initI18n } from '@/i18n';

import { QUICK_PARSE_DEBOUNCE_MS } from '../constants';
import { useQuickParse } from '../use-quick-parse';

const NOW = new Date(2026, 11, 10, 12, 0).getTime(); // Thu 10 Dec 2026, 12:00
let mockLocale = { lang: 'en' as 'en' | 'el', uses24h: true };
jest.mock('@/i18n/use-locale', () => ({ useLocale: () => mockLocale }));

type Props = { text: string; ready: boolean };

const setup = async (initial: Props = { text: '', ready: true }) => {
  const onUse = jest.fn<void, [QuickParseResult]>();
  const hook = await renderHook((p: Props) => useQuickParse({ ...p, now: NOW, onUse }), { initialProps: initial });
  const type = async (text: string, ready = true) => {
    await hook.rerender({ text, ready });
    await act(async () => {
      jest.advanceTimersByTime(QUICK_PARSE_DEBOUNCE_MS);
    });
  };
  return { ...hook, onUse, type };
};

describe('useQuickParse', () => {
  beforeAll(() => initI18n('en'));
  beforeEach(() => {
    jest.useFakeTimers({ now: NOW, doNotFake: ['nextTick', 'setImmediate'] });
    mockLocale = { lang: 'en', uses24h: true };
  });
  afterEach(() => jest.useRealTimers());

  it('offers what it understood once typing pauses', async () => {
    const { result, rerender } = await setup();
    await rerender({ text: 'Call mom tomorrow at 6', ready: true });
    expect(result.current.chip).toBeNull();
    await act(async () => {
      jest.advanceTimersByTime(QUICK_PARSE_DEBOUNCE_MS - 1);
    });
    expect(result.current.chip).toBeNull();
    await act(async () => {
      jest.advanceTimersByTime(1);
    });
    expect(result.current.chip).toEqual({
      summary: 'Tomorrow · 18:00',
      a11yLabel: 'Understood: Tomorrow at 18:00. Double-tap to use.',
      segments: [
        { text: 'Call mom ', matched: false },
        { text: 'tomorrow at 6', matched: true },
      ],
    });
  });

  it('writes the time in the 12-hour format when the device uses it', async () => {
    mockLocale = { lang: 'en', uses24h: false };
    const { result, type } = await setup();
    await type('Call mom tomorrow at 6');
    expect(result.current.chip?.summary).toBe('Tomorrow · 6:00 PM');
  });

  it('says repeats and other days in words', async () => {
    const { result, type } = await setup();
    await type('Rent every month on the 5th');
    expect(result.current.chip?.summary).toBe('Every month · day 5 · 09:00');
    await type('Yoga every Monday and Thursday at 6');
    expect(result.current.chip?.summary).toBe('Every week · Mon, Thu · 18:00');
    await type('Meeting next Monday 14:30');
    expect(result.current.chip?.summary).toBe('Mon, Dec 14 · 14:30');
    await type('Water every 3 days');
    expect(result.current.chip?.summary).toBe('Every 3 days · 09:00');
    await type('Standup every weekday 9am');
    expect(result.current.chip?.summary).toBe('Weekdays · 09:00');
    await type('in 20 minutes stretch');
    expect(result.current.chip?.summary).toBe('Today · 12:20');
  });

  it('speaks Greek in Greek', async () => {
    mockLocale = { lang: 'el', uses24h: true };
    await act(async () => {
      await initI18n('el');
    });
    const { result, type } = await setup();
    await type('Πλήρωσε ρεύμα κάθε μήνα στις 5');
    expect(result.current.chip?.summary).toBe('Κάθε μήνα · ημέρα 5 · 09:00');
    expect(result.current.chip?.a11yLabel).toBe('Κατάλαβα: Κάθε μήνα, ημέρα 5 στις 09:00. Πάτησε δύο φορές για εφαρμογή.');
    await act(async () => {
      await initI18n('en');
    });
  });

  it('shows nothing for text it does not understand', async () => {
    const { result, type } = await setup();
    await type('Buy 6 eggs');
    expect(result.current.chip).toBeNull();
  });

  it('Use hands over the parsed title, time and repeat', async () => {
    const { result, type, onUse } = await setup();
    await type('Vitamins every day 9am');
    await act(async () => result.current.use());
    expect(onUse).toHaveBeenCalledWith(
      expect.objectContaining({
        title: 'Vitamins',
        at: new Date(2026, 11, 11, 9, 0).getTime(),
        repeat: { kind: 'daily' },
      }),
    );
  });

  it('Use reads the latest text even inside the debounce', async () => {
    const { result, type, rerender, onUse } = await setup();
    await type('Call mom tomorrow at 6');
    await rerender({ text: 'Call mom tomorrow at 7pm', ready: true });
    await act(async () => result.current.use());
    expect(onUse).toHaveBeenCalledWith(expect.objectContaining({ at: new Date(2026, 11, 11, 19, 0).getTime() }));
  });

  it('× hides it while the same words are understood, and it returns for new ones', async () => {
    const { result, type } = await setup();
    await type('Call mom tomorrow at 6');
    await act(async () => result.current.dismiss());
    expect(result.current.chip).toBeNull();
    await type('Call mom and dad tomorrow at 6');
    expect(result.current.chip).toBeNull();
    await type('Call mom and dad tomorrow at 7');
    expect(result.current.chip?.summary).toBe('Tomorrow · 07:00');
  });

  it('never changes anything by itself', async () => {
    const { type, onUse } = await setup();
    await type('Call mom tomorrow at 6');
    await act(async () => {
      jest.advanceTimersByTime(10_000);
    });
    expect(onUse).not.toHaveBeenCalled();
  });

  it('offers nothing for a loaded title until it is changed', async () => {
    const { result, type } = await setup({ text: '', ready: false });
    await type('Call mom tomorrow at 6', true); // the edited reminder's title, as loaded
    expect(result.current.chip).toBeNull();
    await type('Call mom tomorrow at 6 please');
    expect(result.current.chip?.summary).toBe('Tomorrow · 18:00');
  });
});
