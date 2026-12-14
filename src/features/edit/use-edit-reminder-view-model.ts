import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { getSettings, updateSettings } from '@/data/settings';
import { reminderPrefillFrom } from '@/domain/checklist';
import type { Note } from '@/domain/notes';
import { quickTimes, type QuickTimeKey } from '@/domain/quick-times';
import { nextTimes, startOfMinute } from '@/domain/recurrence';
import { parseQuickAdd } from '@/domain/quick-parse';
import { buildRule, type RepeatSetting } from '@/domain/repeat-rule';
import type { AlertMode, Recurrence, Reminder, Schedule, SnoozeMinutes } from '@/domain/types';
import { repeatMeta } from '@/features/home/format';
import { useNow } from '@/hooks/use-now';
import { useT } from '@/i18n';
import { formatDayHeader, formatTime } from '@/i18n/format';
import { useLocale } from '@/i18n/use-locale';
import { ensureAlarmPermission, getAlarmAvailability, isAlarmKitSupported } from '@/services/alarm-permissions';
import { analytics, type EventParams, type QuickChip } from '@/services/analytics';
import { REPEAT_KIND_PARAM } from '@/services/analytics-constants';
import { useServices } from '@/services/app-services';
import { ensureNotificationPermission, getNotificationPermission } from '@/services/notification-permissions';
import type { ReminderDraft } from '@/services/reminder-service';
import { telemetry } from '@/services/telemetry';

/** How a reminder repeats, as the user picks it. Time and day-of-month always come from `when`. */
export type { RepeatSetting } from '@/domain/repeat-rule';

export type EditStatus = 'loading' | 'ready' | 'notFound';
/** Why the primary button is disabled; the screen shows a hint for the ones the user may not see. */
export type SaveBlock = 'noTitle' | 'noTime' | 'noDays' | 'pastTime';
/**
 * `savedNotificationsOff` / `savedAlarmsOff`: saved, but notifications / alarms were just denied —
 * keep the sheet open so the user sees the hint and can open Settings. Notifications off wins (then
 * nothing alerts at all).
 */
export type SaveOutcome = 'saved' | 'savedNotificationsOff' | 'savedAlarmsOff' | 'notSaved';
export type TimeOption = { key: QuickTimeKey; label: string; selected: boolean };

export const ALL_ALERT_MODES: readonly AlertMode[] = ['alarm', 'notification', 'both'];
export const MIN_INTERVAL = 2;
export const MAX_INTERVAL = 30;

const MINUTE = 60_000;

export type EditReminderViewModel = {
  isEdit: boolean;
  /** A new reminder whose form was filled from a note (the note loaded). */
  isPrefilled: boolean;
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
  /** The user opened the date/time picker (analytics only). */
  onDatePickerOpened: () => void;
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
  /** Alarms are denied and Alarm / Both is chosen: the reminder will notify instead (mode kept). */
  alarmsOff: boolean;
  saveFailed: boolean;
  /**
   * The form differs from how it opened (a new reminder's defaults, or the loaded reminder), and it has not
   * been saved: closing it should ask before discarding.
   */
  isDirty: boolean;
  save: () => Promise<SaveOutcome>;
};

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

/** The last / default mode, as 'notification' when this device can't ring alarms (unsupported or denied). */
function initialAlertMode(options: AlertMode[], alarmsDenied: boolean): AlertMode {
  if (alarmsDenied) return 'notification';
  const s = getSettings();
  const preferred = s.lastAlertMode ?? s.defaultAlertMode;
  return options.includes(preferred) ? preferred : 'notification';
}

const CHIP: Record<QuickTimeKey, QuickChip> = {
  in30: 'in30',
  in1h: 'in1h',
  tonight: 'tonight',
  tomorrowEvening: 'tomorrow_evening',
  tomorrowMorning: 'tomorrow_morning',
};

/**
 * What identifies a schedule for "did it change": a repeat's start time moves with every edit (it is
 * the next occurrence), so only its rule counts.
 */
function scheduleKey(s: Schedule): string {
  if (s.type === 'once') return `once:${s.dueAt}`;
  const r = s.rule;
  const time = `${r.time.hour}:${r.time.minute}`;
  switch (r.kind) {
    case 'weekly':
      return `weekly:${[...r.days].sort((x, y) => x - y).join(',')}:${time}`;
    case 'monthly':
      return `monthly:${r.dayOfMonth}:${time}`;
    case 'everyNDays':
      return `everyNDays:${r.interval}:${time}`;
    default:
      return `${r.kind}:${time}`;
  }
}

const flag = (b: boolean): 0 | 1 => (b ? 1 : 0);

