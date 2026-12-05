import type { TFunction } from 'i18next';
import type { Language } from './index';

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/** The BCP 47 locale every date and time of the app is formatted in (also sent to the Android alarm screen). */
export function intlLocale(lang: Language): 'el-GR' | 'en-US' {
  return lang === 'el' ? 'el-GR' : 'en-US';
}

export function formatTime(ts: number, lang: Language, uses24h: boolean): string {
  return new Intl.DateTimeFormat(intlLocale(lang), {
    hour: 'numeric',
    minute: '2-digit',
    hour12: !uses24h,
    ...(uses24h ? { hourCycle: 'h23' as const } : {}),
  }).format(ts).replace(/^24:/, '00:');
}

export function formatDayHeader(ts: number, lang: Language): string {
  return new Intl.DateTimeFormat(intlLocale(lang), {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  }).format(ts);
}

export function formatCountdown(ms: number, t: TFunction): string {
  const totalMinutes = Math.floor(ms / MINUTE);
  if (totalMinutes < 1) return t('countdown.now');
  if (ms >= DAY) return t('countdown.inDays', { count: Math.floor(ms / DAY) });
  const h = Math.floor(ms / HOUR);
  const m = totalMinutes - h * 60;
  if (h === 0) return t('countdown.inMinutes', { m });
  if (m === 0) return t('countdown.inHours', { h });
  return t('countdown.inHoursMinutes', { h, m });
}

/** The time a countdown points at: "9:00 AM" within 24 h, "Tue, Dec 8 · 9:00 AM" from 24 h on. */
export function formatCountdownTarget(ts: number, now: number, lang: Language, uses24h: boolean): string {
  const time = formatTime(ts, lang, uses24h);
  return ts - now >= DAY ? `${formatDayHeader(ts, lang)} · ${time}` : time;
}

function startOfDay(ts: number): number {
  const d = new Date(ts);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

export function formatRelativeDay(ts: number, now: number, lang: Language, t: TFunction): string {
  const a = new Date(startOfDay(ts));
  const b = new Date(startOfDay(now));
  const diffDays = Math.round((a.getTime() - b.getTime()) / 86_400_000);
  if (diffDays === 0) return t('home.today');
  if (diffDays === 1) return t('home.tomorrow');
  if (diffDays === -1) return t('home.yesterday');
  return formatDayHeader(ts, lang);
}

/** Weekday name for 0 = Sunday … 6 = Saturday ("Mon" / "Monday"). */
export function formatWeekday(day: number, lang: Language, width: 'short' | 'long'): string {
  const sunday = new Date(2026, 0, 4); // a Sunday
  return new Intl.DateTimeFormat(intlLocale(lang), { weekday: width }).format(
    new Date(sunday.getFullYear(), sunday.getMonth(), sunday.getDate() + day),
  );
}

/** When something happened, for "last sync …": "just now", "5 min ago", "today at 13:00", "Sat, Nov 28 at 09:30". */
export function formatAgo(ts: number, now: number, lang: Language, uses24h: boolean, t: TFunction): string {
  const minutes = Math.floor((now - ts) / MINUTE);
  if (minutes < 1) return t('relative.justNow');
  if (minutes < 60) return t('relative.minutesAgo', { count: minutes });
  const days = Math.round((startOfDay(now) - startOfDay(ts)) / 86_400_000);
  const day = days === 0 ? t('relative.today') : days === 1 ? t('relative.yesterday') : formatDayHeader(ts, lang);
  return t('relative.dayAt', { day, time: formatTime(ts, lang, uses24h) });
}
