import { quickTimes } from '../quick-times';
import { nextTimes } from '../recurrence';
import type { Recurrence } from '../types';

const t = (y: number, m: number, d: number, h = 0, min = 0) => new Date(y, m - 1, d, h, min).getTime();
const MIN = 60_000;

describe('quickTimes', () => {
  it('at 19:59 offers tonight 20:00 same day', () => {
    const now = t(2026, 12, 3, 19, 59);
    expect(quickTimes(now)).toEqual([
      { key: 'in30', at: now + 30 * MIN },
      { key: 'in1h', at: now + 60 * MIN },
      { key: 'tonight', at: t(2026, 12, 3, 20) },
      { key: 'tomorrowMorning', at: t(2026, 12, 4, 9) },
    ]);
  });
  it('at 20:01 offers tomorrowEvening 20:00 next day', () => {
    const now = t(2026, 12, 3, 20, 1);
    const q = quickTimes(now);
    expect(q.map((x) => x.key)).toEqual(['in30', 'in1h', 'tomorrowEvening', 'tomorrowMorning']);
    expect(q.find((x) => x.key === 'tomorrowEvening')?.at).toBe(t(2026, 12, 4, 20));
  });
  it('tomorrow morning keeps wall-clock across DST', () => {
    const now = t(2027, 3, 27, 22);
    expect(quickTimes(now).find((x) => x.key === 'tomorrowMorning')?.at).toBe(t(2027, 3, 28, 9));
  });

  it('relative times start on the whole minute (occurrence times are minute-granular)', () => {
    const now = t(2026, 12, 3, 10, 17) + 42_500; // 10:17:42.5
    const q = quickTimes(now);
    expect(q.find((x) => x.key === 'in30')?.at).toBe(t(2026, 12, 3, 10, 47));
    expect(q.find((x) => x.key === 'in1h')?.at).toBe(t(2026, 12, 3, 11, 17));
  });

  describe.each([
    ['in30', 10, 47],
    ['in1h', 11, 17],
  ] as const)('a repeat started %s at 10:17:42 (Thu 3 Dec)', (key, hour, minute) => {
    const now = t(2026, 12, 3, 10, 17) + 42_000;
    const startsAt = quickTimes(now).find((x) => x.key === key)!.at;
    const time = { hour, minute };
    it.each<[string, Recurrence]>([
      ['daily', { kind: 'daily', time }],
      ['weekdays', { kind: 'weekdays', time }],
      ['weekly (Thu)', { kind: 'weekly', days: [4], time }],
      ['monthly (3rd)', { kind: 'monthly', dayOfMonth: 3, time }],
      ['every 2 days', { kind: 'everyNDays', interval: 2, time }],
    ])('%s: first occurrence is today at the chip time', (_, rule) => {
      expect(nextTimes({ type: 'repeat', rule, startsAt }, now, 1)).toEqual([t(2026, 12, 3, hour, minute)]);
    });
  });
});