/** The analytics for a successful save: enums and 0/1 flags only, never the text itself. */
function trackSave(draft: ReminderDraft, quickKey: QuickTimeKey | null, original: Reminder | null): void {
  const hasNote = draft.note !== null;
  if (original === null) {
    const params: EventParams['reminder_created'] = {
      alert_mode: draft.alertMode,
      repeat_kind: draft.schedule.type === 'repeat' ? REPEAT_KIND_PARAM[draft.schedule.rule.kind] : 'none',
      time_source: quickKey === null ? 'custom' : CHIP[quickKey],
      has_note: flag(hasNote),
    };
    analytics.event('reminder_created', params);
    if (hasNote) analytics.event('note_added', { sheet: 'new' });
    return;
  }
  const hadNote = original.note !== null && original.note.trim() !== '';
  analytics.event('reminder_updated', {
    schedule_changed: flag(scheduleKey(draft.schedule) !== scheduleKey(original.schedule)),
    note_changed: flag((draft.note ?? '') !== (original.note ?? '').trim()),
    title_changed: flag(draft.title.trim() !== original.title.trim()),
  });
  if (hasNote && !hadNote) analytics.event('note_added', { sheet: 'edit' });
  if (!hasNote && hadNote) analytics.event('note_removed');
}

type Loaded = { when: number | null; rule: Recurrence | null; original: Reminder | null };

type FormFields = {
  title: string;
  note: string;
  when: number | null;
  alertMode: AlertMode;
  repeat: RepeatSetting | null;
  snoozeMinutes: SnoozeMinutes;
};

/** Compares forms for "did anything change"; a weekly repeat's day order does not count. */
function formKey(f: FormFields): string {
  const repeat = f.repeat?.kind === 'weekly' ? { kind: 'weekly', days: [...f.repeat.days].sort((a, b) => a - b) } : f.repeat;
  return JSON.stringify([f.title, f.note, f.when, f.alertMode, repeat, f.snoozeMinutes]);
}

/**
 * @param reminderId edit this reminder; omitted for a new one.
 * @param noteId a new reminder made from this note: the form opens with the note's title and text (as
 *   untouched) and the saved reminder links to it. A missing or deleted note gives a plain Add sheet.
 * @param initialText a new reminder's title to start with: what was said to Siri when the app could not save it
 *   at once (its quick-add suggestion then offers any time it understood).
 */
