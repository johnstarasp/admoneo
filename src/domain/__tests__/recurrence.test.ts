import { occurrenceId, parseOccurrenceId } from '../ids';
import { inTimeZone } from '@test/support/time-zone';

import { isOnSchedule, localSlotOf, nextTimes } from '../recurrence';
import type { Schedule } from '../types';

const t = (y: number, m: number, d: number, h = 0, min = 0) => new Date(y, m - 1, d, h, min).getTime();
const rep = (rule: Extract<Schedule, { type: 'repeat' }>['rule'], startsAt = 0): Schedule => ({
  type: 'repeat',
  rule,
  startsAt,
});

describe('nextTimes', () => {
  it('daily', () => {
    const r = nextTimes(rep({ kind: 'daily', time: { hour: 9, minute: 0 } }), t(2026, 12, 3, 10), 3);
    expect(r).toEqual([t(2026, 12, 4, 9), t(2026, 12, 5, 9), t(2026, 12, 6, 9)]);
  });
  it('daily includes later today', () => {
    const r = nextTimes(rep({ kind: 'daily', time: { hour: 9, minute: 0 } }), t(2026, 12, 3, 8), 1);
    expect(r).toEqual([t(2026, 12, 3, 9)]);
  });
  it('weekdays skips weekend', () => {
    const r = nextTimes(rep({ kind: 'weekdays', time: { hour: 8, minute: 0 } }), t(2026, 12, 4, 9), 2);
    expect(r).toEqual([t(2026, 12, 7, 8), t(2026, 12, 8, 8)]);
  });
  it('weekly', () => {
    const r = nextTimes(rep({ kind: 'weekly', days: [1, 3], time: { hour: 7, minute: 30 } }), t(2026, 12, 1, 8), 2);
    expect(r).toEqual([t(2026, 12, 2, 7, 30), t(2026, 12, 7, 7, 30)]);
  });
  it('weekly with no days returns []', () => {
    expect(nextTimes(rep({ kind: 'weekly', days: [], time: { hour: 7, minute: 0 } }), 0, 3)).toEqual([]);
  });
  it('monthly clamps to month end', () => {
    const r = nextTimes(rep({ kind: 'monthly', dayOfMonth: 31, time: { hour: 10, minute: 0 } }), t(2027, 1, 31, 10), 3);
    expect(r).toEqual([t(2027, 2, 28, 10), t(2027, 3, 31, 10), t(2027, 4, 30, 10)]);
  });
  it('monthly 29 in leap year', () => {
    const r = nextTimes(rep({ kind: 'monthly', dayOfMonth: 29, time: { hour: 10, minute: 0 } }), t(2028, 1, 30), 1);
    expect(r).toEqual([t(2028, 2, 29, 10)]);
  });
  it('everyNDays counts from start date', () => {
    const r = nextTimes(
      rep({ kind: 'everyNDays', interval: 3, time: { hour: 9, minute: 0 } }, t(2026, 12, 1, 9)),
      t(2026, 12, 1, 10),
      2,
    );
    expect(r).toEqual([t(2026, 12, 4, 9), t(2026, 12, 7, 9)]);
  });
  it('everyNDays across DST uses calendar days', () => {
    const r = nextTimes(
      rep({ kind: 'everyNDays', interval: 2, time: { hour: 9, minute: 0 } }, t(2027, 3, 26, 9)),
      t(2027, 3, 26, 10),
      2,
    );
    expect(r).toEqual([t(2027, 3, 28, 9), t(2027, 3, 30, 9)]);
  });
  it('never returns before startsAt', () => {
    const r = nextTimes(rep({ kind: 'daily', time: { hour: 9, minute: 0 } }, t(2026, 12, 10, 0)), t(2026, 12, 1), 1);
    expect(r).toEqual([t(2026, 12, 10, 9)]);
  });
  it.each([
    [2027, 3, 27],
    [2027, 10, 30],
  ])('keeps wall-clock across DST %i-%i-%i', (y, m, d) => {
    const r = nextTimes(rep({ kind: 'daily', time: { hour: 9, minute: 0 } }), t(y, m, d - 1, 10), 3);
    expect(r).toHaveLength(3);
    r.forEach((x) => expect(new Date(x).getHours()).toBe(9));
    expect(new Date(r[0]).getDate()).toBe(d);
  });
  it('a startsAt with seconds still counts the slot of its own minute', () => {
    const startsAt = t(2026, 12, 3, 10, 47) + 42_000; // 10:47:42
    const daily = rep({ kind: 'daily', time: { hour: 10, minute: 47 } }, startsAt);
    expect(nextTimes(daily, t(2026, 12, 3, 10, 17), 1)).toEqual([t(2026, 12, 3, 10, 47)]);
    expect(isOnSchedule(daily, t(2026, 12, 3, 10, 47))).toBe(true);
  });
  it('once', () => {
    const X = t(2026, 12, 5, 9);
    expect(nextTimes({ type: 'once', dueAt: X }, X - 1, 5)).toEqual([X]);
    expect(nextTimes({ type: 'once', dueAt: X }, X, 5)).toEqual([]);
  });
  it('count <= 0 returns []', () => {
    expect(nextTimes(rep({ kind: 'daily', time: { hour: 9, minute: 0 } }), 0, 0)).toEqual([]);
  });
});

