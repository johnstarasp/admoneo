import { getFixedT } from 'i18next';
import { initI18n, resolveLanguage } from '../index';
import { formatAgo, formatCountdown, formatCountdownTarget, formatDayHeader, formatRelativeDay, formatTime, formatWeekday } from '../format';

describe('i18n formatting', () => {
  beforeAll(() => {
    initI18n('en');
  });
  const tEn = () => getFixedT('en');
  const tEl = () => getFixedT('el');

  it('resolves language', () => {
    expect(resolveLanguage('system', 'el')).toBe('el');
    expect(resolveLanguage('system', 'de')).toBe('en');
    expect(resolveLanguage('system', null)).toBe('en');
    expect(resolveLanguage('el', 'de')).toBe('el');
    expect(resolveLanguage('en', 'el')).toBe('en');
  });

  it('formats time', () => {
    const d = new Date(2026, 11, 3, 18, 0).getTime();
    expect(formatTime(d, 'en', true)).toBe('18:00');
    expect(formatTime(d, 'en', false)).toMatch(/6:00\sPM/);
  });

  it('formats day header', () => {
    expect(formatDayHeader(new Date(2026, 11, 3).getTime(), 'el')).toContain('Δεκ');
  });

  it('formats countdown', () => {
    expect(formatCountdown(84 * 60_000, tEn())).toBe('in 1h 24m');
    expect(formatCountdown(30_000, tEn())).toBe('now');
    expect(formatCountdown(84 * 60_000, tEl())).toBe('σε 1ώ 24λ');
    expect(formatCountdown(30_000, tEl())).toBe('τώρα');
    expect(formatCountdown(5 * 60_000, tEn())).toBe('in 5m');
    expect(formatCountdown(2 * 3_600_000, tEn())).toBe('in 2h');
  });

  it('countdown stays hours+minutes below 24 h and switches to whole days from 24 h', () => {
    const H = 3_600_000;
    expect(formatCountdown(23 * H + 59 * 60_000, tEn())).toBe('in 23h 59m');
    expect(formatCountdown(24 * H, tEn())).toBe('in 1 day');
    expect(formatCountdown(24 * H, tEl())).toBe('σε 1 μέρα');
    expect(formatCountdown(47 * H, tEn())).toBe('in 1 day');
    expect(formatCountdown(48 * H, tEn())).toBe('in 2 days');
    expect(formatCountdown(48 * H, tEl())).toBe('σε 2 μέρες');
    expect(formatCountdown(483 * H + 58 * 60_000, tEn())).toBe('in 20 days');
  });

  it('countdown target label: time only under 24 h, weekday + date + time from 24 h', () => {
    const now = new Date(2026, 11, 5, 9, 0).getTime();
    const sameDay = new Date(2026, 11, 5, 20, 0).getTime();
    const acrossMidnight = new Date(2026, 11, 6, 7, 0).getTime(); // 22 h
    const exactly24 = new Date(2026, 11, 6, 9, 0).getTime();
    const in47 = new Date(2026, 11, 7, 8, 0).getTime();
    expect(formatCountdownTarget(sameDay, now, 'en', true)).toBe('20:00');
    expect(formatCountdownTarget(acrossMidnight, now, 'en', true)).toBe('07:00');
    expect(formatCountdownTarget(exactly24, now, 'en', true)).toBe('Sun, Dec 6 · 09:00');
    expect(formatCountdownTarget(in47, now, 'en', true)).toBe('Mon, Dec 7 · 08:00');
    expect(formatCountdownTarget(exactly24, now, 'el', true)).toContain('Κυρ');
  });

  it('countdown uses real elapsed time across a DST change (no calendar-day rounding)', () => {
    // 24 real hours is 1 day even if a clock change makes the wall-clock gap 23 or 25 h.
    expect(formatCountdown(24 * 3_600_000, tEn())).toBe('in 1 day');
    expect(formatCountdown(24 * 3_600_000 - 60_000, tEn())).toBe('in 23h 59m');
  });

  it('formats relative day', () => {
    const now = new Date(2026, 11, 3, 9, 0).getTime();
    expect(formatRelativeDay(new Date(2026, 11, 3, 20, 0).getTime(), now, 'en', tEn())).toBe('Today');
    expect(formatRelativeDay(new Date(2026, 11, 4, 8, 0).getTime(), now, 'en', tEn())).toBe('Tomorrow');
    expect(formatRelativeDay(new Date(2026, 11, 2, 23, 0).getTime(), now, 'en', tEn())).toBe('Yesterday');
    expect(formatRelativeDay(new Date(2026, 11, 2, 23, 0).getTime(), now, 'el', tEl())).toBe('Χθες');
    expect(formatRelativeDay(new Date(2026, 11, 4, 8, 0).getTime(), now, 'el', tEl())).toBe('Αύριο');
    expect(formatRelativeDay(new Date(2026, 11, 10, 8, 0).getTime(), now, 'en', tEn())).toContain('Dec');
  });

  it('formats weekday names from 0 = Sunday', () => {
    expect(formatWeekday(0, 'en', 'long')).toBe('Sunday');
    expect(formatWeekday(1, 'en', 'short')).toBe('Mon');
    expect(formatWeekday(1, 'el', 'long')).toBe('Δευτέρα');
  });

  it('formats how long ago something happened', () => {
    const now = new Date(2026, 11, 3, 15, 0).getTime();
    expect(formatAgo(now - 30_000, now, 'en', true, tEn())).toBe('just now');
    expect(formatAgo(now + 5_000, now, 'en', true, tEn())).toBe('just now'); // a clock a little behind
    expect(formatAgo(now - 60_000, now, 'en', true, tEn())).toBe('1 min ago');
    expect(formatAgo(now - 59 * 60_000, now, 'en', true, tEn())).toBe('59 min ago');
    expect(formatAgo(now - 2 * 3_600_000, now, 'en', true, tEn())).toBe('today at 13:00');
    expect(formatAgo(new Date(2026, 11, 2, 9, 30).getTime(), now, 'en', true, tEn())).toBe('yesterday at 09:30');
    expect(formatAgo(new Date(2026, 10, 28, 9, 30).getTime(), now, 'en', true, tEn())).toBe('Sat, Nov 28 at 09:30');
    expect(formatAgo(now - 30_000, now, 'el', true, tEl())).toBe('μόλις τώρα');
    expect(formatAgo(now - 5 * 60_000, now, 'el', true, tEl())).toBe('πριν από 5 λεπτά');
    expect(formatAgo(now - 2 * 3_600_000, now, 'el', true, tEl())).toBe('σήμερα στις 13:00');
  });
});
