import { getAnalytics, logEvent, logScreenView } from '@react-native-firebase/analytics';

import { getSettings } from '@/data/settings';
import type { AuthProvider, DeleteResult, SignInResult } from '@/services/auth/auth-service';

/** Route templates only: never ids or other route params. */
export type ScreenName =
  | 'home'
  | 'notes'
  | 'history'
  | 'settings'
  | 'reminder_new'
  | 'reminder_detail'
  | 'reminder_edit'
  | 'note'
  | 'categories';

/** Where a Done / Snooze came from. */
export type ActionSource = 'hero' | 'swipe' | 'row' | 'detail' | 'notification' | 'alarm' | 'widget';
export type Flag = 0 | 1;
export type SheetKind = 'new' | 'edit';
export type BulkScreen = 'history' | 'home' | 'notes';
export type BulkAction = 'done' | 'snooze' | 'delete' | 'pin' | 'unpin';
export type QuickChip = 'in30' | 'in1h' | 'tonight' | 'tomorrow_evening' | 'tomorrow_morning';
export type RepeatKindParam = 'none' | 'daily' | 'weekdays' | 'weekly' | 'monthly' | 'every_n_days';
export type SettingChange =
  | { setting: 'theme'; value: 'system' | 'light' | 'dark' }
  | { setting: 'language'; value: 'system' | 'en' | 'el' }
  | { setting: 'default_alert_mode'; value: 'alarm' | 'notification' | 'both' }
  | { setting: 'default_snooze'; value: 5 | 10 | 15 | 30 }
  | { setting: 'diagnostics'; value: 'granted' | 'denied' }
  | { setting: 'lock_screen_countdown'; value: 'on' | 'off' };

/**
 * Every event and its params. Params are enums, numbers and 0/1 flags only: never titles, notes,
 * search text or ids. `undefined` marks an event without params.
 */
export type EventParams = {
  reminder_created: {
    alert_mode: 'alarm' | 'notification' | 'both';
    repeat_kind: RepeatKindParam;
    time_source: QuickChip | 'custom' | 'siri';
    has_note: Flag;
  };
  reminder_updated: { schedule_changed: Flag; note_changed: Flag; title_changed: Flag };
  note_added: { sheet: SheetKind };
  note_removed: undefined;
  reminder_done: { source: ActionSource };
  reminder_snoozed: { source: ActionSource };
  occurrence_skipped: undefined;
  reminder_deleted: { repeat: Flag };
  repeat_stopped: undefined;
  history_filter: { filter: 'all' | 'done' | 'missed' };
  history_search: { query_length_bucket: '1-3' | '4-10' | '11+'; result_count_bucket: '0' | '1-5' | '6+' };
  sheet_cancelled: { sheet: SheetKind };
  quick_time_chip: { chip: QuickChip };
  date_picker_opened: undefined;
  setting_changed: SettingChange;
  notification_permission: { result: 'granted' | 'denied' };
  alarm_permission: { result: 'authorized' | 'denied' };
  sign_in: { provider: AuthProvider; result: SignInResult };
  sign_out: undefined;
  account_deleted: { result: DeleteResult };
  note_created: { kind: 'text' | 'checklist' };
  note_pinned: undefined;
  note_archived: undefined;
  notes_reordered: undefined;
  category_created: undefined;
  /** A reminder was saved from a note's Make reminder. */
  note_to_reminder: undefined;
  /** A sync run failed; no row counts. */
  sync_failed: undefined;
  /** A Lock Screen countdown started: from the reminder's action, or by itself as the app was left. */
  live_activity_started: { origin: 'manual' | 'auto' };
  /** A multi-select action; the count is bucketed. */
  bulk_action: { screen: BulkScreen; action: BulkAction; count: '1' | '2-5' | '6-20' | '21+' };
  /** Undo of a multi-select action. */
  bulk_undo: { screen: BulkScreen; action: BulkAction };
};

export type EventName = keyof EventParams;
type ParamsArg<E extends EventName> = EventParams[E] extends undefined ? [] : [params: EventParams[E]];

const granted = (): boolean => getSettings().diagnosticsConsent === 'granted';

/** '/reminder/abc/edit' → 'reminder_edit'; unknown routes → null. Ids never leave this function. */
export function screenNameFor(pathname: string): ScreenName | null {
  const parts = pathname.split('/').filter((p) => p !== '');
  if (parts.length === 0) return 'home';
  if (parts.length === 1 && parts[0] === 'notes') return 'notes';
  if (parts.length === 1 && parts[0] === 'history') return 'history';
  if (parts.length === 1 && parts[0] === 'settings') return 'settings';
  if (parts.length === 1 && parts[0] === 'categories') return 'categories';
  if (parts.length === 2 && parts[0] === 'note') return 'note';
  if (parts[0] !== 'reminder') return null;
  if (parts.length === 2) return parts[1] === 'new' ? 'reminder_new' : 'reminder_detail';
  if (parts.length === 3 && parts[2] === 'edit') return 'reminder_edit';
  return null;
}

/**
 * Usage analytics, sent only while the user's diagnostics consent is 'granted' (collection itself is
 * switched by applyDiagnosticsConsent). Like telemetry, it never throws and never rejects.
 */
export const analytics = {
  event<E extends EventName>(name: E, ...params: ParamsArg<E>): void {
    try {
      if (!granted()) return; // sync kv-store read: inside the guard
      const sent: unknown = logEvent(getAnalytics(), name, params[0]);
      if (sent instanceof Promise) sent.catch(() => undefined);
    } catch {
      // Analytics must never break the app (settings store or native module unavailable).
    }
  },

  screen(name: ScreenName): void {
    try {
      if (!granted()) return;
      logScreenView(getAnalytics(), { screen_name: name, screen_class: name }).catch(() => undefined);
    } catch {
      // As above.
    }
  },
};
