import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { getSettings, updateSettings } from '@/data/settings';
import { quickTimes, type QuickTimeKey } from '@/domain/quick-times';
import { nextTimes } from '@/domain/recurrence';
import type {
  AlertMode,
  Recurrence,
  Reminder,
  Schedule,
  SnoozeMinutes,
  Weekday,
} from '@/domain/types';
import { repeatMeta } from '@/features/home/format';
import { useNow } from '@/hooks/use-now';
import { useT } from '@/i18n';
import { formatDayHeader, formatTime } from '@/i18n/format';
import { useLocale } from '@/i18n/use-locale';
import { useServices } from '@/services/app-services';
import { ensureNotificationPermission, getNotificationPermission } from '@/services/notification-permissions';
import type { ReminderDraft } from '@/services/reminder-service';
import { telemetry } from '@/services/telemetry';

/** How a reminder repeats, as the user picks it. Time and day-of-month always come from `when`. */
export type RepeatSetting =
  | { kind: 'daily' }
  | { kind: 'weekdays' }
  | { kind: 'weekly'; days: Weekday[] }
  | { kind: 'monthly' }
  | { kind: 'everyNDays'; interval: number };

export type EditStatus = 'loading' | 'ready' | 'notFound';
/** Why the primary button is disabled; the screen shows a hint for the ones the user may not see. */
export type SaveBlock = 'noTitle' | 'noTime' | 'noDays' | 'pastTime';
/**
 * `savedNotificationsOff`: saved, but notifications were just denied — keep the sheet open so the
 * user sees the hint and can open Settings.
 */
export type SaveOutcome = 'saved' | 'savedNotificationsOff' | 'notSaved';
export type TimeOption = { key: QuickTimeKey; label: string; selected: boolean };

export const ALL_ALERT_MODES: readonly AlertMode[] = ['alarm', 'notification', 'both'];
export const SNOOZE_OPTIONS: readonly SnoozeMinutes[] = [5, 10, 15, 30];
export const MIN_INTERVAL = 2;
export const MAX_INTERVAL = 30;

const MINUTE = 60_000;

export type EditReminderViewModel = {
  isEdit: boolean;
  status: EditStatus;
  title: string;
  setTitle: (v: string) => void;
  note: string;
  setNote: (v: string) => void;
  /** The chosen time (first occurrence for repeats), or null until one is picked. */
  when: number | null;
  /** Minute-granular clock, e.g. for the date picker's minimum. */
  now: number;
  timeOptions: TimeOption[];
  /** True when `when` came from the date picker rather than a quick chip. */
  isPickedTime: boolean;
  /** "Thu, Dec 3, 18:00" for the picked time, or null. */
  pickedLabel: string | null;
  selectQuickTime: (key: QuickTimeKey) => void;
  pickDateTime: (ts: number) => void;
  alertMode: AlertMode;
  alertModeOptions: AlertMode[];
  setAlertMode: (m: AlertMode) => void;
  repeat: RepeatSetting | null;
  setRepeat: (r: RepeatSetting | null) => void;
  /** Day of month a monthly repeat uses (kept when editing without touching the time), or null. */
  monthDay: number | null;
  snoozeMinutes: SnoozeMinutes;
  setSnoozeMinutes: (m: SnoozeMinutes) => void;
  canSave: boolean;
  blockReason: SaveBlock | null;
  /** "Add · 18:00 today" */
  saveLabel: string;
  isSaving: boolean;
  /** Notifications are denied, so reminders will not alert until the user re-enables them. */
  notificationsOff: boolean;
  saveFailed: boolean;
  save: () => Promise<SaveOutcome>;
};

function toMinute(ts: number): number {
  return Math.floor(ts / MINUTE) * MINUTE;
}

function startOfDay(ts: number): number {
  const d = new Date(ts);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
}

function dayDiff(ts: number, now: number): number {
  return Math.round((startOfDay(ts) - startOfDay(now)) / 86_400_000);
}

function clampInterval(n: number): number {
  return Math.min(MAX_INTERVAL, Math.max(MIN_INTERVAL, Math.round(n)));
}

function settingFromRule(rule: Recurrence): RepeatSetting {
  switch (rule.kind) {
    case 'weekly':
      return { kind: 'weekly', days: [...rule.days] };
    case 'everyNDays':
      return { kind: 'everyNDays', interval: rule.interval };
    default:
      return { kind: rule.kind };
  }
}