export function useEditReminderViewModel(
  reminderId?: string,
  noteId?: string,
  initialText?: string,
): EditReminderViewModel {
  const { service, notes } = useServices();
  const t = useT();
  const { lang, uses24h } = useLocale();
  const now = useNow(MINUTE);
  const isEdit = reminderId !== undefined;
  const fromNote = !isEdit && noteId !== undefined;

  // AlarmKit itself, not the permission: a user who was never asked still sees Alarm / Both.
  const [alertModeOptions] = useState<AlertMode[]>(() =>
    isAlarmKitSupported() ? [...ALL_ALERT_MODES] : ['notification'],
  );
  const [alarmsDenied, setAlarmsDenied] = useState(
    () => alertModeOptions.length > 1 && getAlarmAvailability() === 'denied',
  );

  const [status, setStatus] = useState<EditStatus>(isEdit || fromNote ? 'loading' : 'ready');
  // What was said to Siri: the title, with the date, time and repeat it names already filled in (as Use would).
  const [spoken] = useState(() => {
    if (isEdit || initialText === undefined) return null;
    const text = initialText.replace(/\r?\n/g, ' ');
    const parsed = parseQuickAdd(text, { now, lang, uses24h });
    const usable = parsed !== null && parsed.title.trim() !== '' && (parsed.repeat !== undefined || parsed.at > now);
    return { text, parsed: usable ? parsed : null };
  });
  const [title, setTitleRaw] = useState(() => spoken?.parsed?.title ?? spoken?.text ?? '');
  // The title field wraps at large text sizes (multiline), so a paste could bring line breaks; titles stay one line.
  const setTitle = useCallback((v: string) => setTitleRaw(v.replace(/\r?\n/g, ' ')), []);
  const [note, setNote] = useState('');
  const [when, setWhen] = useState<number | null>(() =>
    spoken?.parsed ? startOfMinute(spoken.parsed.at) : null,
  );
  const [quickKey, setQuickKey] = useState<QuickTimeKey | null>(null);
  const [alertMode, setAlertMode] = useState<AlertMode>(() => initialAlertMode(alertModeOptions, alarmsDenied));
  const [repeat, setRepeatState] = useState<RepeatSetting | null>(() => spoken?.parsed?.repeat ?? null);
  const [snoozeMinutes, setSnoozeMinutes] = useState<SnoozeMinutes>(() => getSettings().defaultSnoozeMinutes);
  /** The form as it opened: a new reminder's defaults now, an edited reminder's values once loaded. */
  const [baseline, setBaseline] = useState<string | null>(() =>
    isEdit || fromNote ? null : formKey({ title: '', note: '', when: null, alertMode, repeat: null, snoozeMinutes }),
  );
  const [isSaving, setIsSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);
  const [notificationsOff, setNotificationsOff] = useState(false);

  const [loaded, setLoaded] = useState<Loaded>({ when: null, rule: null, original: null });
  /** The note this new reminder links to, once it has loaded (a missing note links to nothing). */
  const [linkedNoteId, setLinkedNoteId] = useState<string | null>(null);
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
        setLoaded({ when: first, rule: s.type === 'repeat' ? s.rule : null, original: r });
        const repeatSetting = s.type === 'repeat' ? settingFromRule(s.rule) : null;
        setTitleRaw(r.title);
        setNote(r.note ?? '');
        setWhen(first);
        setAlertMode(r.alertMode);
        setSnoozeMinutes(r.snoozeMinutes);
        setRepeatState(repeatSetting);
        setBaseline(
          formKey({
            title: r.title,
            note: r.note ?? '',
            when: first,
            alertMode: r.alertMode,
            repeat: repeatSetting,
            snoozeMinutes: r.snoozeMinutes,
          }),
        );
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

  // From a note: read it once and prefill; the prefilled form is the baseline, so it counts as untouched.
  // The defaults the baseline needs are read once, as they were when the sheet opened.
  const openDefaults = useRef({ alertMode, snoozeMinutes });
  useEffect(() => {
    if (isEdit || noteId === undefined) return;
    let active = true;
    const fill = (note: Note | null) => {
      if (!active) return;
      const prefill = note ? reminderPrefillFrom(note) : { title: '', note: null };
      const title = prefill.title.replace(/\r?\n/g, ' '); // titles stay one line, as typed ones do
      setTitleRaw(title);
      setNote(prefill.note ?? '');
      setLinkedNoteId(note ? note.id : null);
      setBaseline(formKey({ title, note: prefill.note ?? '', when: null, repeat: null, ...openDefaults.current }));
      setStatus('ready');
    };
    notes
      .getNote(noteId)
      .then(fill)
      .catch((e: unknown) => {
        // Database read boundary: open a plain Add sheet instead.
        telemetry.captureException(e, { op: 'edit.loadNote' });
        fill(null);
      });
    return () => {
      active = false;
    };
  }, [isEdit, noteId, notes]);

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
    analytics.event('quick_time_chip', { chip: CHIP[key] });
  }, []);

  const onDatePickerOpened = useCallback(() => analytics.event('date_picker_opened'), []);

  // A sheet that goes away (Cancel, swipe down) without a save is an abandoned add / edit.
  const abandoned = useRef({ ready: false, saved: false });
  useEffect(() => {
    abandoned.current = { ready: status === 'ready', saved };
  }, [status, saved]);
  useEffect(
    () => () => {
      const { ready, saved: wasSaved } = abandoned.current;
      if (ready && !wasSaved) analytics.event('sheet_cancelled', { sheet: isEdit ? 'edit' : 'new' });
    },
    [isEdit],
  );

  const pickDateTime = useCallback((ts: number) => {
    setWhen(startOfMinute(ts));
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
  const isDirty =
    status === 'ready' &&
    !saved &&
    baseline !== null &&
    formKey({ title, note, when, alertMode, repeat, snoozeMinutes }) !== baseline;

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
      // Contextual permissions: each prompts only the first time; the reminder is saved whatever the
      // answer, with the mode as chosen (scheduling falls back to notifications when alarms are denied).
      const wantsAlarm = alertMode !== 'notification' && alertModeOptions.length > 1;
      const alarmPermission = wantsAlarm ? await ensureAlarmPermission().catch(() => null) : null;
      const permission = await ensureNotificationPermission().catch(() => null);
      const trimmedNote = note.trim();
      const draft: ReminderDraft = {
        title,
        note: trimmedNote === '' ? null : trimmedNote,
        alertMode,
        schedule,
        snoozeMinutes,
        ...(linkedNoteId === null ? {} : { noteId: linkedNoteId }),
      };
      const result = reminderId === undefined ? await service.create(draft) : await service.update(reminderId, draft);
      if (!result.ok) {
        if (result.error === 'notFound') setStatus('notFound');
        return 'notSaved';
      }
      setSaved(true);
      abandoned.current.saved = true; // the sheet may close before the next render
      trackSave(draft, quickKey, loaded.original);
      if (draft.noteId) analytics.event('note_to_reminder');
      if (alertModeOptions.length > 1) updateSettings({ lastAlertMode: alertMode });
      if (alarmPermission === 'denied') setAlarmsDenied(true);
      if (permission === 'denied') {
        setNotificationsOff(true);
        if (!knownDenied.current) return 'savedNotificationsOff';
      }
      // Already denied before this save: the hint was on screen while choosing, so just close.
      return alarmPermission === 'denied' && !alarmsDenied ? 'savedAlarmsOff' : 'saved';
    } catch (e) {
      // UI → service boundary: keep the form so the user can retry.
      telemetry.captureException(e, { op: isEdit ? 'edit.update' : 'edit.create' });
      setSaveFailed(true);
      return 'notSaved';
    } finally {
      savingRef.current = false;
      setIsSaving(false);
    }
  }, [
    canSave,
    schedule,
    note,
    title,
    alertMode,
    snoozeMinutes,
    reminderId,
    service,
    alertModeOptions,
    alarmsDenied,
    isEdit,
    whenUnchanged,
    quickKey,
    loaded.original,
    linkedNoteId,
  ]);

  return {
    isEdit,
    isPrefilled: linkedNoteId !== null,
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
    onDatePickerOpened,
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
    alarmsOff: alarmsDenied && alertMode !== 'notification',
    saveFailed,
    isDirty,
    save,
  };
}
