import { quickTimes } from '../quick-times';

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
});