describe('ids', () => {
  it('occurrenceId is deterministic', () => {
    expect(occurrenceId('r1', 1000)).toBe('r1@1000');
  });
});

describe('isOnSchedule', () => {
  it('matches exact slots of a repeat and the due time of a once', () => {
    const daily9 = rep({ kind: 'daily', time: { hour: 9, minute: 0 } });
    expect(isOnSchedule(daily9, t(2026, 12, 4, 9))).toBe(true);
    expect(isOnSchedule(daily9, t(2026, 12, 4, 10))).toBe(false);
    expect(isOnSchedule({ type: 'once', dueAt: 5 }, 5)).toBe(true);
    expect(isOnSchedule({ type: 'once', dueAt: 5 }, 6)).toBe(false);
  });
});

describe('parseOccurrenceId', () => {
  it('inverts occurrenceId and rejects anything else', () => {
    expect(parseOccurrenceId(occurrenceId('a@b', 123))).toEqual({ reminderId: 'a@b', scheduledAt: 123 });
    for (const bad of ['garbage', '@123', 'r1@', 'r1@1.5', 'r1@0123', 'r1@abc']) expect(parseOccurrenceId(bad)).toBeNull();
  });
});

describe('localSlotOf', () => {
  const Z = (d: number, h: number, min = 0) => Date.UTC(2026, 11, d, h, min);
  const daily10 = rep({ kind: 'daily', time: { hour: 10, minute: 0 } }, Z(1, 0));

  it('maps a time planned in another zone to the same calendar day at the rule time here', () => {
    inTimeZone('Europe/London', () => {
      expect(localSlotOf(daily10, Z(3, 8), 'Europe/Athens')).toBe(Z(3, 10));
      expect(localSlotOf(daily10, Z(3, 8), 'Asia/Tokyo')).toBeUndefined(); // 17:00 in Tokyo: not the rule time
    });
  });

  it('never remaps a row with no recorded zone, a row planned here, or a one-time reminder', () => {
    expect(localSlotOf(daily10, Z(3, 7), null)).toBeUndefined();
    expect(localSlotOf(daily10, Z(3, 7), 'Europe/Athens')).toBeUndefined();
    inTimeZone('Europe/London', () => {
      expect(localSlotOf({ type: 'once', dueAt: Z(3, 8) }, Z(3, 8), 'Europe/Athens')).toBeUndefined();
      expect(localSlotOf(daily10, Z(3, 8), 'Not/AZone')).toBeUndefined();
    });
  });

  it('every-N days: the cycle phase is the start day in the current zone (known limitation)', () => {
    // Started Dec 1 00:30 Athens = Nov 30 22:30 UTC. In Athens: Dec 1, 3, 5…; in London the start day
    // reads Nov 30, so the cycle shifts by a day: Dec 2, 4…
    const every2 = rep({ kind: 'everyNDays', interval: 2, time: { hour: 10, minute: 0 } }, Date.UTC(2026, 10, 30, 22, 30));
    expect(nextTimes(every2, Z(1, 12), 1)).toEqual([Z(3, 8)]);
    inTimeZone('Europe/London', () => {
      expect(nextTimes(every2, Z(1, 12), 1)).toEqual([Z(2, 10)]);
    });
  });
});