function buildRule(repeat: RepeatSetting, when: number, dayOfMonth: number): Recurrence {
  const d = new Date(when);
  const time = { hour: d.getHours(), minute: d.getMinutes() };
  switch (repeat.kind) {
    case 'weekly':
      return { kind: 'weekly', days: [...repeat.days].sort((a, b) => a - b), time };
    case 'monthly':
      return { kind: 'monthly', dayOfMonth, time };
    case 'everyNDays':
      return { kind: 'everyNDays', interval: repeat.interval, time };
    default:
      return { kind: repeat.kind, time };
  }
}

function initialAlertMode(options: AlertMode[]): AlertMode {
  const s = getSettings();
  const preferred = s.lastAlertMode ?? s.defaultAlertMode;
  return options.includes(preferred) ? preferred : 'notification';
}

type Loaded = { when: number | null; rule: Recurrence | null };

export function useEditReminderViewModel(reminderId?: string): EditReminderViewModel {
  const { service, scheduler } = useServices();
  const t = useT();
  const { lang, uses24h } = useLocale();
  const now = useNow(MINUTE);
  const isEdit = reminderId !== undefined;

  const [alertModeOptions] = useState<AlertMode[]>(() =>
    scheduler.isAlarmSupported() ? [...ALL_ALERT_MODES] : ['notification'],
  );

  const [status, setStatus] = useState<EditStatus>(isEdit ? 'loading' : 'ready');
  const [title, setTitle] = useState('');
  const [note, setNote] = useState('');
  const [when, setWhen] = useState<number | null>(null);
  const [quickKey, setQuickKey] = useState<QuickTimeKey | null>(null);
  const [alertMode, setAlertMode] = useState<AlertMode>(() => initialAlertMode(alertModeOptions));
  const [repeat, setRepeatState] = useState<RepeatSetting | null>(null);
  const [snoozeMinutes, setSnoozeMinutes] = useState<SnoozeMinutes>(() => getSettings().defaultSnoozeMinutes);
  const [isSaving, setIsSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);
  const [notificationsOff, setNotificationsOff] = useState(false);

  const [loaded, setLoaded] = useState<Loaded>({ when: null, rule: null });
  const savingRef = useRef(false);
  const knownDenied = useRef(false);

  // Edit mode: read the reminder once and fill the form.
  useEffect(() => {
    if (reminderId === undefined) return;
    let active = true;
    service
      .get(reminderId)
      .then((r: Reminder | null) => {
        if (!active) return;
        if (!r) {
          setStatus('notFound');
          return;
        }
        const s = r.schedule;
        const first = s.type === 'once' ? s.dueAt : (nextTimes(s, Date.now(), 1)[0] ?? null);
        setLoaded({ when: first, rule: s.type === 'repeat' ? s.rule : null });
        setTitle(r.title);
        setNote(r.note ?? '');
        setWhen(first);
        setAlertMode(r.alertMode);
        setSnoozeMinutes(r.snoozeMinutes);
        setRepeatState(s.type === 'repeat' ? settingFromRule(s.rule) : null);
        setStatus('ready');
      })
      .catch((e: unknown) => {
        // Database read boundary: treat as missing so the user can close the sheet.
        telemetry.captureException(e, { op: 'edit.load' });
        if (active) setStatus('notFound');
      });
    return () => {
      active = false;
    };
  }, [reminderId, service]);

  // Show the "notifications are off" hint up front when the user already said no.
  useEffect(() => {
    let active = true;
    getNotificationPermission()
      .then((p) => {
        if (!active || p !== 'denied') return;
        knownDenied.current = true;
        setNotificationsOff(true);
      })
      .catch(() => undefined); // permission query is best-effort
    return () => {
      active = false;
    };
  }, []);

  const selectQuickTime = useCallback((key: QuickTimeKey) => {
    const option = quickTimes(Date.now()).find((q) => q.key === key);
    if (!option) return;
    setWhen(option.at);
    setQuickKey(key);
  }, []);

  const pickDateTime = useCallback((ts: number) => {
    setWhen(toMinute(ts));
    setQuickKey(null);
  }, []);

  const setRepeat = useCallback((r: RepeatSetting | null) => {
    setRepeatState(r && r.kind === 'everyNDays' ? { kind: 'everyNDays', interval: clampInterval(r.interval) } : r);
  }, []);

  const whenUnchanged = isEdit && when !== null && when === loaded.when;

  const schedule = useMemo<Schedule | null>(() => {
    if (when === null) return null;
    if (repeat === null) return { type: 'once', dueAt: when };
    // Editing a monthly reminder without touching its time keeps its day (e.g. 31st, clamped this month).
    const prev = loaded.rule;
    const dayOfMonth = whenUnchanged && prev?.kind === 'monthly' ? prev.dayOfMonth : new Date(when).getDate();
    return { type: 'repeat', rule: buildRule(repeat, when, dayOfMonth), startsAt: when };
  }, [when, repeat, whenUnchanged, loaded.rule]);

  const blockReason = useMemo<SaveBlock | null>(() => {
    if (title.trim() === '') return 'noTitle';
    if (when === null) return 'noTime';
    if (repeat?.kind === 'weekly' && repeat.days.length === 0) return 'noDays';
    // An overdue reminder may still be edited as long as its time is left alone.
    if (repeat === null && when <= now && !whenUnchanged) return 'pastTime';
    return null;
  }, [title, when, repeat, now, whenUnchanged]);

  const canSave = status === 'ready' && blockReason === null && !isSaving && !saved;

  const timeOptions = useMemo<TimeOption[]>(
    () =>
      quickTimes(now).map((q) => ({
        key: q.key,
        label: t(`edit.quick.${q.key}`, { time: formatTime(q.at, lang, uses24h) }),
        selected: q.key === quickKey,
      })),
    [now, quickKey, t, lang, uses24h],
  );

  const monthDay =
    schedule?.type === 'repeat' && schedule.rule.kind === 'monthly'
      ? schedule.rule.dayOfMonth
      : when === null
        ? null
        : new Date(when).getDate();

  const isPickedTime = when !== null && quickKey === null;
  const pickedLabel = isPickedTime
    ? t('edit.pickedAt', { date: formatDayHeader(when, lang), time: formatTime(when, lang, uses24h) })
    : null;

  const action = t(isEdit ? 'actions.save' : 'actions.add');
  let saveLabel = action;
  if (when !== null && schedule !== null) {
    const time = formatTime(when, lang, uses24h);
    if (schedule.type === 'repeat') {
      saveLabel = t('edit.saveLabel.repeat', { action, time, repeat: repeatMeta(schedule, t) });
    } else {
      const diff = dayDiff(when, now);
      if (diff === 0) saveLabel = t('edit.saveLabel.today', { action, time });
      else if (diff === 1) saveLabel = t('edit.saveLabel.tomorrow', { action, time });
      else saveLabel = t('edit.saveLabel.date', { action, time, date: formatDayHeader(when, lang) });
    }
  }

  const save = useCallback(async (): Promise<SaveOutcome> => {
    if (!canSave || schedule === null || savingRef.current) return 'notSaved';
    // `now` ticks per minute; re-check so a time that passed since the last tick is never saved.
    if (schedule.type === 'once' && schedule.dueAt <= Date.now() && !whenUnchanged) return 'notSaved';
    savingRef.current = true;
    setIsSaving(true);
    setSaveFailed(false);
    try {
      // Contextual permission: prompts only the first time; the reminder is saved whatever the answer.
      const permission = await ensureNotificationPermission().catch(() => null);
      const trimmedNote = note.trim();
      const draft: ReminderDraft = {
        title,
        note: trimmedNote === '' ? null : trimmedNote,
        alertMode,
        schedule,
        snoozeMinutes,
      };
      const result = reminderId === undefined ? await service.create(draft) : await service.update(reminderId, draft);
      if (!result.ok) {
        if (result.error === 'notFound') setStatus('notFound');
        return 'notSaved';
      }
      setSaved(true);
      if (alertModeOptions.length > 1) updateSettings({ lastAlertMode: alertMode });
      if (permission === 'denied') {
        setNotificationsOff(true);
        return knownDenied.current ? 'saved' : 'savedNotificationsOff';
      }
      return 'saved';
    } catch (e) {
      // UI → service boundary: keep the form so the user can retry.
      telemetry.captureException(e, { op: isEdit ? 'edit.update' : 'edit.create' });
      setSaveFailed(true);
      return 'notSaved';
    } finally {
      savingRef.current = false;
      setIsSaving(false);
    }
  }, [canSave, schedule, note, title, alertMode, snoozeMinutes, reminderId, service, alertModeOptions, isEdit, whenUnchanged]);

  return {
    isEdit,
    status,
    title,
    setTitle,
    note,
    setNote,
    when,
    now,
    timeOptions,
    isPickedTime,
    pickedLabel,
    selectQuickTime,
    pickDateTime,
    alertMode,
    alertModeOptions,
    setAlertMode,
    repeat,
    setRepeat,
    monthDay,
    snoozeMinutes,
    setSnoozeMinutes,
    canSave,
    blockReason,
    saveLabel,
    isSaving,
    notificationsOff,
    saveFailed,
    save,
  };
}
